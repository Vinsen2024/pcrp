import React, { useEffect, useMemo, useState } from 'react'
import { apiGet, apiPatch, apiPost } from '../../../api/client'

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
  const [usage, setUsage] = useState<{ boundElementsCount: number; referencedRulesCount: number } | null>(null)

  async function load() {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams()
      params.set('pageSize', '200')
      if (globalQuery.trim()) params.set('query', globalQuery.trim())
      if (status) params.set('status', status)
      const resp = await apiGet<{ items: TaxItem[] }>(`/api/admin/sensitive/taxonomy/${endpoint(tab)}?${params.toString()}`)
      setItems(resp.items || [])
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
    setError('')
  }

  async function openDetail(item: TaxItem) {
    setDrawerMode('view')
    setDrawerOpen(true)
    setSelected(item)
    setName(item.name || '')
    setCategory(item.category || '')
    setDescription(item.description || '')
    setError('')
    setUsageLoading(true)
    try {
      const resp = await apiGet<UsageResponse>(`/api/admin/sensitive/taxonomy/${endpoint(tab)}/${item.id}/usage`)
      setUsage({ boundElementsCount: resp.boundElementsCount || 0, referencedRulesCount: resp.referencedRulesCount || 0 })
    } catch {
      setUsage({ boundElementsCount: 0, referencedRulesCount: 0 })
    } finally {
      setUsageLoading(false)
    }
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
            placeholder={tab === 'tags' ? '搜索标签名（当前 tab）' : '搜索集合名（当前 tab）'}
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
          标签通常用于主题/维度归类；集合用于形成可复用元素池。列表仅搜索当前 tab，不做跨 tab 混查。
        </div>
      </details>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <div className="row" style={{ gap: 8 }}>
            <button className={tab === 'tags' ? 'primary' : ''} onClick={() => setTab('tags')}>Tags</button>
            <button className={tab === 'groups' ? 'primary' : ''} onClick={() => setTab('groups')}>Groups</button>
          </div>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">全部状态</option>
            <option value="ENABLED">ENABLED</option>
            <option value="DISABLED">DISABLED</option>
          </select>
        </div>

        {loading ? (
          <div className="small muted">加载中…</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Status</th>
                <th>UpdatedAt</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((it) => (
                <tr key={it.id}>
                  <td>
                    <button className="ghostButton" onClick={() => openDetail(it)}>{it.name}</button>
                  </td>
                  <td>{it.status}</td>
                  <td>{formatTime(it.updatedAt || it.createdAt)}</td>
                  <td>
                    <button onClick={() => toggleStatus(it)}>{it.status === 'ENABLED' ? 'Disable' : 'Enable'}</button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={4} className="small muted">暂无数据</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {drawerOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', zIndex: 999 }} onClick={() => setDrawerOpen(false)}>
          <aside
            className="card"
            style={{
              position: 'absolute',
              right: 0,
              top: 0,
              width: 'min(480px, 96vw)',
              height: '100vh',
              margin: 0,
              borderRadius: 0,
              overflowY: 'auto',
              paddingTop: 0,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ position: 'sticky', top: 0, background: '#fff', zIndex: 2, padding: '14px 14px 10px', borderBottom: '1px solid #e5e7eb' }}>
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div className="sectionTitle">{drawerMode === 'create' ? (tab === 'tags' ? '新建标签' : '新建集合') : name || '详情'}</div>
                  {drawerMode === 'view' && selected && <div className="small">Status：{selected.status}</div>}
                </div>
                <div className="row" style={{ gap: 8 }}>
                  {drawerMode === 'view' && selected && (
                    <button onClick={() => toggleStatus(selected)}>{selected.status === 'ENABLED' ? 'Disable' : 'Enable'}</button>
                  )}
                  <button onClick={() => setDrawerOpen(false)}>Cancel</button>
                  <button className="primary" onClick={drawerMode === 'create' ? saveCreate : saveDetail}>Save</button>
                </div>
              </div>
            </div>

            <div style={{ padding: 14 }}>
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
                  <div className="sectionTitle" style={{ marginTop: 14 }}>使用情况（lazy）</div>
                  <div className="small">绑定元素数：{usageLoading ? '加载中…' : usage?.boundElementsCount ?? 0}</div>
                  <div className="small">引用规则数：{usageLoading ? '加载中…' : usage?.referencedRulesCount ?? 0}</div>
                  <div className="small">更新时间：{formatTime(selected.updatedAt || selected.createdAt)}</div>
                  <div className="row" style={{ marginTop: 10, gap: 8 }}>
                    <a href={tab === 'tags' ? '/app/admin/sensitive/terms?tab=terms' : '/app/admin/sensitive/lists/groups'}>查看关联元素</a>
                    <a href="/app/admin/sensitive/rules">查看关联规则</a>
                  </div>
                </>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}

export default TaxonomyPage
