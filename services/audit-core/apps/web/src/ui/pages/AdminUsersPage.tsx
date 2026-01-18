import React, { useEffect, useMemo, useState } from 'react'
import { apiGet, apiPatch, apiPost } from '../../api/client'

type TenantInfo = { id: number; code: string; name: string }

type UserItem = {
  id: number
  username: string
  role: string
  isActive: boolean
  tenantId: number
  createdAt: string
  updatedAt: string
}

export function AdminUsersPage() {
  const [tenants, setTenants] = useState<TenantInfo[]>([])
  const [tenantId, setTenantId] = useState<number | null>(null)
  const [users, setUsers] = useState<UserItem[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  const [tab, setTab] = useState<'rescue'>('rescue')
  const [adminUsername, setAdminUsername] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [search, setSearch] = useState('')
  const [passwordDrafts, setPasswordDrafts] = useState<Record<number, string>>({})

  useEffect(() => {
    let cancelled = false
    async function loadTenants() {
      setLoading(true)
      setErr('')
      try {
        const resp = await apiGet<{ items: TenantInfo[] }>('/api/ops/tenants')
        if (cancelled) return
        setTenants(resp.items || [])
        setTenantId(resp.items?.[0]?.id ?? null)
      } catch (e: any) {
        if (!cancelled) setErr(e?.message || '加载租户失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    loadTenants()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadUsers() {
      if (!tenantId) return
      setLoading(true)
      setErr('')
      try {
        const resp = await apiGet<{ users: UserItem[] }>(`/api/users?tenantId=${tenantId}`)
        if (!cancelled) {
          setUsers(resp.users || [])
        }
      } catch (e: any) {
        if (!cancelled) setErr(e?.message || '加载用户失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    loadUsers()
    return () => {
      cancelled = true
    }
  }, [tenantId])

  const filteredUsers = useMemo(() => {
    if (!search) return users
    return users.filter((u) => u.username.includes(search))
  }, [users, search])

  const stats = useMemo(() => ({
    total: users.length,
    active: users.filter((u) => u.isActive).length,
    admins: users.filter((u) => u.role === 'TENANT_ADMIN').length,
  }), [users])

  async function createTenantAdmin(e: React.FormEvent) {
    e.preventDefault()
    if (!tenantId) return
    setErr('')
    setMsg('')
    if (!adminUsername || !adminPassword) {
      setErr('请输入租户管理员用户名与初始密码')
      return
    }
    try {
      await apiPost('/api/users', {
        username: adminUsername,
        password: adminPassword,
        role: 'TENANT_ADMIN',
        tenantId,
      })
      setAdminUsername('')
      setAdminPassword('')
      setMsg('租户管理员已创建')
      const resp = await apiGet<{ users: UserItem[] }>(`/api/users?tenantId=${tenantId}`)
      setUsers(resp.users || [])
    } catch (e: any) {
      setErr(e?.message || '创建失败')
    }
  }

  async function unlockUser(userId: number) {
    setErr('')
    setMsg('')
    try {
      await apiPatch(`/api/users/${userId}`, { isActive: true })
      setMsg('账号已解锁')
      if (!tenantId) return
      const resp = await apiGet<{ users: UserItem[] }>(`/api/users?tenantId=${tenantId}`)
      setUsers(resp.users || [])
    } catch (e: any) {
      setErr(e?.message || '解锁失败')
    }
  }

  async function resetPassword(userId: number) {
    setErr('')
    setMsg('')
    const password = passwordDrafts[userId]
    if (!password) {
      setErr('请输入新密码')
      return
    }
    try {
      await apiPatch(`/api/users/${userId}`, { password })
      setPasswordDrafts((prev) => ({ ...prev, [userId]: '' }))
      setMsg('密码已重置')
    } catch (e: any) {
      setErr(e?.message || '重置失败')
    }
  }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="pageHeader">
        <div>
          <div className="title">用户中心</div>
          <div className="small">租户救援仅用于创建首个管理员与账号修复。</div>
        </div>
      </div>

      <div className="row" style={{ gap: 8 }}>
        <button className={tab === 'rescue' ? 'primary' : ''} onClick={() => setTab('rescue')}>
          租户救援
        </button>
      </div>

      {err && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{err}</div>}
      {msg && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{msg}</div>}

      <div className="card">
        <div className="sectionTitle">选择租户</div>
        {loading ? (
          <div className="small" style={{ marginTop: 8 }}>加载中…</div>
        ) : (
          <div className="row" style={{ marginTop: 10 }}>
            <select value={tenantId ?? ''} onChange={(e) => setTenantId(Number(e.target.value))} style={{ minWidth: 240 }}>
              {tenants.map((tenant) => (
                <option key={tenant.id} value={tenant.id}>{tenant.name}（{tenant.code}）</option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="card">
        <div className="sectionTitle">租户账号规模统计</div>
        <div className="row" style={{ marginTop: 8, gap: 12, flexWrap: 'wrap' }}>
          <span className="badge">总数：{stats.total}</span>
          <span className="badge">活跃：{stats.active}</span>
          <span className="badge">管理员：{stats.admins}</span>
        </div>
      </div>

      <div className="card">
        <div className="sectionTitle">创建首个租户管理员</div>
        <form onSubmit={createTenantAdmin} className="configGrid" style={{ marginTop: 12 }}>
          <div>
            <div className="small">管理员用户名</div>
            <input value={adminUsername} onChange={(e) => setAdminUsername(e.target.value)} placeholder="输入用户名" />
          </div>
          <div>
            <div className="small">初始密码</div>
            <input type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} placeholder="输入密码" />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
            <button className="primary" type="submit">创建管理员</button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="sectionTitle">账号搜索与救援</div>
        <div className="row" style={{ marginTop: 10 }}>
          <input
            placeholder="搜索用户名"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ minWidth: 240 }}
          />
        </div>
        <table style={{ marginTop: 10 }}>
          <thead>
            <tr>
              <th style={{ width: 80 }}>ID</th>
              <th>用户名</th>
              <th style={{ width: 160 }}>角色</th>
              <th style={{ width: 120 }}>状态</th>
              <th style={{ width: 200 }}>重置密码</th>
              <th style={{ width: 180 }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {filteredUsers.map((user) => (
              <tr key={user.id}>
                <td>{user.id}</td>
                <td style={{ fontWeight: 700 }}>{user.username}</td>
                <td>{user.role}</td>
                <td><span className="badge">{user.isActive ? '启用' : '停用'}</span></td>
                <td>
                  <input
                    type="password"
                    value={passwordDrafts[user.id] || ''}
                    onChange={(e) => setPasswordDrafts((prev) => ({ ...prev, [user.id]: e.target.value }))}
                    placeholder="输入新密码"
                  />
                </td>
                <td>
                  <div className="row" style={{ gap: 8 }}>
                    <button onClick={() => unlockUser(user.id)} disabled={user.isActive}>解锁</button>
                    <button className="primary" onClick={() => resetPassword(user.id)}>重置密码</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
