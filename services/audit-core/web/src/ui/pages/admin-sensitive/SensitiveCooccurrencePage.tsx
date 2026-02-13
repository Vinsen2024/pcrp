import React, { useEffect, useMemo, useState } from 'react'
import { apiGet, apiPatch, apiPost, apiPut } from '../../../api/client'
import type { Paged, SensitiveLevel, SensitiveLibraryCooccurrenceItem, SensitiveLibraryReleaseItem } from '../../../types/dto'
import { ElementCapabilityBanner } from './ElementCapabilityBanner'
import { ElementRuleReferencesCard } from './ElementRuleReferencesCard'
import { useNavigate } from 'react-router-dom'
import { useTaxonomyOptions } from '../../components/admin-sensitive/useTaxonomyOptions'
import { TaxonomyBindingsEditor } from '../../components/admin-sensitive/TaxonomyBindingsEditor'

const LEVEL_OPTIONS: SensitiveLevel[] = ['HIGH', 'MEDIUM', 'LOW']

const emptyForm = {
  anchor: '',
  companionsText: '',
  slop: '',
  level: 'MEDIUM' as SensitiveLevel,
  enabled: true,
  tagIds: [] as string[],
  groupIds: [] as string[],
}

type CooccurrenceResponse = Paged<SensitiveLibraryCooccurrenceItem> & { ok: true }

function companionsToText(companions: string[]) {
  return companions.join('\n')
}

export function SensitiveCooccurrencePage() {
  const navigate = useNavigate()
  const [data, setData] = useState<CooccurrenceResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')

  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [activeRelease, setActiveRelease] = useState<SensitiveLibraryReleaseItem | null>(null)
  const [enabled, setEnabled] = useState('')
  const [published, setPublished] = useState('')

  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const { tags, groups } = useTaxonomyOptions()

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
  const totalPages = useMemo(() => (data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1), [data])
  const activeCooccurrenceIds = useMemo(
    () => new Set((activeRelease?.cooccurrences || []).map((item) => item.id)),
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
      const resp = await apiGet<CooccurrenceResponse>(`/api/admin/sensitive/cooccurrence?${params.toString()}`)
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
    ;(async () => {
      try {
        const resp = await apiGet<{ ok: true; item: SensitiveLibraryReleaseItem | null }>('/api/admin/sensitive/releases/active')
        setActiveRelease(resp.item)
      } catch {
        setActiveRelease(null)
      }
    })()
  }, [])

  function startEdit(item: SensitiveLibraryCooccurrenceItem) {
    setEditingId(item.id)
    setForm({
      anchor: item.anchor,
      companionsText: companionsToText(item.companions),
      slop: String(item.slop ?? 60),
      level: item.level,
      enabled: item.enabled,
      tagIds: Array.isArray((item as any).tagIds) ? (item as any).tagIds : [],
      groupIds: Array.isArray((item as any).groupIds) ? (item as any).groupIds : [],
    })
    setOk('')
    setErr('')
  }

  function resetForm() {
    setEditingId(null)
    setForm(emptyForm)
  }

  async function save() {
    const anchor = form.anchor.trim()
    const companions = form.companionsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)

    if (!anchor || companions.length === 0) {
      setErr('请填写 anchor 与 companions（多行）')
      return
    }

    const slopValue = form.slop.trim() ? Number(form.slop) : undefined
    const payload = {
      anchor,
      companions,
      slop: Number.isFinite(slopValue as number) ? slopValue : undefined,
      level: form.level,
      enabled: form.enabled,
      tagIds: form.tagIds,
      groupIds: form.groupIds,
    }

    setSaving(true)
    setErr('')
    setOk('')
    try {
      if (editingId) {
        await apiPut(`/api/admin/sensitive/cooccurrence/${editingId}`, payload)
        setOk('组合要素已更新')
      } else {
        await apiPost('/api/admin/sensitive/cooccurrence', payload)
        setOk('组合要素已新增')
      }
      resetForm()
      await load(page)
    } catch (error: any) {
      setErr(error?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function toggleEnabled(item: SensitiveLibraryCooccurrenceItem) {
    setErr('')
    setOk('')
    try {
      await apiPatch(`/api/admin/sensitive/cooccurrence/${item.id}/enabled`, { enabled: !item.enabled })
      setOk(item.enabled ? '已停用' : '已启用')
      await load(page)
    } catch (error: any) {
      setErr(error?.message || '操作失败')
    }
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">敏感元素库 · 组合要素</div>
          <div className="small">维护组合识别元素（anchor/companions），用于规则引用。</div>
        </div>
        <div className="row">
          <button onClick={() => load(page)}>刷新</button>
        </div>
      </div>
      <ElementCapabilityBanner />

      <details className="card" style={{ marginBottom: 12 }}>
        <summary className="sectionTitle" style={{ cursor: 'pointer' }}>组合词（COOCCUR）说明（折叠）</summary>
        <ul className="small" style={{ marginTop: 8, marginBottom: 0, color: '#1e3a8a' }}>
          <li>COOCCUR 属于“识别材料（敏感元素）”，用于表达“锚点 + 伴随词 + 距离”等关系信息；</li>
          <li>仅维护 COOCCUR 不会直接影响机审裁决，机审判定以“过滤规则库”中的规则版本为准；</li>
          <li>若需要让组合条件参与机审判定，请到“过滤规则库”创建/维护 MATRIX 规则并发布规则集后生效。</li>
        </ul>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="primary" onClick={() => navigate('/app/admin/sensitive/rules?ruleType=MATRIX')}>去过滤规则库</button>
        </div>
      </details>


      {err && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{err}</div>}
      {ok && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{ok}</div>}

      <div className="card">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <input placeholder="搜索 anchor" value={query} onChange={(e) => setQuery(e.target.value)} />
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

      <ElementRuleReferencesCard elementId={editingId ? `COOCCUR:${editingId}` : null} />

      <div className="card">
        <div className="sectionTitle">新增 / 编辑</div>
        <div className="small muted" style={{ marginTop: 6 }}>该字段为元素的默认风险标注，用于提示与分组；最终裁决由过滤规则与机审结果决定。</div>
        <div className="grid2" style={{ marginTop: 10 }}>
          <div>
            <div className="small">Anchor</div>
            <input
              placeholder="anchor"
              value={form.anchor}
              onChange={(e) => setForm((prev) => ({ ...prev, anchor: e.target.value }))}
            />
          </div>
          <div>
            <div className="small">Slop（默认 60，可留空）</div>
            <input
              type="number"
              min={0}
              placeholder="60"
              value={form.slop}
              onChange={(e) => setForm((prev) => ({ ...prev, slop: e.target.value }))}
            />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <div className="small">Companions（多行，每行一个）</div>
            <textarea
              rows={6}
              placeholder={'companion A\ncompanion B'}
              value={form.companionsText}
              onChange={(e) => setForm((prev) => ({ ...prev, companionsText: e.target.value }))}
            />
          </div>
          <div>
            <div className="small">Level</div>
            <select
              value={form.level}
              onChange={(e) => setForm((prev) => ({ ...prev, level: e.target.value as SensitiveLevel }))}
            >
              {LEVEL_OPTIONS.map((level) => (
                <option key={level} value={level}>{level}</option>
              ))}
            </select>
          </div>
          <div className="row" style={{ alignItems: 'flex-end', gap: 12 }}>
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
          <TaxonomyBindingsEditor
            tagIds={form.tagIds}
            groupIds={form.groupIds}
            tags={tags}
            groups={groups}
            onChangeTagIds={(tagIds) => setForm((prev) => ({ ...prev, tagIds }))}
            onChangeGroupIds={(groupIds) => setForm((prev) => ({ ...prev, groupIds }))}
          />
        </div>
      </div>

      <div className="card">
        <div className="sectionTitle">组合识别材料列表</div>
        {loading && <div className="small" style={{ marginTop: 8 }}>加载中…</div>}
        <table style={{ marginTop: 10 }}>
          <thead>
            <tr>
              <th style={{ width: 80 }}>ID</th>
              <th style={{ width: 220 }}>锚词</th>
              <th>组合词</th>
              <th style={{ width: 90 }}>窗口</th>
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
                  <div style={{ fontWeight: 800 }}>{item.anchor}</div>
                  <div className="small">anchor</div>
                    <div className="small muted">{formatBindings((item as any).tagIds, (item as any).groupIds)}</div>
                </td>
                <td>
                  <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                    {item.companions.map((companion) => (
                      <span key={`${item.id}-${companion}`} className="badge">{companion}</span>
                    ))}
                  </div>
                </td>
                <td>{item.slop ?? 60}</td>
                <td><span className="badge">{item.level}</span></td>
                <td><span className="badge">{activeCooccurrenceIds.has(item.id) ? '已入快照' : '-'}</span></td>
                <td><span className="badge">{item.enabled ? '启用' : '停用'}</span></td>
                <td><span className="small">{formatTagNames((item as any).tagIds)}</span></td>
                <td><span className="small">{formatGroupNames((item as any).groupIds)}</span></td>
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
                <td colSpan={10} style={{ padding: 16 }}>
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

export default SensitiveCooccurrencePage
