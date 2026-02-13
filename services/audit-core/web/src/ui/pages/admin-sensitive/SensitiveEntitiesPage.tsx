import React, { useEffect, useMemo, useState } from 'react'
import { apiGet, apiPatch, apiPost, apiPut } from '../../../api/client'
import type { SensitiveEntityItem, SensitiveEntityType, SensitiveLevel, SensitiveLibraryReleaseItem } from '../../../types/dto'
import { DIMENSION_OPTIONS, getReasonOptions } from './riskDimensions'
import { ElementCapabilityBanner } from './ElementCapabilityBanner'
import { ElementRuleReferencesCard } from './ElementRuleReferencesCard'
import { useTaxonomyOptions } from '../../components/admin-sensitive/useTaxonomyOptions'
import { TaxonomyBindingsEditor } from '../../components/admin-sensitive/TaxonomyBindingsEditor'

const LEVEL_OPTIONS: SensitiveLevel[] = ['HIGH', 'MEDIUM', 'LOW']
const ENTITY_TABS: Array<{ key: SensitiveEntityType; label: string }> = [
  { key: 'CONTRIBUTOR', label: 'CONTRIBUTOR' },
  { key: 'PUBLISHER', label: 'PUBLISHER' },
]

type EntitiesResponse = { ok: true; items: SensitiveEntityItem[] }

type EntityFormState = {
  type: SensitiveEntityType
  name: string
  aliasesText: string
  dimension: string
  reasonCode: string
  level: SensitiveLevel
  enabled: boolean
  tagIds: string[]
  groupIds: string[]
}

function joinAliases(aliases: string[]) {
  return aliases.join('\n')
}

function splitAliases(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

function buildEmptyForm(type: SensitiveEntityType): EntityFormState {
  return {
    type,
    name: '',
    aliasesText: '',
    dimension: '',
    reasonCode: '',
    level: 'MEDIUM',
    enabled: true,
    tagIds: [],
    groupIds: [],
  }
}

export function SensitiveEntitiesPage() {
  const [activeType, setActiveType] = useState<SensitiveEntityType>('CONTRIBUTOR')
  const [items, setItems] = useState<SensitiveEntityItem[]>([])
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [enabledFilter, setEnabledFilter] = useState('')
  const [publishedFilter, setPublishedFilter] = useState('')
  const [query, setQuery] = useState('')
  const [activeRelease, setActiveRelease] = useState<SensitiveLibraryReleaseItem | null>(null)

  const [form, setForm] = useState<EntityFormState>(() => buildEmptyForm('CONTRIBUTOR'))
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
      return (item.aliases || []).some((alias) => alias.toLowerCase().includes(trimmed))
    })
  }, [query, sortedItems])
  const activeEntityIds = useMemo(
    () => new Set((activeRelease?.entities || []).map((item) => item.id)),
    [activeRelease],
  )

  async function load(type: SensitiveEntityType = activeType) {
    setLoading(true)
    setErr('')
    try {
      const params = new URLSearchParams()
      params.set('type', type)
      if (enabledFilter) params.set('enabled', enabledFilter)
      if (publishedFilter) params.set('published', publishedFilter)
      const resp = await apiGet<EntitiesResponse>(`/api/admin/sensitive/entities?${params.toString()}`)
      setItems(resp.items)
    } catch (error: any) {
      setErr(error?.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load(activeType)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeType, enabledFilter, publishedFilter])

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

  function resetForm(type: SensitiveEntityType = activeType) {
    setEditingId(null)
    setForm(buildEmptyForm(type))
  }

  function handleTabChange(type: SensitiveEntityType) {
    setActiveType(type)
    resetForm(type)
    setOk('')
    setErr('')
  }

  function startEdit(item: SensitiveEntityItem) {
    setEditingId(item.id)
    setForm({
      type: item.type,
      name: item.name,
      aliasesText: joinAliases(item.aliases || []),
      dimension: item.dimension || '',
      reasonCode: item.reasonCode || '',
      level: item.level,
      enabled: item.enabled,
      tagIds: Array.isArray((item as any).tagIds) ? (item as any).tagIds : [],
      groupIds: Array.isArray((item as any).groupIds) ? (item as any).groupIds : [],
    })
    setOk('')
    setErr('')
  }

  async function save() {
    const name = form.name.trim()
    if (!name) {
      setErr('请填写名称')
      return
    }
    if (!form.dimension) {
      setErr('请选择风险维度')
      return
    }
    const payload = {
      type: editingId ? form.type : activeType,
      name,
      aliasesText: joinAliases(splitAliases(form.aliasesText)),
      dimension: form.dimension,
      reasonCode: form.reasonCode || null,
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
        await apiPut(`/api/admin/sensitive/entities/${editingId}`, payload)
        setOk('敏感主体已更新')
      } else {
        await apiPost('/api/admin/sensitive/entities', payload)
        setOk('敏感主体已新增')
      }
      resetForm(form.type)
      await load(form.type)
    } catch (error: any) {
      setErr(error?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function toggleEnabled(item: SensitiveEntityItem) {
    setErr('')
    setOk('')
    try {
      await apiPatch(`/api/admin/sensitive/entities/${item.id}/enabled`, { enabled: !item.enabled })
      setOk(item.enabled ? '已停用' : '已启用')
      await load(item.type)
    } catch (error: any) {
      setErr(error?.message || '操作失败')
    }
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">敏感元素库 · 敏感主体</div>
          <div className="small">维护主体识别元素（支持 aliases），用于规则引用。</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button onClick={() => load(activeType)}>刷新</button>
        </div>
      </div>
      <ElementCapabilityBanner />


      {err && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{err}</div>}
      {ok && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{ok}</div>}
      <ElementRuleReferencesCard elementId={editingId ? `ENTITY:${editingId}` : null} />

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="row" style={{ gap: 8, marginBottom: 10 }}>
          {ENTITY_TABS.map((tab) => (
            <button
              key={tab.key}
              className={tab.key === activeType ? 'primary' : ''}
              onClick={() => handleTabChange(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索名称 / alias"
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
        <div className="sectionTitle">新建 / 编辑主体</div>
        <div className="small muted" style={{ marginTop: 6 }}>该字段为元素的默认风险标注，用于提示与分组；最终裁决由过滤规则与机审结果决定。</div>
        <div className="grid2" style={{ marginTop: 10 }}>
          <label>
            <div className="small muted">名称</div>
            <input value={form.name} onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))} placeholder="主体名称" />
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
        <label style={{ display: 'block', marginTop: 10 }}>
          <div className="small muted">别名（每行一个 alias）</div>
          <textarea
            value={form.aliasesText}
            onChange={(e) => setForm((prev) => ({ ...prev, aliasesText: e.target.value }))}
            placeholder="支持缩写、多语种等别名；仅精确匹配"
            rows={5}
          />
        </label>
        <div className="row" style={{ gap: 8, marginTop: 10 }}>
          <button className="primary" disabled={saving} onClick={save}>{saving ? '保存中…' : editingId ? '保存修改' : '新增主体'}</button>
          {editingId && <button onClick={() => resetForm(form.type)}>取消编辑</button>}
        </div>
      </div>

      <div className="card">
        <div className="sectionTitle">主体列表</div>
        {loading && <div className="small" style={{ marginTop: 8 }}>加载中…</div>}
        {!loading && filteredItems.length === 0 && <div className="small" style={{ marginTop: 8 }}>暂无数据</div>}
        {!loading && filteredItems.length > 0 && (
          <table className="table" style={{ marginTop: 10 }}>
            <thead>
              <tr>
                <th style={{ width: 90 }}>类型</th>
                <th>名称</th>
                <th style={{ width: 120 }}>别名数量</th>
                <th style={{ width: 140 }}>风险维度</th>
                <th style={{ width: 140 }}>解释维度</th>
                <th style={{ width: 120 }}>敏感等级</th>
                <th style={{ width: 120 }}>已入快照</th>
                <th style={{ width: 120 }}>启用状态</th>
                <th style={{ width: 180 }}>标签</th>
                <th style={{ width: 180 }}>集合</th>
                <th style={{ width: 180 }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => (
                <tr key={item.id}>
                  <td>{item.type}</td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{item.name}</div>
                    {item.aliasesCount > 0 && (
                      <div className="small muted">aliases: {item.aliases.slice(0, 3).join(' / ')}{item.aliasesCount > 3 ? '…' : ''}</div>
                    )}
                    <div className="small muted">{formatBindings((item as any).tagIds, (item as any).groupIds)}</div>
                  </td>
                  <td>{item.aliasesCount}</td>
                  <td>{item.dimension || '-'}</td>
                  <td>{item.reasonCode || '-'}</td>
                  <td><span className={`badge level-${item.level.toLowerCase()}`}>{item.level}</span></td>
                  <td><span className="badge">{activeEntityIds.has(item.id) ? '已入快照' : '-'}</span></td>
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

export default SensitiveEntitiesPage
