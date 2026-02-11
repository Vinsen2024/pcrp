import React, { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { apiGet, apiPatch, apiPost, apiPut } from '../../../api/client'
import type { Paged, SensitiveLevel, SensitiveLibraryReleaseItem, SensitiveLibraryTermItem } from '../../../types/dto'
import { OpsRiskCooccurrencePage } from './OpsRiskCooccurrencePage'
import { DIMENSION_OPTIONS, getReasonOptions } from '../admin-sensitive/riskDimensions'

const LEVEL_OPTIONS: SensitiveLevel[] = ['HIGH', 'MEDIUM', 'LOW']
const LANGUAGE_OPTIONS = [
  { value: 'ZH', label: '中文' },
  { value: 'EN', label: '英文' },
]

const emptyForm = {
  term: '',
  language: 'EN',
  dimension: '',
  reasonCode: '',
  level: 'MEDIUM' as SensitiveLevel,
  enabled: true,
  aliasesText: '',
  variantsText: '',
  synonymsText: '',
}

type TermsResponse = Paged<SensitiveLibraryTermItem> & { ok: true }

const TERM_TABS = [
  { key: 'terms', label: '单一词' },
  { key: 'cooccurrence', label: '组合要素' },
] as const

type TermTabKey = (typeof TERM_TABS)[number]['key']

function TermsPanel() {
  const [data, setData] = useState<TermsResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [activeRelease, setActiveRelease] = useState<SensitiveLibraryReleaseItem | null>(null)
  const [activeLoading, setActiveLoading] = useState(false)

  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [enabled, setEnabled] = useState('')
  const [published, setPublished] = useState('')

  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)

  const totalPages = useMemo(() => (data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1), [data])
  const activeTermIds = useMemo(
    () => new Set((activeRelease?.terms || []).map((item) => item.id)),
    [activeRelease],
  )

  async function load(targetPage = page) {
    setLoading(true)
    setErr('')
    try {
      const params = new URLSearchParams()
      params.set('page', String(targetPage))
      params.set('pageSize', '20')
      if (query.trim()) params.set('query', query.trim())
      if (enabled) params.set('enabled', enabled)
      if (published) params.set('published', published)
      const resp = await apiGet<TermsResponse>(`/api/ops/risk-factors/terms?${params.toString()}`)
      setData(resp)
      setPage(resp.page)
    } catch (error: any) {
      setErr(error?.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const loadActive = async () => {
      setActiveLoading(true)
      try {
        const resp = await apiGet<{ ok: true; item: SensitiveLibraryReleaseItem | null }>('/api/ops/risk-factors/releases/active')
        setActiveRelease(resp.item)
      } catch {
        setActiveRelease(null)
      } finally {
        setActiveLoading(false)
      }
    }
    loadActive()
  }, [])

  function startEdit(item: SensitiveLibraryTermItem) {
    setEditingId(item.id)
    setForm({
      term: item.term,
      language: item.language || 'EN',
      dimension: item.dimension || '',
      reasonCode: item.reasonCode || '',
      level: item.level,
      enabled: item.enabled,
      aliasesText: (item.aliases || []).join('\n'),
      variantsText: (item.variants || []).join('\n'),
      synonymsText: (item.synonyms || []).join('\n'),
    })
    setOk('')
    setErr('')
  }

  function resetForm() {
    setEditingId(null)
    setForm(emptyForm)
  }

  async function save() {
    const payload = {
      term: form.term.trim(),
      language: form.language,
      dimension: form.dimension,
      reasonCode: form.reasonCode || null,
      level: form.level,
      enabled: form.enabled,
      aliasesText: form.aliasesText,
      variantsText: form.variantsText,
      synonymsText: form.synonymsText,
    }
    if (!payload.term || !payload.dimension) {
      setErr('请填写 term 与 dimension')
      return
    }
    if (!payload.dimension) {
      setErr('请选择风险维度')
      return
    }
    setSaving(true)
    setErr('')
    setOk('')
    try {
      if (editingId) {
        await apiPut(`/api/ops/risk-factors/terms/${editingId}`, payload)
        setOk('要素已更新')
      } else {
        await apiPost('/api/ops/risk-factors/terms', payload)
        setOk('要素已新增')
      }
      resetForm()
      await load(page)
    } catch (error: any) {
      setErr(error?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function toggleEnabled(item: SensitiveLibraryTermItem) {
    setErr('')
    setOk('')
    try {
      await apiPatch(`/api/ops/risk-factors/terms/${item.id}/enabled`, { enabled: !item.enabled })
      setOk(item.enabled ? '已停用' : '已启用')
      await load(page)
    } catch (error: any) {
      setErr(error?.message || '操作失败')
    }
  }

  function getLanguageLabel(value?: string) {
    return LANGUAGE_OPTIONS.find((option) => option.value === value)?.label || value || '—'
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">风险要素中心 · 单一词</div>
          <div className="small">为 scan 提供可维护、可发布、可回滚的词级配置来源。</div>
        </div>
        <div className="row">
          <button onClick={() => load(page)}>刷新</button>
        </div>
      </div>

      {err && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{err}</div>}
      {ok && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{ok}</div>}

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="sectionTitle">当前生效版本</div>
        <div className="small" style={{ marginTop: 6 }}>
          {activeLoading ? '加载中…' : `configVersion：${activeRelease?.configVersion || '未发布'}`}
        </div>
        <div className="small muted" style={{ marginTop: 4 }}>
          编辑/停用仅更新草稿，发布并设为 Active 后生效。
        </div>
      </div>

      <div className="card">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <input placeholder="搜索 term" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select value={enabled} onChange={(e) => setEnabled(e.target.value)}>
            <option value="">全部状态</option>
            <option value="true">启用</option>
            <option value="false">停用</option>
          </select>
          <select value={published} onChange={(e) => setPublished(e.target.value)}>
            <option value="">是否发布</option>
            <option value="true">已发布</option>
            <option value="false">未发布</option>
          </select>
          <button className="primary" onClick={() => load(1)}>筛选</button>
          <button
            onClick={() => {
              setQuery('')
              setEnabled('')
              setPublished('')
              load(1)
            }}
          >
            重置
          </button>
        </div>
      </div>

      <div className="card">
        <div className="sectionTitle">新增 / 编辑</div>
        <div className="row" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
          <input
            style={{ width: 220 }}
            placeholder="term"
            value={form.term}
            onChange={(e) => setForm((prev) => ({ ...prev, term: e.target.value }))}
          />
          <select
            value={form.language}
            onChange={(e) => setForm((prev) => ({ ...prev, language: e.target.value }))}
          >
            {LANGUAGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
          <select
            value={form.dimension}
            onChange={(e) => setForm((prev) => ({ ...prev, dimension: e.target.value, reasonCode: '' }))}
          >
            <option value="">请选择风险维度</option>
            {DIMENSION_OPTIONS.map((dimension) => (
              <option key={dimension} value={dimension}>{dimension}</option>
            ))}
          </select>
          <select
            value={form.reasonCode}
            onChange={(e) => setForm((prev) => ({ ...prev, reasonCode: e.target.value }))}
            disabled={!form.dimension}
          >
            <option value="">解释维度（可选）</option>
            {getReasonOptions(form.dimension).map((reason) => (
              <option key={reason} value={reason}>{reason}</option>
            ))}
          </select>
          <label style={{ gridColumn: '1 / span 2' }}>
            <div className="small muted">aliases（每行一个）</div>
            <textarea
              value={form.aliasesText}
              onChange={(e) => setForm((prev) => ({ ...prev, aliasesText: e.target.value }))}
              rows={2}
            />
          </label>
          <label style={{ gridColumn: '1 / span 2' }}>
            <div className="small muted">variants（每行一个）</div>
            <textarea
              value={form.variantsText}
              onChange={(e) => setForm((prev) => ({ ...prev, variantsText: e.target.value }))}
              rows={2}
            />
          </label>
          <label style={{ gridColumn: '1 / span 2' }}>
            <div className="small muted">synonyms（每行一个）</div>
            <textarea
              value={form.synonymsText}
              onChange={(e) => setForm((prev) => ({ ...prev, synonymsText: e.target.value }))}
              rows={2}
            />
          </label>
          <select
            value={form.level}
            onChange={(e) => setForm((prev) => ({ ...prev, level: e.target.value as SensitiveLevel }))}
          >
            {LEVEL_OPTIONS.map((level) => (
              <option key={level} value={level}>{level}</option>
            ))}
          </select>
          <label className="row" style={{ gap: 6 }}>
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => setForm((prev) => ({ ...prev, enabled: e.target.checked }))}
            />
            <span>启用</span>
          </label>
          <button className="primary" disabled={saving} onClick={save}>{saving ? '保存中…' : editingId ? '更新' : '新增'}</button>
          {editingId && <button onClick={resetForm}>取消编辑</button>}
        </div>
      </div>

      <div className="card">
        <div className="sectionTitle">要素列表</div>
        {loading && <div className="small" style={{ marginTop: 8 }}>加载中…</div>}
        <table style={{ marginTop: 10 }}>
          <thead>
            <tr>
              <th style={{ width: 80 }}>ID</th>
              <th>单一词</th>
              <th style={{ width: 100 }}>语言</th>
              <th style={{ width: 160 }}>风险维度</th>
              <th style={{ width: 160 }}>解释维度</th>
              <th style={{ width: 120 }}>等级</th>
              <th style={{ width: 120 }}>已发布</th>
              <th style={{ width: 120 }}>状态</th>
              <th style={{ width: 200 }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((item) => (
              <tr key={item.id}>
                <td>{item.id}</td>
                <td style={{ fontWeight: 700 }}>{item.term}</td>
                <td>{getLanguageLabel(item.language)}</td>
                <td>{item.dimension || '-'}</td>
                <td>{item.reasonCode || '-'}</td>
                <td><span className="badge">{item.level}</span></td>
                <td><span className="badge">{activeTermIds.has(item.id) ? '已发布' : '-'}</span></td>
                <td>
                  <span className="badge">{item.enabled ? '启用' : '停用'}</span>
                </td>
                <td>
                  <div className="row" style={{ gap: 8 }}>
                    <button onClick={() => startEdit(item)}>编辑</button>
                    <button onClick={() => toggleEnabled(item)}>{item.enabled ? '停用' : '启用'}</button>
                  </div>
                </td>
              </tr>
            ))}
            {!loading && data && data.items.length === 0 && (
              <tr>
                <td colSpan={9} style={{ padding: 16 }}>
                  <div className="small">暂无数据。</div>
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="row" style={{ marginTop: 12, justifyContent: 'flex-end', gap: 8 }}>
          <button disabled={page <= 1} onClick={() => load(page - 1)}>上一页</button>
          <span className="small">第 {page} / {totalPages} 页</span>
          <button disabled={page >= totalPages} onClick={() => load(page + 1)}>下一页</button>
        </div>
      </div>
    </div>
  )
}

export function OpsRiskTermsLibraryPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState<TermTabKey>('terms')

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const tab = params.get('tab')
    if (tab === 'releases') {
      navigate('/ops/risk-factors/releases', { replace: true })
    }
  }, [location.search, navigate])

  return (
    <div>
      <div className="tabs">
        {TERM_TABS.map((tab) => (
          <button
            key={tab.key}
            className={`tab ${activeTab === tab.key ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {activeTab === 'terms' && <TermsPanel />}
      {activeTab === 'cooccurrence' && <OpsRiskCooccurrencePage />}
    </div>
  )
}

export default OpsRiskTermsLibraryPage
