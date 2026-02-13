import React, { useEffect, useMemo, useState } from 'react'
import { apiGet, apiPatch, apiPost, apiPut } from '../../../api/client'
import type { RuleView } from '../../../api/machineReviewRules'
import type { SensitiveEntityItem, SensitiveLibraryCooccurrenceItem, SensitiveLibraryTermItem, SensitiveThemeItem } from '../../../types/dto'

type TaxonomyTab = 'tags' | 'groups'

type TaxItem = {
  id: string
  name: string
  category?: string | null
  description?: string | null
  status: 'ENABLED' | 'DISABLED' | string
  updatedAt?: string | null
  createdAt?: string | null
}

type UsageResponse = { ok: true; boundElementsCount: number; referencedRulesCount: number }

type UsageMap = Record<string, { boundElementsCount: number; referencedRulesCount: number }>

type ElementReference = {
  kind: 'TERM' | 'ENTITY' | 'THEME' | 'COOCCURRENCE'
  id: number
  name: string
  dimension?: string | null
  level?: string | null
  tagIds?: string[]
  groupIds?: string[]
}

function formatTime(value?: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString()
}

function parseMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === 'string') return error
  return fallback
}

function endpoint(tab: TaxonomyTab) {
  return tab === 'tags' ? 'tags' : 'groups'
}

function toArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.map((it) => String(it))
}

function extractSelectorIds(rule: RuleView, tab: TaxonomyTab): string[] {
  const targetType = tab === 'tags' ? 'TAG' : 'GROUP'
  const evidence = (rule.ruleEvidence || {}) as Record<string, unknown>
  const collected: string[] = []

  function collectFromSelector(selector: unknown) {
    if (!selector || typeof selector !== 'object') return
    const current = selector as Record<string, unknown>
    if (String(current.type || '').toUpperCase() === targetType) {
      collected.push(...toArray(current.ids))
    }
  }

  collectFromSelector(evidence.selector)
  collectFromSelector(evidence.leftSelector)
  collectFromSelector(evidence.rightSelector)
  return Array.from(new Set(collected))
}

export function TaxonomyPage() {
  const [tab, setTab] = useState<TaxonomyTab>('tags')
  const [items, setItems] = useState<TaxItem[]>([])
  const [loading, setLoading] = useState(false)
  const [globalQuery, setGlobalQuery] = useState('')
  const [status, setStatus] = useState('')
  const [showHelp, setShowHelp] = useState(false)

  const [selected, setSelected] = useState<TaxItem | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerMode, setDrawerMode] = useState<'view' | 'create'>('view')

  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const [usageLoading, setUsageLoading] = useState(false)
  const [usageMap, setUsageMap] = useState<UsageMap>({})
  const [usage, setUsage] = useState<{ boundElementsCount: number; referencedRulesCount: number } | null>(null)

  const [elementsLoading, setElementsLoading] = useState(false)
  const [ruleRefsLoading, setRuleRefsLoading] = useState(false)
  const [elementRefs, setElementRefs] = useState<ElementReference[]>([])
  const [ruleRefs, setRuleRefs] = useState<RuleView[]>([])

  const [allTerms, setAllTerms] = useState<SensitiveLibraryTermItem[]>([])
  const [allEntities, setAllEntities] = useState<SensitiveEntityItem[]>([])
  const [allThemes, setAllThemes] = useState<SensitiveThemeItem[]>([])
  const [allCooccurrence, setAllCooccurrence] = useState<SensitiveLibraryCooccurrenceItem[]>([])
  const [allTags, setAllTags] = useState<TaxItem[]>([])
  const [allGroups, setAllGroups] = useState<TaxItem[]>([])
  const [elementSearch, setElementSearch] = useState('')
  const [selectedAdds, setSelectedAdds] = useState<string[]>([])
  const [selectedTagSeeds, setSelectedTagSeeds] = useState<string[]>([])
  const [selectedGroupSeeds, setSelectedGroupSeeds] = useState<string[]>([])
  const [memberSaving, setMemberSaving] = useState(false)

  async function load() {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams()
      params.set('pageSize', '200')
      if (globalQuery.trim()) params.set('query', globalQuery.trim())
      if (status) params.set('status', status)
      const resp = await apiGet<{ items: TaxItem[] }>(`/api/admin/sensitive/taxonomy/${endpoint(tab)}?${params.toString()}`)
      const nextItems = resp.items || []
      setItems(nextItems)
      setUsageMap({})
      setUsageLoading(true)
      Promise.all(
        nextItems.map(async (item) => {
          try {
            const itemUsage = await apiGet<UsageResponse>(`/api/admin/sensitive/taxonomy/${endpoint(tab)}/${item.id}/usage`)
            return [item.id, { boundElementsCount: itemUsage.boundElementsCount || 0, referencedRulesCount: itemUsage.referencedRulesCount || 0 }] as const
          } catch {
            return [item.id, { boundElementsCount: 0, referencedRulesCount: 0 }] as const
          }
        }),
      ).then((pairs) => {
        setUsageMap(Object.fromEntries(pairs))
      }).finally(() => setUsageLoading(false))
    } catch (err) {
      setError(parseMessage(err, '加载失败'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  function openCreate(target: TaxonomyTab) {
    setTab(target)
    setDrawerMode('create')
    setDrawerOpen(true)
    setSelected(null)
    setName('')
    setCategory('')
    setDescription('')
    setUsage(null)
    setElementRefs([])
    setRuleRefs([])
    setSelectedAdds([])
    setSelectedTagSeeds([])
    setSelectedGroupSeeds([])
    setElementSearch('')
    setError('')
    void loadElementSources()
    void loadTaxonomyOptions()
  }

  async function loadTaxonomyOptions() {
    try {
      const [tagsResp, groupsResp] = await Promise.all([
        apiGet<{ items: TaxItem[] }>(`/api/admin/sensitive/taxonomy/tags?pageSize=500`),
        apiGet<{ items: TaxItem[] }>(`/api/admin/sensitive/taxonomy/groups?pageSize=500`),
      ])
      setAllTags(tagsResp.items || [])
      setAllGroups(groupsResp.items || [])
    } catch {
      setAllTags([])
      setAllGroups([])
    }
  }

  async function loadElementSources() {
    try {
      const [termsResp, entitiesAResp, entitiesBResp, themesResp, coResp] = await Promise.all([
        apiGet<{ items: SensitiveLibraryTermItem[] }>(`/api/admin/sensitive/terms?page=1&pageSize=500`),
        apiGet<{ items: SensitiveEntityItem[] }>(`/api/admin/sensitive/entities?type=CONTRIBUTOR&page=1&pageSize=500`),
        apiGet<{ items: SensitiveEntityItem[] }>(`/api/admin/sensitive/entities?type=PUBLISHER&page=1&pageSize=500`),
        apiGet<{ items: SensitiveThemeItem[] }>(`/api/admin/sensitive/themes?page=1&pageSize=500`),
        apiGet<{ items: SensitiveLibraryCooccurrenceItem[] }>(`/api/admin/sensitive/cooccurrence?page=1&pageSize=500`),
      ])
      const nextTerms = termsResp.items || []
      const nextEntities = [...(entitiesAResp.items || []), ...(entitiesBResp.items || [])]
      const nextThemes = themesResp.items || []
      const nextCooccurrence = coResp.items || []
      setAllTerms(nextTerms)
      setAllEntities(nextEntities)
      setAllThemes(nextThemes)
      setAllCooccurrence(nextCooccurrence)
      return { terms: nextTerms, entities: nextEntities, themes: nextThemes, cooccurrence: nextCooccurrence }
    } catch {
      setAllTerms([])
      setAllEntities([])
      setAllThemes([])
      setAllCooccurrence([])
      return { terms: [], entities: [], themes: [], cooccurrence: [] }
    }
  }

  async function loadElementRefs(item: TaxItem) {
    setElementsLoading(true)
    try {
      const source = await loadElementSources()

      const matches = (ids?: string[]) => Array.isArray(ids) && ids.map(String).includes(String(item.id))
      const refs: ElementReference[] = [
        ...source.terms.filter((it) => (tab === 'tags' ? matches(it.tagIds) : matches(it.groupIds))).map((it) => ({ kind: 'TERM' as const, id: it.id, name: it.term, dimension: it.dimension, level: it.level, tagIds: it.tagIds, groupIds: it.groupIds })),
        ...source.entities.filter((it) => (tab === 'tags' ? matches(it.tagIds) : matches(it.groupIds))).map((it) => ({ kind: 'ENTITY' as const, id: it.id, name: it.name, dimension: it.dimension, level: it.level, tagIds: it.tagIds, groupIds: it.groupIds })),
        ...source.themes.filter((it) => (tab === 'tags' ? matches(it.tagIds) : matches(it.groupIds))).map((it) => ({ kind: 'THEME' as const, id: it.id, name: it.name, dimension: it.dimension, level: it.level, tagIds: it.tagIds, groupIds: it.groupIds })),
        ...source.cooccurrence.filter((it) => (tab === 'tags' ? matches(it.tagIds) : matches(it.groupIds))).map((it) => ({ kind: 'COOCCURRENCE' as const, id: it.id, name: `${it.anchor} + ${(it.companions || []).join(' / ')}`, level: it.level, tagIds: it.tagIds, groupIds: it.groupIds })),
      ]
      setElementRefs(refs)
    } catch {
      setElementRefs([])
    } finally {
      setElementsLoading(false)
    }
  }

  async function loadRuleRefs(item: TaxItem) {
    setRuleRefsLoading(true)
    try {
      const resp = await apiGet<{ items: RuleView[] }>(`/api/machine-review/rules`)
      setRuleRefs((resp.items || []).filter((rule) => extractSelectorIds(rule, tab).includes(String(item.id))))
    } catch {
      setRuleRefs([])
    } finally {
      setRuleRefsLoading(false)
    }
  }

  async function openDetail(item: TaxItem) {
    setDrawerMode('view')
    setDrawerOpen(true)
    setSelected(item)
    setName(item.name || '')
    setCategory(item.category || '')
    setDescription(item.description || '')
    setError('')
    setElementRefs([])
    setRuleRefs([])
    setSelectedAdds([])
    setElementSearch('')
    setUsageLoading(true)
    try {
      const resp = await apiGet<UsageResponse>(`/api/admin/sensitive/taxonomy/${endpoint(tab)}/${item.id}/usage`)
      setUsage({ boundElementsCount: resp.boundElementsCount || 0, referencedRulesCount: resp.referencedRulesCount || 0 })
    } catch {
      setUsage({ boundElementsCount: 0, referencedRulesCount: 0 })
    } finally {
      setUsageLoading(false)
    }
    loadElementRefs(item)
    loadRuleRefs(item)
  }

  async function saveCreate() {
    if (!name.trim()) {
      setError('名称不能为空')
      return
    }
    setError('')
    setMessage('')
    try {
      let createdId: string | null = null
      if (tab === 'tags') {
        const created = await apiPost<TaxItem>('/api/admin/sensitive/taxonomy/tags', {
          name: name.trim(),
          category: category.trim() || null,
          description: description.trim() || null,
        })
        createdId = created?.id ? String(created.id) : null
      } else {
        const created = await apiPost<TaxItem>('/api/admin/sensitive/taxonomy/groups', {
          name: name.trim(),
          description: description.trim() || null,
        })
        createdId = created?.id ? String(created.id) : null
      }

      if (tab === 'groups') {
        const targetGroupId = createdId || ''
        const selectedKeys = new Set(selectedAdds)
        const selectedTagIds = new Set(selectedTagSeeds)
        const selectedGroupIds = new Set(selectedGroupSeeds)

        const collect = (kind: ElementReference['kind'], id: number) => selectedKeys.add(`${kind}:${id}`)
        allTerms.forEach((it) => {
          if ((it.tagIds || []).some((id) => selectedTagIds.has(String(id))) || (it.groupIds || []).some((id) => selectedGroupIds.has(String(id)))) collect('TERM', it.id)
        })
        allEntities.forEach((it) => {
          if ((it.tagIds || []).some((id) => selectedTagIds.has(String(id))) || (it.groupIds || []).some((id) => selectedGroupIds.has(String(id)))) collect('ENTITY', it.id)
        })
        allThemes.forEach((it) => {
          if ((it.tagIds || []).some((id) => selectedTagIds.has(String(id))) || (it.groupIds || []).some((id) => selectedGroupIds.has(String(id)))) collect('THEME', it.id)
        })
        allCooccurrence.forEach((it) => {
          if ((it.tagIds || []).some((id) => selectedTagIds.has(String(id))) || (it.groupIds || []).some((id) => selectedGroupIds.has(String(id)))) collect('COOCCURRENCE', it.id)
        })

        if (targetGroupId && selectedKeys.size > 0) {
          for (const key of selectedKeys) {
            const [kind, rawId] = key.split(':')
            const id = Number(rawId)
            const currentGroupIds = getElementCurrentGroupIds(kind as ElementReference['kind'], id)
            await saveElementBinding(kind as ElementReference['kind'], id, [...currentGroupIds, targetGroupId])
          }
        }
      }
      setDrawerOpen(false)
      setMessage('创建成功')
      await load()
    } catch (err) {
      setError(parseMessage(err, '创建失败'))
    }
  }

  async function saveDetail() {
    if (!selected || !name.trim()) {
      setError('名称不能为空')
      return
    }
    setError('')
    setMessage('')
    try {
      await apiPatch(`/api/admin/sensitive/taxonomy/${endpoint(tab)}/${selected.id}`, {
        name: name.trim(),
        description: description.trim() || null,
      })
      setMessage('保存成功')
      setSelected((prev) => (prev ? { ...prev, name: name.trim(), description: description.trim() || null } : prev))
      await load()
    } catch (err) {
      setError(parseMessage(err, '保存失败'))
    }
  }

  async function toggleStatus(item: TaxItem) {
    const next = item.status === 'ENABLED' ? 'DISABLED' : 'ENABLED'
    const confirmed = window.confirm(`确认${next === 'ENABLED' ? '启用' : '禁用'} ${item.name} 吗？`)
    if (!confirmed) return
    setError('')
    setMessage('')
    try {
      await apiPatch(`/api/admin/sensitive/taxonomy/${endpoint(tab)}/${item.id}`, { status: next })
      setMessage(`已${next === 'ENABLED' ? '启用' : '禁用'}：${item.name}`)
      await load()
      if (selected?.id === item.id) setSelected({ ...item, status: next })
    } catch (err) {
      setError(parseMessage(err, '操作失败'))
    }
  }

  async function saveElementBinding(kind: ElementReference['kind'], id: number, nextGroupIds: string[]) {
    const groupIdSet = Array.from(new Set(nextGroupIds.map(String)))
    if (kind === 'TERM') {
      const source = allTerms.find((it) => it.id === id)
      if (!source) return
      await apiPut(`/api/admin/sensitive/terms/${id}`, {
        term: source.term,
        language: source.language,
        aliasesText: (source.aliases || []).join('\n'),
        variantsText: (source.variants || []).join('\n'),
        synonymsText: (source.synonyms || []).join('\n'),
        dimension: source.dimension,
        reasonCode: source.reasonCode,
        level: source.level,
        enabled: source.enabled,
        tagIds: source.tagIds || [],
        groupIds: groupIdSet,
      })
      return
    }
    if (kind === 'ENTITY') {
      const source = allEntities.find((it) => it.id === id)
      if (!source) return
      await apiPut(`/api/admin/sensitive/entities/${id}`, {
        type: source.type,
        name: source.name,
        aliasesText: (source.aliases || []).join('\n'),
        dimension: source.dimension,
        reasonCode: source.reasonCode,
        level: source.level,
        enabled: source.enabled,
        tagIds: source.tagIds || [],
        groupIds: groupIdSet,
      })
      return
    }
    if (kind === 'THEME') {
      const source = allThemes.find((it) => it.id === id)
      if (!source) return
      await apiPut(`/api/admin/sensitive/themes/${id}`, {
        code: source.code,
        name: source.name,
        description: source.description || null,
        aliasesText: (source.aliases || []).join('\n'),
        variantsText: (source.variants || []).join('\n'),
        synonymsText: (source.synonyms || []).join('\n'),
        dimension: source.dimension,
        reasonCode: source.reasonCode,
        level: source.level,
        enabled: source.enabled,
        tagIds: source.tagIds || [],
        groupIds: groupIdSet,
      })
      return
    }
    const source = allCooccurrence.find((it) => it.id === id)
    if (!source) return
    await apiPut(`/api/admin/sensitive/cooccurrence/${id}`, {
      anchor: source.anchor,
      companions: source.companions,
      slop: source.slop,
      level: source.level,
      enabled: source.enabled,
      tagIds: source.tagIds || [],
      groupIds: groupIdSet,
    })
  }

  async function addElementsToGroup() {
    if (!selected || tab !== 'groups' || selectedAdds.length === 0) return
    setMemberSaving(true)
    setError('')
    try {
      for (const key of selectedAdds) {
        const [kind, rawId] = key.split(':')
        const id = Number(rawId)
        const currentGroupIds = getElementCurrentGroupIds(kind as ElementReference['kind'], id)
        await saveElementBinding(kind as ElementReference['kind'], id, [...currentGroupIds, selected.id])
      }
      setSelectedAdds([])
      await openDetail(selected)
      setMessage('已添加到集合')
    } catch (err) {
      setError(parseMessage(err, '添加元素失败'))
    } finally {
      setMemberSaving(false)
    }
  }

  async function removeElementFromGroup(ref: ElementReference) {
    if (!selected || tab !== 'groups') return
    setMemberSaving(true)
    setError('')
    try {
      const next = getElementCurrentGroupIds(ref.kind, ref.id).filter((id) => String(id) !== String(selected.id))
      await saveElementBinding(ref.kind, ref.id, next)
      await openDetail(selected)
      setMessage('已移出集合')
    } catch (err) {
      setError(parseMessage(err, '删除元素失败'))
    } finally {
      setMemberSaving(false)
    }
  }

  const rows = useMemo(() => items || [], [items])

  function getElementCurrentGroupIds(kind: ElementReference['kind'], id: number): string[] {
    if (kind === 'TERM') return (allTerms.find((it) => it.id === id)?.groupIds || []).map(String)
    if (kind === 'ENTITY') return (allEntities.find((it) => it.id === id)?.groupIds || []).map(String)
    if (kind === 'THEME') return (allThemes.find((it) => it.id === id)?.groupIds || []).map(String)
    return (allCooccurrence.find((it) => it.id === id)?.groupIds || []).map(String)
  }

  const addCandidates = useMemo(() => {
    if (tab !== 'groups' || !selected) return [] as ElementReference[]
    const all: ElementReference[] = [
      ...allTerms.map((it) => ({ kind: 'TERM' as const, id: it.id, name: it.term, level: it.level, groupIds: it.groupIds })),
      ...allEntities.map((it) => ({ kind: 'ENTITY' as const, id: it.id, name: it.name, level: it.level, groupIds: it.groupIds })),
      ...allThemes.map((it) => ({ kind: 'THEME' as const, id: it.id, name: it.name, level: it.level, groupIds: it.groupIds })),
      ...allCooccurrence.map((it) => ({ kind: 'COOCCURRENCE' as const, id: it.id, name: `${it.anchor} + ${(it.companions || []).join(' / ')}`, level: it.level, groupIds: it.groupIds })),
    ]
    const q = elementSearch.trim().toLowerCase()
    return all
      .filter((it) => !(it.groupIds || []).map(String).includes(String(selected.id)))
      .filter((it) => !q || it.name.toLowerCase().includes(q) || String(it.id).includes(q) || it.kind.toLowerCase().includes(q))
      .slice(0, 40)
  }, [tab, selected, allTerms, allEntities, allThemes, allCooccurrence, elementSearch])

  return (
    <div>
      <div className="pageHeader">
        <div>
          <div className="title">标签 / 集合治理</div>
          <div className="small">用于维护 selector 的分类对象（Tag / Group），供元素绑定与规则引用。</div>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <input
            placeholder={tab === 'tags' ? '搜索标签名（当前页签）' : '搜索集合名（当前页签）'}
            value={globalQuery}
            onChange={(e) => setGlobalQuery(e.target.value)}
          />
          <button onClick={load}>搜索</button>
          <button onClick={() => openCreate('tags')}>新建标签</button>
          <button className="primary" onClick={() => openCreate('groups')}>新建集合</button>
        </div>
      </div>

      {error && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{error}</div>}
      {message && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{message}</div>}

      <details className="card" style={{ marginBottom: 12 }} open={showHelp} onToggle={(e) => setShowHelp((e.target as HTMLDetailsElement).open)}>
        <summary className="sectionTitle" style={{ cursor: 'pointer' }}>帮助说明（折叠）</summary>
        <div className="small" style={{ marginTop: 8 }}>
          标签通常用于主题/维度归类；集合用于形成可复用元素池。列表仅搜索当前页签，不做跨页签混查。
        </div>
      </details>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <div className="row" style={{ gap: 8 }}>
            <button className={tab === 'tags' ? 'primary' : ''} onClick={() => setTab('tags')}>标签</button>
            <button className={tab === 'groups' ? 'primary' : ''} onClick={() => setTab('groups')}>集合</button>
          </div>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">全部状态</option>
            <option value="ENABLED">启用</option>
            <option value="DISABLED">停用</option>
          </select>
        </div>

        {loading ? (
          <div className="small muted">加载中…</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>名称</th>
                <th>状态</th>
                <th>元素数</th>
                <th>规则引用数</th>
                <th>更新时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((it) => {
                const rowUsage = usageMap[it.id]
                const elementCount = rowUsage?.boundElementsCount ?? 0
                const ruleCount = rowUsage?.referencedRulesCount ?? 0
                return (
                  <tr key={it.id}>
                    <td>
                      <button className="ghostButton" onClick={() => openDetail(it)}>{it.name}</button>
                    </td>
                    <td>{it.status === 'ENABLED' ? '启用' : '停用'}</td>
                    <td>
                      <button className="ghostButton" disabled={usageLoading || elementCount <= 0} onClick={() => openDetail(it)}>
                        {usageLoading && !rowUsage ? '加载中…' : elementCount}
                      </button>
                    </td>
                    <td>
                      <button className="ghostButton" disabled={usageLoading || ruleCount <= 0} onClick={() => openDetail(it)}>
                        {usageLoading && !rowUsage ? '加载中…' : ruleCount}
                      </button>
                    </td>
                    <td>{formatTime(it.updatedAt || it.createdAt)}</td>
                    <td>
                      <button onClick={() => toggleStatus(it)}>{it.status === 'ENABLED' ? '停用' : '启用'}</button>
                    </td>
                  </tr>
                )
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="small muted">暂无数据</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {drawerOpen && (
        <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)}>
          <aside className="drawer-panel-wide drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-header">
              <div>
                <div className="drawer-title">{drawerMode === 'create' ? (tab === 'tags' ? '新建标签' : '新建集合') : name || '详情'}</div>
                {drawerMode === 'view' && selected && <div className="small">状态：{selected.status === 'ENABLED' ? '启用' : '停用'}</div>}
              </div>
              <div className="row" style={{ gap: 8 }}>
                {drawerMode === 'view' && selected && (
                  <button onClick={() => toggleStatus(selected)}>{selected.status === 'ENABLED' ? '停用' : '启用'}</button>
                )}
              </div>
            </div>

            <div className="drawer-body">
              <div className="small" style={{ marginBottom: 6 }}>名称</div>
              <input value={name} onChange={(e) => setName(e.target.value)} style={{ width: '100%' }} />
              {tab === 'tags' && (
                <>
                  <div className="small" style={{ marginTop: 10, marginBottom: 6 }}>分类（只读）</div>
                  <input value={category} disabled style={{ width: '100%' }} />
                </>
              )}
              <div className="small" style={{ marginTop: 10, marginBottom: 6 }}>描述</div>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} style={{ width: '100%' }} />

              {drawerMode === 'view' && selected && (
                <>
                  <div className="sectionTitle" style={{ marginTop: 14 }}>使用情况</div>
                  <div className="small">元素数：{usageLoading ? '加载中…' : usage?.boundElementsCount ?? 0}</div>
                  <div className="small">规则引用数：{usageLoading ? '加载中…' : usage?.referencedRulesCount ?? 0}</div>
                  <div className="small">更新时间：{formatTime(selected.updatedAt || selected.createdAt)}</div>

                  {tab === 'groups' && (
                    <details style={{ marginTop: 12 }} open>
                      <summary className="sectionTitle" style={{ cursor: 'pointer' }}>添加元素（支持检索多选）</summary>
                      <div className="row" style={{ marginTop: 8, gap: 8 }}>
                        <input value={elementSearch} onChange={(e) => setElementSearch(e.target.value)} placeholder="输入名称/ID/类型检索元素" style={{ minWidth: 300 }} />
                        <button className="primary" onClick={addElementsToGroup} disabled={memberSaving || selectedAdds.length === 0}>添加选中（{selectedAdds.length}）</button>
                      </div>
                      <div style={{ maxHeight: 220, overflow: 'auto', marginTop: 8, border: '1px solid #dfe1e6', borderRadius: 8, padding: 8 }}>
                        {addCandidates.length === 0 ? (
                          <div className="small muted">暂无可添加元素</div>
                        ) : addCandidates.map((it) => {
                          const key = `${it.kind}:${it.id}`
                          return (
                            <label key={key} className="row" style={{ gap: 8, marginBottom: 6 }}>
                              <input type="checkbox" checked={selectedAdds.includes(key)} onChange={(e) => setSelectedAdds((prev) => e.target.checked ? [...prev, key] : prev.filter((x) => x !== key))} />
                              <span className="small">[{it.kind}] {it.name} (#{it.id})</span>
                            </label>
                          )
                        })}
                      </div>
                    </details>
                  )}

                  <details style={{ marginTop: 12 }}>
                    <summary className="sectionTitle" style={{ cursor: 'pointer' }}>元素明细（{elementRefs.length}）</summary>
                    {elementsLoading ? (
                      <div className="small muted" style={{ marginTop: 8 }}>加载中…</div>
                    ) : elementRefs.length === 0 ? (
                      <div className="small muted" style={{ marginTop: 8 }}>暂无元素引用</div>
                    ) : (
                      <table className="table" style={{ marginTop: 8 }}>
                        <thead>
                          <tr>
                            <th style={{ width: 140 }}>元素类型</th>
                            <th>元素名称</th>
                            <th style={{ width: 120 }}>维度</th>
                            <th style={{ width: 120 }}>等级</th>
                            {tab === 'groups' && <th style={{ width: 90 }}>操作</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {elementRefs.map((ref) => (
                            <tr key={`${ref.kind}-${ref.id}`}>
                              <td>{ref.kind}</td>
                              <td>{ref.name}</td>
                              <td>{ref.dimension || '—'}</td>
                              <td>{ref.level || '—'}</td>
                              {tab === 'groups' && (
                                <td>
                                  <button disabled={memberSaving} onClick={() => removeElementFromGroup(ref)}>删除</button>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </details>

                  <details style={{ marginTop: 12 }}>
                    <summary className="sectionTitle" style={{ cursor: 'pointer' }}>规则引用明细（{ruleRefs.length}）</summary>
                    {ruleRefsLoading ? (
                      <div className="small muted" style={{ marginTop: 8 }}>加载中…</div>
                    ) : ruleRefs.length === 0 ? (
                      <div className="small muted" style={{ marginTop: 8 }}>暂无规则引用</div>
                    ) : (
                      <table className="table" style={{ marginTop: 8 }}>
                        <thead>
                          <tr>
                            <th>规则ID</th>
                            <th style={{ width: 120 }}>规则类型</th>
                            <th style={{ width: 140 }}>状态</th>
                          </tr>
                        </thead>
                        <tbody>
                          {ruleRefs.map((rule) => (
                            <tr key={rule.ruleId}>
                              <td>{rule.ruleName || rule.ruleId}</td>
                              <td>{rule.ruleType}</td>
                              <td>{rule.ruleStatus || 'ACTIVE'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </details>
                </>
              )}

              {drawerMode === 'create' && tab === 'groups' && (
                <details style={{ marginTop: 12 }} open>
                  <summary className="sectionTitle" style={{ cursor: 'pointer' }}>创建时批量添加（元素 / 标签 / 集合）</summary>
                  <div className="small muted" style={{ marginTop: 6 }}>保存后会把命中的元素自动加入新集合。</div>
                  <div className="row" style={{ marginTop: 8, gap: 8 }}>
                    <input value={elementSearch} onChange={(e) => setElementSearch(e.target.value)} placeholder="输入名称/ID检索元素、标签、集合" style={{ minWidth: 300 }} />
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <div className="small" style={{ marginBottom: 6 }}>元素（{selectedAdds.length}）</div>
                    <div style={{ maxHeight: 140, overflow: 'auto', border: '1px solid #dfe1e6', borderRadius: 8, padding: 8 }}>
                      {addCandidates.map((it) => {
                        const key = `${it.kind}:${it.id}`
                        return (
                          <label key={key} className="row" style={{ gap: 8, marginBottom: 6 }}>
                            <input type="checkbox" checked={selectedAdds.includes(key)} onChange={(e) => setSelectedAdds((prev) => e.target.checked ? [...prev, key] : prev.filter((x) => x !== key))} />
                            <span className="small">[{it.kind}] {it.name} (#{it.id})</span>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                  <div className="row" style={{ marginTop: 10, gap: 16, alignItems: 'flex-start' }}>
                    <div style={{ flex: 1 }}>
                      <div className="small" style={{ marginBottom: 6 }}>标签（{selectedTagSeeds.length}）</div>
                      <div style={{ maxHeight: 120, overflow: 'auto', border: '1px solid #dfe1e6', borderRadius: 8, padding: 8 }}>
                        {allTags.filter((it) => !elementSearch.trim() || it.name.toLowerCase().includes(elementSearch.trim().toLowerCase())).slice(0, 80).map((it) => (
                          <label key={it.id} className="row" style={{ gap: 8, marginBottom: 6 }}>
                            <input type="checkbox" checked={selectedTagSeeds.includes(String(it.id))} onChange={(e) => setSelectedTagSeeds((prev) => e.target.checked ? [...prev, String(it.id)] : prev.filter((x) => x !== String(it.id)))} />
                            <span className="small">{it.name}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                    <div style={{ flex: 1 }}>
                      <div className="small" style={{ marginBottom: 6 }}>集合（{selectedGroupSeeds.length}）</div>
                      <div style={{ maxHeight: 120, overflow: 'auto', border: '1px solid #dfe1e6', borderRadius: 8, padding: 8 }}>
                        {allGroups.filter((it) => !elementSearch.trim() || it.name.toLowerCase().includes(elementSearch.trim().toLowerCase())).slice(0, 80).map((it) => (
                          <label key={it.id} className="row" style={{ gap: 8, marginBottom: 6 }}>
                            <input type="checkbox" checked={selectedGroupSeeds.includes(String(it.id))} onChange={(e) => setSelectedGroupSeeds((prev) => e.target.checked ? [...prev, String(it.id)] : prev.filter((x) => x !== String(it.id)))} />
                            <span className="small">{it.name}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                </details>
              )}
            </div>

            <div className="drawer-footer">
              <button onClick={() => setDrawerOpen(false)}>取消</button>
              <button className="primary" onClick={drawerMode === 'create' ? saveCreate : saveDetail}>保存</button>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}

export default TaxonomyPage
