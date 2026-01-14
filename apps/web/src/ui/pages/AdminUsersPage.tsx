import React, { useEffect, useMemo, useState } from 'react'
import { apiGet, apiPatch, apiPost } from '../../api/client'
import { getStoredUser } from '../../utils/auth'

type Role = 'ADMIN' | 'REVIEWER' | 'VIEWER'
type User = { id: number; username: string; role: Role; isActive: boolean; createdAt: string; updatedAt: string }

function Modal(props: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="modalMask" onMouseDown={props.onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modalHeader">
          <div style={{ fontWeight: 900 }}>{props.title}</div>
          <button onClick={props.onClose}>关闭</button>
        </div>
        {props.children}
      </div>
    </div>
  )
}

export function AdminUsersPage() {
  const me = getStoredUser()
  const [users, setUsers] = useState<User[]>([])

  // create
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<Role>('REVIEWER')

  // edit
  const [editing, setEditing] = useState<User | null>(null)
  const [eUsername, setEUsername] = useState('')
  const [ePassword, setEPassword] = useState('')
  const [eRole, setERole] = useState<Role>('REVIEWER')
  const [eActive, setEActive] = useState(true)

  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const canAdmin = useMemo(() => me?.role === 'ADMIN', [me?.role])

  async function load() {
    const resp = await apiGet<{ users: User[] }>('/api/users')
    setUsers(resp.users || [])
  }

  useEffect(() => {
    load().catch((e) => setErr(String(e)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function createUser(e: React.FormEvent) {
    e.preventDefault()
    setMsg(null)
    setErr(null)
    try {
      await apiPost('/api/users', { username, password, role })
      setMsg('创建成功')
      setUsername('')
      setPassword('')
      setRole('REVIEWER')
      await load()
    } catch (e: any) {
      setErr(e?.message ? `创建失败：${e.message}` : '创建失败：可能用户名已存在或无权限')
    }
  }

  function openEdit(u: User) {
    setEditing(u)
    setEUsername(u.username)
    setERole(u.role)
    setEActive(u.isActive)
    setEPassword('')
    setMsg(null)
    setErr(null)
  }

  async function saveEdit() {
    if (!editing) return
    setMsg(null)
    setErr(null)
    try {
      await apiPatch(`/api/users/${editing.id}`, {
        username: eUsername,
        role: eRole,
        isActive: eActive,
        password: ePassword || undefined,
      })
      setMsg('保存成功')
      setEditing(null)
      await load()
    } catch (e: any) {
      setErr(e?.message ? `保存失败：${e.message}` : '保存失败')
    }
  }

  async function quickToggle(u: User) {
    setMsg(null)
    setErr(null)
    try {
      await apiPatch(`/api/users/${u.id}`, { isActive: !u.isActive })
      await load()
    } catch (e: any) {
      setErr(e?.message ? `操作失败：${e.message}` : '操作失败')
    }
  }

  if (!me || !canAdmin) {
    return (
      <div className="card" style={{ padding: 16 }}>
        <div style={{ fontSize: 18, fontWeight: 900 }}>用户管理</div>
        <div style={{ color: 'crimson', marginTop: 6 }}>无权限：仅管理员可访问</div>
      </div>
    )
  }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 900 }}>用户管理</div>
            <div className="small muted">创建用户 / 编辑 / 禁用或开启（影响登录）</div>
          </div>
        </div>

        <div className="divider" />

        <form onSubmit={createUser} style={{ display: 'grid', gap: 10, maxWidth: 520 }}>
          <div className="row">
            <label style={{ flex: 1 }}>
              <div className="small">用户名</div>
              <input value={username} onChange={(e) => setUsername(e.target.value)} style={{ width: '100%' }} />
            </label>
            <label style={{ flex: 1 }}>
              <div className="small">密码</div>
              <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" style={{ width: '100%' }} />
            </label>
          </div>
          <div className="row">
            <label>
              <div className="small">角色</div>
              <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
                <option value="ADMIN">ADMIN（管理员）</option>
                <option value="REVIEWER">REVIEWER（审读员）</option>
                <option value="VIEWER">VIEWER（只读）</option>
              </select>
            </label>
            <button className="primary" style={{ marginTop: 18 }}>创建用户</button>
          </div>

          {msg ? <div style={{ color: 'green' }}>{msg}</div> : null}
          {err ? <div style={{ color: 'crimson' }}>{err}</div> : null}
        </form>
      </div>

      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontWeight: 900 }}>用户列表</div>
            <div className="small muted">共 {users.length} 个用户</div>
          </div>
          <button onClick={load}>刷新</button>
        </div>

        <table style={{ marginTop: 10 }}>
          <thead>
            <tr>
              <th style={{ width: 60 }}>ID</th>
              <th>用户名</th>
              <th style={{ width: 120 }}>角色</th>
              <th style={{ width: 120 }}>状态</th>
              <th style={{ width: 200 }}>创建时间</th>
              <th style={{ width: 220 }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.id}</td>
                <td style={{ fontWeight: 700 }}>{u.username}</td>
                <td><span className="badge">{u.role}</span></td>
                <td><span className="badge">{u.isActive ? '开启' : '禁用'}</span></td>
                <td>{new Date(u.createdAt).toLocaleString()}</td>
                <td>
                  <div className="row" style={{ gap: 8 }}>
                    <button onClick={() => openEdit(u)}>编辑</button>
                    <button className={u.isActive ? '' : 'primary'} onClick={() => quickToggle(u)}>
                      {u.isActive ? '禁用' : '开启'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing ? (
        <Modal title={`编辑用户：${editing.username}`} onClose={() => setEditing(null)}>
          <div style={{ display: 'grid', gap: 10 }}>
            <div className="row">
              <label style={{ flex: 1 }}>
                <div className="small">用户名</div>
                <input value={eUsername} onChange={(e) => setEUsername(e.target.value)} />
              </label>
              <label style={{ flex: 1 }}>
                <div className="small">角色</div>
                <select value={eRole} onChange={(e) => setERole(e.target.value as Role)}>
                  <option value="ADMIN">ADMIN（管理员）</option>
                  <option value="REVIEWER">REVIEWER（审读员）</option>
                  <option value="VIEWER">VIEWER（只读）</option>
                </select>
              </label>
            </div>

            <label>
              <div className="small">状态</div>
              <select value={eActive ? '1' : '0'} onChange={(e) => setEActive(e.target.value === '1')}>
                <option value="1">开启</option>
                <option value="0">禁用</option>
              </select>
            </label>

            <label>
              <div className="small">重置密码（可选）</div>
              <input value={ePassword} onChange={(e) => setEPassword(e.target.value)} type="password" placeholder="留空则不修改密码" />
            </label>

            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button onClick={() => setEditing(null)}>取消</button>
              <button className="primary" onClick={saveEdit}>保存</button>
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
