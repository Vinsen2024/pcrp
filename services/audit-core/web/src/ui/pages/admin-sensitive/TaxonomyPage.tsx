import React, { useEffect, useMemo, useState } from 'react'
import { apiGet, apiPatch, apiPost } from '../../../api/client'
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
        const mapped = Object.fromEntries(pairs)
        setUsageMap(mapped)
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
    setError('')
  }

  async function loadElementRefs(item: TaxItem) {
    setElementsLoading(true)
    try {
      const [termsResp, entitiesResp, themesResp, coResp] = await Promise.all([
        apiGet<{ items: SensitiveLibraryTermItem[] }>(`/api/admin/sensitive/terms?page=1&pageSize=500`),
        apiGet<{ items: SensitiveEntityItem[] }>(`/api/admin/sensitive/entities?page=1&pageSize=500`),
        apiGet<{ items: SensitiveThemeItem[] }>(`/api/admin/sensitive/themes?page=1&pageSize=500`),
        apiGet<{ items: SensitiveLibraryCooccurrenceItem[] }>(`/api/admin/sensitive/cooccurrences?page=1&pageSize=500`),
      ])
      const matches = (ids?: string[]) => Array.isArray(ids) && ids.map(String).includes(String(item.id))
      const refs: ElementReference[] = [
        ...(termsResp.items || []).filter((it) => (tab === 'tags' ? matches(it.tagIds) : matches(it.groupIds))).map((it) => ({ kind: 'TERM' as const, id: it.id, name: it.term, dimension: it.dimension, level: it.level })),
        ...(entitiesResp.items || []).filter((it) => (tab === 'tags' ? matches(it.tagIds) : matches(it.groupIds))).map((it) => ({ kind: 'ENTITY' as const, id: it.id, name: it.name, dimension: it.dimension, level: it.level })),
        ...(themesResp.items || []).filter((it) => (tab === 'tags' ? matches(it.tagIds) : matches(it.groupIds))).map((it) => ({ kind: 'THEME' as const, id: it.id, name: it.name, dimension: it.dimension, level: it.level })),
        ...(coResp.items || []).filter((it) => (tab === 'tags' ? matches(it.tagIds) : matches(it.groupIds))).map((it) => ({ kind: 'COOCCURRENCE' as const, id: it.id, name: `${it.anchor} + ${(it.companions || []).join(' / ')}`, level: it.level })),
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
      const filtered = (resp.items || []).filter((rule) => extractSelectorIds(rule, tab).includes(String(item.id)))
      setRuleRefs(filtered)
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
      if (tab === 'tags') {
        await apiPost('/api/admin/sensitive/taxonomy/tags', {
          name: name.trim(),
          category: category.trim() || null,
          description: description.trim() || null,
        })
      } else {
        await apiPost('/api/admin/sensitive/taxonomy/groups', {
          name: name.trim(),
          description: description.trim() || null,
        })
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

  const rows = useMemo(() => items || [], [items])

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
                return (
                  <tr key={it.id}>
                    <td>
                      <button className="ghostButton" onClick={() => openDetail(it)}>{it.name}</button>
                    </td>
                    <td>{it.status === 'ENABLED' ? '启用' : '停用'}</td>
                    <td>
                      <button className="ghostButton" onClick={() => openDetail(it)}>
                        {usageLoading && !rowUsage ? '加载中…' : rowUsage?.boundElementsCount ?? 0}
                      </button>
                    </td>
                    <td>
                      <button className="ghostButton" onClick={() => openDetail(it)}>
                        {usageLoading && !rowUsage ? '加载中…' : rowUsage?.referencedRulesCount ?? 0}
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
                          </tr>
                        </thead>
                        <tbody>
                          {elementRefs.map((ref) => (
                            <tr key={`${ref.kind}-${ref.id}`}>
                              <td>{ref.kind}</td>
                              <td>{ref.name}</td>
                              <td>{ref.dimension || '—'}</td>
                              <td>{ref.level || '—'}</td>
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
