import React, { useEffect, useMemo, useState } from 'react'
import { apiGet, apiPatch, apiPost } from '../../api/client'

type MemberUser = {
  id: number
  username: string
  role: string
  isActive: boolean
  tenantId: number
  createdAt: string
  updatedAt: string
}

const ROLE_OPTIONS = [
  { value: 'TENANT_ADMIN', label: '租户管理员' },
  { value: 'TENANT_USER', label: '租户成员' },
  { value: 'REVIEWER', label: '审读员' },
]

export function MembersPage() {
  const [users, setUsers] = useState<MemberUser[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  const [newUsername, setNewUsername] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newRole, setNewRole] = useState('TENANT_USER')

  const [drafts, setDrafts] = useState<Record<number, { role: string; isActive: boolean; password: string }>>({})

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setErr('')
      try {
        const resp = await apiGet<{ users: MemberUser[] }>('/api/users')
        if (cancelled) return
        setUsers(resp.users || [])
        setDrafts(
          (resp.users || []).reduce((acc, user) => {
            acc[user.id] = { role: user.role, isActive: user.isActive, password: '' }
            return acc
          }, {} as Record<number, { role: string; isActive: boolean; password: string }>)
        )
      } catch (e: any) {
        if (!cancelled) setErr(e?.message || '加载成员失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  const activeCount = useMemo(() => users.filter((u) => u.isActive).length, [users])

  function updateDraft(id: number, patch: Partial<{ role: string; isActive: boolean; password: string }>) {
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }))
  }

  async function createUser(e: React.FormEvent) {
    e.preventDefault()
    setErr('')
    setMsg('')
    if (!newUsername || !newPassword) {
      setErr('请输入用户名与初始密码')
      return
    }
    try {
      await apiPost('/api/users', { username: newUsername, password: newPassword, role: newRole })
      setNewUsername('')
      setNewPassword('')
      setNewRole('TENANT_USER')
      setMsg('成员已创建')
      const resp = await apiGet<{ users: MemberUser[] }>('/api/users')
      setUsers(resp.users || [])
    } catch (e: any) {
      setErr(e?.message || '创建成员失败')
    }
  }

  async function saveUser(user: MemberUser) {
    setErr('')
    setMsg('')
    const draft = drafts[user.id]
    if (!draft) return
    try {
      await apiPatch(`/api/users/${user.id}`, {
        role: draft.role,
        isActive: draft.isActive,
        password: draft.password || undefined,
      })
      setMsg('成员信息已更新')
      const resp = await apiGet<{ users: MemberUser[] }>('/api/users')
      setUsers(resp.users || [])
      setDrafts((prev) => ({
        ...prev,
        [user.id]: { ...prev[user.id], password: '' },
      }))
    } catch (e: any) {
      setErr(e?.message || '更新成员失败')
    }
  }

  if (loading) {
    return <div style={{ padding: 16 }}>加载中...</div>
  }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="pageHeader">
        <div>
          <div className="title">成员管理</div>
          <div className="small">管理本租户成员账号、角色与启用状态。</div>
        </div>
      </div>

      {err && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{err}</div>}
      {msg && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{msg}</div>}

      <div className="card">
        <div className="sectionTitle">租户成员概览</div>
        <div className="row" style={{ marginTop: 8, gap: 12, flexWrap: 'wrap' }}>
          <span className="badge">总人数：{users.length}</span>
          <span className="badge">活跃人数：{activeCount}</span>
          <span className="badge">
            管理员人数：{users.filter((u) => u.role === 'TENANT_ADMIN').length}
          </span>
        </div>
      </div>

      <div className="card">
        <div className="sectionTitle">新增成员</div>
        <form onSubmit={createUser} className="configGrid" style={{ marginTop: 12 }}>
          <div>
            <div className="small">用户名</div>
            <input value={newUsername} onChange={(e) => setNewUsername(e.target.value)} placeholder="输入用户名" />
          </div>
          <div>
            <div className="small">初始密码</div>
            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="输入密码" />
          </div>
          <div>
            <div className="small">角色</div>
            <select value={newRole} onChange={(e) => setNewRole(e.target.value)}>
              {ROLE_OPTIONS.map((role) => (
                <option key={role.value} value={role.value}>{role.label}</option>
              ))}
            </select>
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
            <button className="primary" type="submit">创建成员</button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="sectionTitle">成员列表</div>
        <table style={{ marginTop: 10 }}>
          <thead>
            <tr>
              <th style={{ width: 80 }}>ID</th>
              <th>用户名</th>
              <th style={{ width: 160 }}>角色</th>
              <th style={{ width: 120 }}>启用</th>
              <th style={{ width: 200 }}>重置密码</th>
              <th style={{ width: 140 }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => {
              const draft = drafts[user.id] || { role: user.role, isActive: user.isActive, password: '' }
              return (
                <tr key={user.id}>
                  <td>{user.id}</td>
                  <td style={{ fontWeight: 700 }}>{user.username}</td>
                  <td>
                    <select
                      value={draft.role}
                      onChange={(e) => updateDraft(user.id, { role: e.target.value })}
                    >
                      {ROLE_OPTIONS.map((role) => (
                        <option key={role.value} value={role.value}>{role.label}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={draft.isActive}
                      onChange={(e) => updateDraft(user.id, { isActive: e.target.checked })}
                    />
                  </td>
                  <td>
                    <input
                      type="password"
                      value={draft.password}
                      onChange={(e) => updateDraft(user.id, { password: e.target.value })}
                      placeholder="留空则不重置"
                    />
                  </td>
                  <td>
                    <button className="primary" onClick={() => saveUser(user)}>保存</button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
