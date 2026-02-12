import React, { useEffect, useState } from 'react'
import { apiGet, apiPatch, apiPost } from '../../../api/client'

type TaxItem = { id: string; name: string; category?: string | null; description?: string | null; status: string }

export function TaxonomyPage() {
  const [tab, setTab] = useState<'tags'|'groups'>('tags')
  const [items, setItems] = useState<TaxItem[]>([])
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function load() {
    setError('')
    const params = new URLSearchParams()
    if (q.trim()) params.set('query', q.trim())
    if (status) params.set('status', status)
    const url = tab === 'tags' ? `/api/admin/sensitive/taxonomy/tags?${params.toString()}` : `/api/admin/sensitive/taxonomy/groups?${params.toString()}`
    const resp = await apiGet<{ items: TaxItem[] }>(url)
    setItems(resp.items || [])
  }

  useEffect(() => { load() }, [tab])

  async function createItem() {
    try {
      setError(''); setMessage('')
      if (!name.trim()) return
      if (tab === 'tags') {
        await apiPost('/api/admin/sensitive/taxonomy/tags', { name: name.trim(), category: category.trim() || null })
      } else {
        await apiPost('/api/admin/sensitive/taxonomy/groups', { name: name.trim() })
      }
      setMessage('创建成功')
      setName(''); setCategory('')
      await load()
    } catch (e: any) { setError(e?.message || '创建失败') }
  }

  async function toggle(item: TaxItem) {
    const next = item.status === 'ENABLED' ? 'DISABLED' : 'ENABLED'
    if (tab === 'tags') await apiPatch(`/api/admin/sensitive/taxonomy/tags/${item.id}`, { status: next })
    else await apiPatch(`/api/admin/sensitive/taxonomy/groups/${item.id}`, { status: next })
    await load()
  }

  return <div>
    <div className="pageHeader"><div><div className="title">标签/集合治理</div><div className="small">集中创建与禁用，元素侧只绑定已有项。</div></div></div>
    <div className="card" style={{ marginBottom: 12 }}>
      <button className={tab==='tags' ? 'primary':''} onClick={() => setTab('tags')}>标签</button>
      <button className={tab==='groups' ? 'primary':''} onClick={() => setTab('groups')} style={{ marginLeft: 8 }}>集合</button>
    </div>
    <div className="card" style={{ marginBottom: 12 }}>
      <div className="row" style={{ gap: 8 }}>
        <input placeholder="搜索" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">全部</option><option value="ENABLED">ENABLED</option><option value="DISABLED">DISABLED</option></select>
        <button onClick={load}>筛选</button>
      </div>
    </div>
    <div className="card" style={{ marginBottom: 12 }}>
      <div className="row" style={{ gap: 8 }}>
        <input placeholder={tab==='tags' ? '标签名' : '集合名'} value={name} onChange={(e) => setName(e.target.value)} />
        {tab === 'tags' && <input placeholder='分类(可选)' value={category} onChange={(e) => setCategory(e.target.value)} />}
        <button className="primary" onClick={createItem}>新建</button>
      </div>
      {message && <div className="small" style={{ color: '#166534' }}>{message}</div>}
      {error && <div className="small" style={{ color: '#991b1b' }}>{error}</div>}
    </div>
    <div className="card">
      <table>
        <thead><tr><th>名称</th>{tab==='tags' && <th>分类</th>}<th>状态</th><th>操作</th></tr></thead>
        <tbody>
          {items.map((it) => <tr key={it.id}><td>{it.name}</td>{tab==='tags' && <td>{it.category || '—'}</td>}<td>{it.status}</td><td><button onClick={() => toggle(it)}>{it.status === 'ENABLED' ? '禁用' : '启用'}</button></td></tr>)}
        </tbody>
      </table>
    </div>
  </div>
}

export default TaxonomyPage
