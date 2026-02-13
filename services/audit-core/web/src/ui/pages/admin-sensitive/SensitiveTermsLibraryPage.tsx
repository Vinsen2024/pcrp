import React, { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { apiGet, apiPatch, apiPost, apiPut } from '../../../api/client'
import { generateRecommendedRuleFromTerm } from '../../../api/machineReviewRules'
import type { Paged, SensitiveLevel, SensitiveLibraryReleaseItem, SensitiveLibraryTermItem } from '../../../types/dto'
import { SensitiveCooccurrencePage } from './SensitiveCooccurrencePage'
import { DIMENSION_OPTIONS, getReasonOptions } from './riskDimensions'
import { ElementCapabilityBanner } from './ElementCapabilityBanner'
import { ElementRuleReferencesCard } from './ElementRuleReferencesCard'
import { TaxonomyBindingsEditor } from '../../components/admin-sensitive/TaxonomyBindingsEditor'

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
  tagIds: [] as string[],
  groupIds: [] as string[],
}

type TermsResponse = Paged<SensitiveLibraryTermItem> & { ok: true }

const TERM_TABS = [
  { key: 'terms', label: '单一词' },
  { key: 'cooccurrence', label: '组合词' },
] as const

type TermTabKey = (typeof TERM_TABS)[number]['key']

function TermsPanel() {
  const [data, setData] = useState<TermsResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [activeRelease, setActiveRelease] = useState<SensitiveLibraryReleaseItem | null>(null)

  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [enabled, setEnabled] = useState('')
  const [published, setPublished] = useState('')

  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [tags, setTags] = useState<Array<{id:string;name:string}>>([])
  const [groups, setGroups] = useState<Array<{id:string;name:string}>>([])

  const totalPages = useMemo(() => (data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1), [data])
  const tagNameMap = useMemo(() => new Map(tags.map((item) => [item.id, item.name])), [tags])
  const groupNameMap = useMemo(() => new Map(groups.map((item) => [item.id, item.name])), [groups])
  const formatBindings = (tagIds?: string[], groupIds?: string[]) => {
    const tags = (Array.isArray(tagIds) ? tagIds : []).map((id) => tagNameMap.get(String(id)) || String(id))
    const groups = (Array.isArray(groupIds) ? groupIds : []).map((id) => groupNameMap.get(String(id)) || String(id))
    return `标签: ${tags.length ? tags.join(' / ') : '—'}；集合: ${groups.length ? groups.join(' / ') : '—'}`
  }

  const formatTagNames = (tagIds?: string[]) => {
    const tagNames = (Array.isArray(tagIds) ? tagIds : []).map((id) => tagNameMap.get(String(id)) || String(id))
    return tagNames.length ? tagNames.join(' / ') : '—'
  }
  const formatGroupNames = (groupIds?: string[]) => {
    const groupNames = (Array.isArray(groupIds) ? groupIds : []).map((id) => groupNameMap.get(String(id)) || String(id))
    return groupNames.length ? groupNames.join(' / ') : '—'
  }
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
      const resp = await apiGet<TermsResponse>(`/api/admin/sensitive/terms?${params.toString()}`)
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
    ;(async () => {
      try {
        const [tagResp, groupResp] = await Promise.all([
          apiGet<{items:Array<{id:string;name:string}>}>(`/api/admin/sensitive/taxonomy/tags?status=ENABLED&pageSize=200`),
          apiGet<{items:Array<{id:string;name:string}>}>(`/api/admin/sensitive/taxonomy/groups?status=ENABLED&pageSize=200`),
        ])
        setTags(tagResp.items || [])
        setGroups(groupResp.items || [])
      } catch {}
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    ;(async () => {
      try {
        const resp = await apiGet<{ ok: true; item: SensitiveLibraryReleaseItem | null }>('/api/admin/sensitive/releases/active')
        setActiveRelease(resp.item)
      } catch {
        setActiveRelease(null)
      }
    })()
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
      tagIds: (item as any).tagIds || [],
      groupIds: (item as any).groupIds || [],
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
      tagIds: form.tagIds,
      groupIds: form.groupIds,
    }
    if (!payload.term) {
      setErr('请填写 term')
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
        await apiPut(`/api/admin/sensitive/terms/${editingId}`, payload)
        setOk('要素已更新')
      } else {
        await apiPost('/api/admin/sensitive/terms', payload)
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
      await apiPatch(`/api/admin/sensitive/terms/${item.id}/enabled`, { enabled: !item.enabled })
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
          <div className="title">敏感元素库 · 单一词</div>
          <div className="small">维护可识别的词级元素，供过滤规则在判定逻辑中引用。</div>
        </div>
        <div className="row">
          <button onClick={() => load(page)}>刷新</button>
        </div>
      </div>
      <ElementCapabilityBanner />

      <div className="card" style={{ borderColor: err ? '#f3c1c1' : ok ? '#bfe3c2' : '#facc15', color: err ? '#a40000' : ok ? '#1e6630' : '#854d0e', marginBottom: 12 }}>
        {err || ok || '已保存为草稿，需发布规则包后生效。'}
        {!err && !ok && <a href="/app/admin/sensitive/publish-center" style={{ marginLeft: 8 }}>去发布中心</a>}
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
            <option value="">是否入快照</option>
            <option value="true">已入快照</option>
            <option value="false">未入快照</option>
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
        <div className="small muted" style={{ marginTop: 6 }}>该字段为元素的默认风险标注，用于提示与分组；最终裁决由过滤规则与机审结果决定。</div>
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
          <div className="small muted" style={{ gridColumn: '1 / span 2', marginTop: 4 }}>词形扩展（机审归一化）</div>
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
          <TaxonomyBindingsEditor
            tagIds={form.tagIds}
            groupIds={form.groupIds}
            tags={tags}
            groups={groups}
            onChangeTagIds={(tagIds) => setForm((prev) => ({ ...prev, tagIds }))}
            onChangeGroupIds={(groupIds) => setForm((prev) => ({ ...prev, groupIds }))}
          />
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
          {editingId && <button onClick={async () => { try { const resp = await generateRecommendedRuleFromTerm(editingId); setOk(resp.message || `已生成规则 ${resp.ruleId}`) } catch (error: any) { setErr(error?.message || '生成推荐规则失败') } }}>生成推荐规则</button>}
        </div>
      </div>

      <ElementRuleReferencesCard elementId={editingId ? String(editingId) : null} />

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
              <th style={{ width: 120 }}>已入快照</th>
              <th style={{ width: 120 }}>状态</th>
              <th style={{ width: 180 }}>标签</th>
              <th style={{ width: 180 }}>集合</th>
              <th style={{ width: 200 }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((item) => (
              <tr key={item.id}>
                <td>{item.id}</td>
                <td>
                  <div style={{ fontWeight: 700 }}>{item.term}</div>
                  <div className="small muted">aliases: {Array.isArray((item as any).aliases) && (item as any).aliases.length > 0 ? (item as any).aliases.slice(0, 3).join(' / ') : '—'}</div>
                  <div className="small muted">variants: {Array.isArray((item as any).variants) && (item as any).variants.length > 0 ? (item as any).variants.slice(0, 3).join(' / ') : '—'}</div>
                  <div className="small muted">synonyms: {Array.isArray((item as any).synonyms) && (item as any).synonyms.length > 0 ? (item as any).synonyms.slice(0, 3).join(' / ') : '—'}</div>
                  <div className="small muted">{formatBindings((item as any).tagIds, (item as any).groupIds)}</div>
                </td>
                <td>{getLanguageLabel(item.language)}</td>
                <td>{item.dimension || '-'}</td>
                <td>{item.reasonCode || '-'}</td>
                <td><span className="badge">{item.level}</span></td>
                <td><span className="badge">{activeTermIds.has(item.id) ? '已入快照' : '-'}</span></td>
                <td>
                  <span className="badge">{item.enabled ? '启用' : '停用'}</span>
                </td>
                <td>
                  <span className="small">{formatTagNames((item as any).tagIds)}</span>
                </td>
                <td>
                  <span className="small">{formatGroupNames((item as any).groupIds)}</span>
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
                <td colSpan={11} style={{ padding: 16 }}>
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

export function SensitiveTermsLibraryPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState<TermTabKey>('terms')

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const tab = params.get('tab')
    if (tab === 'releases') {
      navigate('/app/admin/sensitive/releases', { replace: true })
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
      {activeTab === 'cooccurrence' && <SensitiveCooccurrencePage />}
    </div>
  )
}

export default SensitiveTermsLibraryPage
