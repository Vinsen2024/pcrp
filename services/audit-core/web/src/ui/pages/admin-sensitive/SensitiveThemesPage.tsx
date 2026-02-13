import React, { useEffect, useMemo, useState } from 'react'
import { apiGet, apiPatch, apiPost, apiPut } from '../../../api/client'
import type { SensitiveLevel, SensitiveThemeItem, SensitiveLibraryReleaseItem } from '../../../types/dto'
import { DIMENSION_OPTIONS, getReasonOptions } from './riskDimensions'
import { ElementCapabilityBanner } from './ElementCapabilityBanner'
import { ElementRuleReferencesCard } from './ElementRuleReferencesCard'
import { useTaxonomyOptions } from '../../components/admin-sensitive/useTaxonomyOptions'
import { TaxonomyBindingsEditor } from '../../components/admin-sensitive/TaxonomyBindingsEditor'

const LEVEL_OPTIONS: SensitiveLevel[] = ['HIGH', 'MEDIUM', 'LOW']

type ThemesResponse = { ok: true; items: SensitiveThemeItem[] }

type ThemeFormState = {
  code: string
  name: string
  description: string
  dimension: string
  reasonCode: string
  level: SensitiveLevel
  enabled: boolean
  aliasesText: string
  variantsText: string
  synonymsText: string
  tagIds: string[]
  groupIds: string[]
}

const emptyForm: ThemeFormState = {
  code: '',
  name: '',
  description: '',
  dimension: '',
  reasonCode: '',
  level: 'MEDIUM',
  enabled: true,
  aliasesText: '',
  variantsText: '',
  synonymsText: '',
  tagIds: [],
  groupIds: [],
}

export function SensitiveThemesPage() {
  const [items, setItems] = useState<SensitiveThemeItem[]>([])
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [enabledFilter, setEnabledFilter] = useState('')
  const [publishedFilter, setPublishedFilter] = useState('')
  const [query, setQuery] = useState('')
  const [activeRelease, setActiveRelease] = useState<SensitiveLibraryReleaseItem | null>(null)

  const [form, setForm] = useState<ThemeFormState>(emptyForm)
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
  const sortedItems = useMemo(
    () => [...items].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN')),
    [items],
  )
  const filteredItems = useMemo(() => {
    const trimmed = query.trim().toLowerCase()
    if (!trimmed) return sortedItems
    return sortedItems.filter((item) => {
      if (item.name.toLowerCase().includes(trimmed)) return true
      if (item.code.toLowerCase().includes(trimmed)) return true
      return (item.description || '').toLowerCase().includes(trimmed)
    })
  }, [query, sortedItems])
  const activeThemeIds = useMemo(
    () => new Set((activeRelease?.themes || []).map((item) => item.id)),
    [activeRelease],
  )

  async function load() {
    setLoading(true)
    setErr('')
    try {
      const params = new URLSearchParams()
      if (enabledFilter) params.set('enabled', enabledFilter)
      if (publishedFilter) params.set('published', publishedFilter)
      const resp = await apiGet<ThemesResponse>(`/api/admin/sensitive/themes?${params.toString()}`)
      setItems(resp.items)
    } catch (error: any) {
      setErr(error?.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabledFilter, publishedFilter])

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

  function resetForm() {
    setEditingId(null)
    setForm(emptyForm)
  }

  function startEdit(item: SensitiveThemeItem) {
    setEditingId(item.id)
    setForm({
      code: item.code,
      name: item.name,
      description: item.description || '',
      dimension: item.dimension || '',
      reasonCode: item.reasonCode || '',
      level: item.level,
      enabled: item.enabled,
      aliasesText: (item.aliases || []).join('\n'),
      variantsText: (item.variants || []).join('\n'),
      synonymsText: (item.synonyms || []).join('\n'),
      tagIds: Array.isArray((item as any).tagIds) ? (item as any).tagIds : [],
      groupIds: Array.isArray((item as any).groupIds) ? (item as any).groupIds : [],
    })
    setOk('')
    setErr('')
  }

  async function save() {
    const payload = {
      code: form.code.trim(),
      name: form.name.trim(),
      description: form.description.trim(),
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
    if (!payload.code || !payload.name) {
      setErr('请填写 code 与 name')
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
        await apiPut(`/api/admin/sensitive/themes/${editingId}`, payload)
        setOk('敏感主题已更新')
      } else {
        await apiPost('/api/admin/sensitive/themes', payload)
        setOk('敏感主题已新增')
      }
      resetForm()
      await load()
    } catch (error: any) {
      setErr(error?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function toggleEnabled(item: SensitiveThemeItem) {
    setErr('')
    setOk('')
    try {
      await apiPatch(`/api/admin/sensitive/themes/${item.id}/enabled`, { enabled: !item.enabled })
      setOk(item.enabled ? '已停用' : '已启用')
      await load()
    } catch (error: any) {
      setErr(error?.message || '操作失败')
    }
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">敏感元素库 · 敏感主题</div>
          <div className="small">维护主题识别元素，用于规则逻辑引用与解释。</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button onClick={load}>刷新</button>
        </div>
      </div>
      <ElementCapabilityBanner />


      {err && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{err}</div>}
      {ok && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{ok}</div>}
      <ElementRuleReferencesCard elementId={editingId ? `THEME:${editingId}` : null} />

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索 name / code"
          />
          <select value={enabledFilter} onChange={(e) => setEnabledFilter(e.target.value)}>
            <option value="">全部状态</option>
            <option value="true">启用</option>
            <option value="false">停用</option>
          </select>
          <select value={publishedFilter} onChange={(e) => setPublishedFilter(e.target.value)}>
            <option value="">是否入快照</option>
            <option value="true">已入快照</option>
            <option value="false">未入快照</option>
          </select>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="sectionTitle">新建 / 编辑主题</div>
        <div className="small muted" style={{ marginTop: 6 }}>该字段为元素的默认风险标注，用于提示与分组；最终裁决由过滤规则与机审结果决定。</div>
        <div className="grid2" style={{ marginTop: 10 }}>
          <label>
            <div className="small muted">code</div>
            <input value={form.code} onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value }))} placeholder="主题 code" />
          </label>
          <label>
            <div className="small muted">name</div>
            <input value={form.name} onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))} placeholder="主题名称" />
          </label>
          <label>
            <div className="small muted">风险维度</div>
            <select
              value={form.dimension}
              onChange={(e) => setForm((prev) => ({ ...prev, dimension: e.target.value, reasonCode: '' }))}
            >
              <option value="">请选择风险维度</option>
              {DIMENSION_OPTIONS.map((dimension) => (
                <option key={dimension} value={dimension}>{dimension}</option>
              ))}
            </select>
          </label>
          <label>
            <div className="small muted">解释维度（可选）</div>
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
          </label>
          <label style={{ gridColumn: '1 / span 2' }}>
            <div className="small muted">description</div>
            <textarea
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="可选说明"
              rows={3}
            />
          </label>
          <div className="small muted" style={{ gridColumn: '1 / span 2', marginTop: 4 }}>词形扩展（机审归一化）</div>
          <label style={{ gridColumn: '1 / span 2' }}>
            <div className="small muted">aliases（每行一个）</div>
            <textarea value={form.aliasesText} onChange={(e) => setForm((prev) => ({ ...prev, aliasesText: e.target.value }))} rows={2} />
          </label>
          <label style={{ gridColumn: '1 / span 2' }}>
            <div className="small muted">variants（每行一个）</div>
            <textarea value={form.variantsText} onChange={(e) => setForm((prev) => ({ ...prev, variantsText: e.target.value }))} rows={2} />
          </label>
          <label style={{ gridColumn: '1 / span 2' }}>
            <div className="small muted">synonyms（每行一个）</div>
            <textarea value={form.synonymsText} onChange={(e) => setForm((prev) => ({ ...prev, synonymsText: e.target.value }))} rows={2} />
          </label>
          <label>
            <div className="small muted">敏感等级</div>
            <select value={form.level} onChange={(e) => setForm((prev) => ({ ...prev, level: e.target.value as SensitiveLevel }))}>
              {LEVEL_OPTIONS.map((level) => (
                <option key={level} value={level}>{level}</option>
              ))}
            </select>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 22 }}>
            <input type="checkbox" checked={form.enabled} onChange={(e) => setForm((prev) => ({ ...prev, enabled: e.target.checked }))} />
            启用
          </label>
          <TaxonomyBindingsEditor
            tagIds={form.tagIds}
            groupIds={form.groupIds}
            tags={tags}
            groups={groups}
            onChangeTagIds={(tagIds) => setForm((prev) => ({ ...prev, tagIds }))}
            onChangeGroupIds={(groupIds) => setForm((prev) => ({ ...prev, groupIds }))}
          />
        </div>
        <div className="row" style={{ gap: 8, marginTop: 10 }}>
          <button className="primary" disabled={saving} onClick={save}>{saving ? '保存中…' : editingId ? '保存修改' : '新增主题'}</button>
          {editingId && <button onClick={resetForm}>取消编辑</button>}
        </div>
      </div>

      <div className="card">
        <div className="sectionTitle">主题列表</div>
        {loading && <div className="small" style={{ marginTop: 8 }}>加载中…</div>}
        {!loading && filteredItems.length === 0 && <div className="small" style={{ marginTop: 8 }}>暂无数据</div>}
        {!loading && filteredItems.length > 0 && (
          <table className="table" style={{ marginTop: 10 }}>
            <thead>
              <tr>
                <th>主题名称</th>
                <th style={{ width: 160 }}>主题编码</th>
                <th style={{ width: 140 }}>风险维度</th>
                <th style={{ width: 140 }}>解释维度</th>
                <th style={{ width: 120 }}>敏感等级</th>
                <th style={{ width: 120 }}>已入快照</th>
                <th style={{ width: 120 }}>状态</th>
                <th style={{ width: 180 }}>标签</th>
                <th style={{ width: 180 }}>集合</th>
                <th style={{ width: 180 }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{item.name}</div>
                    {item.description && <div className="small muted">{item.description}</div>}
                    <div className="small muted">aliases: {Array.isArray((item as any).aliases) && (item as any).aliases.length > 0 ? (item as any).aliases.slice(0, 3).join(' / ') : '—'}</div>
                    <div className="small muted">variants: {Array.isArray((item as any).variants) && (item as any).variants.length > 0 ? (item as any).variants.slice(0, 3).join(' / ') : '—'}</div>
                    <div className="small muted">synonyms: {Array.isArray((item as any).synonyms) && (item as any).synonyms.length > 0 ? (item as any).synonyms.slice(0, 3).join(' / ') : '—'}</div>
                    <div className="small muted">{formatBindings((item as any).tagIds, (item as any).groupIds)}</div>
                  </td>
                  <td>{item.code}</td>
                  <td>{item.dimension || '-'}</td>
                  <td>{item.reasonCode || '-'}</td>
                  <td><span className={`badge level-${item.level.toLowerCase()}`}>{item.level}</span></td>
                  <td><span className="badge">{activeThemeIds.has(item.id) ? '已入快照' : '-'}</span></td>
                  <td>{item.enabled ? '启用' : '停用'}</td>
                  <td><span className="small">{formatTagNames((item as any).tagIds)}</span></td>
                  <td><span className="small">{formatGroupNames((item as any).groupIds)}</span></td>
                  <td>
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      <button onClick={() => startEdit(item)}>编辑</button>
                      <button onClick={() => toggleEnabled(item)}>{item.enabled ? '停用' : '启用'}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

export default SensitiveThemesPage
