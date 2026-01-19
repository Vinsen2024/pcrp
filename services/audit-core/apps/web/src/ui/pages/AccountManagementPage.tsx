import React, { useEffect, useMemo, useState } from 'react'
import { apiGet, apiPatch, apiPost } from '../../api/client'
import { getStoredUser } from '../../utils/auth'

type MemberUser = {
  id: number
  username: string
  displayName?: string | null
  role: string
  isActive: boolean
  tenantId: number
  createdAt: string
  updatedAt: string
}

type AuthUser = {
  id: number
  username: string
  displayName?: string | null
  role: string
  tenantId?: number
  tenantCode?: string | null
}

const MEMBER_ROLE_OPTIONS = [
  { value: 'REVIEWER', label: '审读员' },
  { value: 'REVIEW_LEAD', label: '复核' },
  { value: 'REVIEW_FINAL', label: '终审' },
]

export function AccountManagementPage() {
  const storedUser = getStoredUser()
  const [me, setMe] = useState<AuthUser | null>(storedUser as AuthUser | null)
  const [tenantName, setTenantName] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadingMembers, setLoadingMembers] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [tab, setTab] = useState<'list' | 'account'>('account')

  const [members, setMembers] = useState<MemberUser[]>([])
  const [memberSearch, setMemberSearch] = useState('')
  const [memberPage, setMemberPage] = useState(1)
  const [memberPageSize, setMemberPageSize] = useState(10)
  const [memberActionId, setMemberActionId] = useState<number | null>(null)
  const [selectedMember, setSelectedMember] = useState<MemberUser | null>(null)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)

  const [newName, setNewName] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [newRole, setNewRole] = useState('REVIEWER')
  const [newPassword, setNewPassword] = useState('')

  const [editName, setEditName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editRole, setEditRole] = useState('REVIEWER')
  const [editPassword, setEditPassword] = useState('')
  const [editActive, setEditActive] = useState(true)

  const [oldPassword, setOldPassword] = useState('')
  const [nextPassword, setNextPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const isTenantAdmin = me?.role === 'TENANT_ADMIN'

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setErr('')
      try {
        const resp = await apiGet<{ user: AuthUser }>('/api/auth/me')
        if (!cancelled) setMe(resp.user)
        const tenantResp = await apiGet<{ tenant: { name: string } }>('/api/entitlements')
        if (!cancelled) setTenantName(tenantResp.tenant?.name || '')
      } catch (e: any) {
        if (!cancelled) setErr(e?.message || '加载账号信息失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadMembers() {
      if (!isTenantAdmin) return
      setLoadingMembers(true)
      setErr('')
      try {
        const resp = await apiGet<{ users: MemberUser[] }>('/api/users')
        if (!cancelled) setMembers(resp.users || [])
      } catch (e: any) {
        if (!cancelled) setErr(e?.message || '加载成员失败')
      } finally {
        if (!cancelled) setLoadingMembers(false)
      }
    }
    loadMembers()
    return () => {
      cancelled = true
    }
  }, [isTenantAdmin])

  useEffect(() => {
    if (selectedMember) {
      setEditName(selectedMember.displayName || '')
      setEditEmail(selectedMember.username || '')
      setEditRole(selectedMember.role || 'REVIEWER')
      setEditPassword('')
      setEditActive(selectedMember.isActive)
    }
  }, [selectedMember])

  const memberRows = useMemo(() => members.filter((item) => item.role !== 'TENANT_ADMIN'), [members])

  const filteredMembers = useMemo(() => {
    if (!memberSearch) return memberRows
    return memberRows.filter((item) =>
      `${item.username}${item.displayName || ''}`.toLowerCase().includes(memberSearch.toLowerCase())
    )
  }, [memberRows, memberSearch])

  const totalPages = Math.max(1, Math.ceil(filteredMembers.length / memberPageSize))
  const currentPage = Math.min(memberPage, totalPages)
  const pagedMembers = useMemo(() => {
    const start = (currentPage - 1) * memberPageSize
    return filteredMembers.slice(start, start + memberPageSize)
  }, [filteredMembers, currentPage, memberPageSize])

  useEffect(() => {
    if (memberPage > totalPages) {
      setMemberPage(totalPages)
    }
  }, [memberPage, totalPages])

  async function refreshMembers() {
    const resp = await apiGet<{ users: MemberUser[] }>('/api/users')
    setMembers(resp.users || [])
  }

  function updateMember(next: MemberUser) {
    setMembers((prev) => prev.map((item) => (item.id === next.id ? next : item)))
  }

  async function createMember(e: React.FormEvent) {
    e.preventDefault()
    setErr('')
    setMsg('')
    if (!newName || !newEmail || !newPassword) {
      setErr('请完整填写成员信息')
      return
    }
    try {
      await apiPost('/api/users', {
        username: newEmail,
        password: newPassword,
        role: newRole,
        displayName: newName,
      })
      setNewName('')
      setNewEmail('')
      setNewPassword('')
      setNewRole('REVIEWER')
      setMsg('成员已创建')
      await refreshMembers()
      setShowCreateModal(false)
      setTab('list')
    } catch (e: any) {
      setErr(e?.message || '创建成员失败')
    }
  }

  async function saveMemberDetail() {
    if (!selectedMember) return
    setErr('')
    setMsg('')
    setMemberActionId(selectedMember.id)
    try {
      const resp = await apiPatch<{ user: MemberUser }>(`/api/users/${selectedMember.id}`, {
        username: editEmail,
        displayName: editName,
        role: editRole,
        isActive: editActive,
        password: editPassword || undefined,
      })
      if (resp.user) {
        updateMember(resp.user)
        setSelectedMember(resp.user)
      } else {
        await refreshMembers()
      }
      setMsg('成员信息已更新')
      setEditPassword('')
      setShowEditModal(false)
    } catch (e: any) {
      setErr(e?.message || '更新失败')
    } finally {
      setMemberActionId(null)
    }
  }

  async function toggleMemberActive(member: MemberUser) {
    setErr('')
    setMsg('')
    setMemberActionId(member.id)
    try {
      const resp = await apiPatch<{ user: MemberUser }>(`/api/users/${member.id}`, { isActive: !member.isActive })
      if (resp.user) {
        updateMember(resp.user)
      } else {
        await refreshMembers()
      }
      setMsg(member.isActive ? '成员已停用' : '成员已启用')
    } catch (e: any) {
      setErr(e?.message || '更新成员状态失败')
    } finally {
      setMemberActionId(null)
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault()
    setErr('')
    setMsg('')
    if (!oldPassword || !nextPassword || nextPassword !== confirmPassword) {
      setErr('请完整填写密码并确保两次输入一致')
      return
    }
    try {
      await apiPatch('/api/auth/password', { oldPassword, newPassword: nextPassword })
      setOldPassword('')
      setNextPassword('')
      setConfirmPassword('')
      setMsg('密码已更新')
    } catch (e: any) {
      setErr(e?.message || '修改密码失败')
    }
  }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="pageHeader">
        <div>
          <div className="title">账号管理</div>
          <div className="small">租户管理员可管理成员与管理员账号；成员仅维护个人账号。</div>
        </div>
      </div>

      {err && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{err}</div>}
      {msg && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{msg}</div>}

      {isTenantAdmin && (
        <div className="row" style={{ gap: 8 }}>
          <button className={tab === 'list' ? 'primary' : ''} onClick={() => setTab('list')}>成员列表</button>
          <button className={tab === 'account' ? 'primary' : ''} onClick={() => setTab('account')}>账号信息</button>
        </div>
      )}

      {!isTenantAdmin && (
        <>
          <div className="card">
            <div className="sectionTitle">账号信息</div>
            {loading ? (
              <div className="small" style={{ marginTop: 8 }}>加载中…</div>
            ) : (
              <div className="configGrid" style={{ marginTop: 12 }}>
                <div>
                  <div className="small">所属租户</div>
                  <input value={tenantName || me?.tenantCode || ''} disabled />
                </div>
                <div>
                  <div className="small">姓名</div>
                  <input value={me?.displayName || ''} disabled />
                </div>
                <div>
                  <div className="small">角色</div>
                  <input value={me?.role || ''} disabled />
                </div>
                <div>
                  <div className="small">登录账号</div>
                  <input value={me?.username || ''} disabled />
                </div>
              </div>
            )}
          </div>

          <div className="card">
            <div className="sectionTitle">修改密码</div>
            <form onSubmit={changePassword} className="configGrid" style={{ marginTop: 10 }}>
              <div>
                <div className="small">原密码</div>
                <input type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} />
              </div>
              <div>
                <div className="small">新密码</div>
                <input type="password" value={nextPassword} onChange={(e) => setNextPassword(e.target.value)} />
              </div>
              <div>
                <div className="small">确认新密码</div>
                <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              </div>
              <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
                <button className="primary" type="submit">更新密码</button>
              </div>
            </form>
          </div>
        </>
      )}

      {isTenantAdmin && tab === 'list' && (
        <div className="card">
          <div className="sectionTitle">成员列表</div>
          <div className="row" style={{ marginTop: 10, justifyContent: 'space-between' }}>
            <input
              placeholder="搜索成员姓名/账号"
              value={memberSearch}
              onChange={(e) => {
                setMemberSearch(e.target.value)
                setMemberPage(1)
              }}
            />
            <button className="primary" onClick={() => setShowCreateModal(true)}>新增成员</button>
          </div>
          {loadingMembers ? (
            <div className="small" style={{ marginTop: 10 }}>加载中…</div>
          ) : (
            <table style={{ marginTop: 10 }}>
            <thead>
              <tr>
                <th style={{ width: 80 }}>ID</th>
                <th>姓名</th>
                <th>登录账号</th>
                <th style={{ width: 140 }}>角色</th>
                <th style={{ width: 160 }}>创建时间</th>
                <th style={{ width: 120 }}>状态</th>
                <th style={{ width: 180 }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {pagedMembers.map((member) => (
                <tr key={member.id}>
                  <td>{member.id}</td>
                  <td style={{ fontWeight: 700 }}>{member.displayName || '-'}</td>
                  <td>{member.username}</td>
                  <td>{member.role}</td>
                  <td>{new Date(member.createdAt).toLocaleString()}</td>
                  <td><span className="badge">{member.isActive ? '启用' : '停用'}</span></td>
                  <td>
                    <div className="row" style={{ gap: 8 }}>
                      <button
                        type="button"
                        disabled={memberActionId === member.id}
                        onClick={() => toggleMemberActive(member)}
                      >
                        {member.isActive ? '停用' : '启用'}
                      </button>
                      <button
                        className="primary"
                        type="button"
                        disabled={memberActionId === member.id}
                        onClick={() => {
                          setSelectedMember(member)
                          setShowEditModal(true)
                        }}
                      >
                        修改
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!filteredMembers.length && (
                <tr>
                  <td colSpan={7} style={{ padding: 16 }}>
                    <div className="small">暂无成员，请先创建成员。</div>
                  </td>
                </tr>
              )}
            </tbody>
            </table>
          )}
          {!loadingMembers && filteredMembers.length > 0 && (
            <div className="row" style={{ marginTop: 12, justifyContent: 'space-between' }}>
              <div className="small">共 {filteredMembers.length} 条</div>
              <div className="row" style={{ gap: 8 }}>
                <button type="button" disabled={currentPage <= 1} onClick={() => setMemberPage((p) => Math.max(1, p - 1))}>
                  上一页
                </button>
                <span className="small">第 {currentPage} / {totalPages} 页</span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setMemberPage((p) => Math.min(totalPages, p + 1))}
                >
                  下一页
                </button>
                <select
                  value={memberPageSize}
                  onChange={(e) => {
                    setMemberPageSize(Number(e.target.value))
                    setMemberPage(1)
                  }}
                >
                  {[5, 10, 20].map((size) => (
                    <option key={size} value={size}>{size}/页</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      )}

      {isTenantAdmin && tab === 'account' && (
        <>
          <div className="card">
            <div className="sectionTitle">账号信息</div>
            {loading ? (
              <div className="small" style={{ marginTop: 8 }}>加载中…</div>
            ) : (
              <div className="configGrid" style={{ marginTop: 12 }}>
                <div>
                  <div className="small">所属租户</div>
                  <input value={tenantName || me?.tenantCode || ''} disabled />
                </div>
                <div>
                  <div className="small">姓名</div>
                  <input value={me?.displayName || ''} disabled />
                </div>
                <div>
                  <div className="small">角色</div>
                  <input value={me?.role || ''} disabled />
                </div>
                <div>
                  <div className="small">登录账号（邮箱）</div>
                  <input value={me?.username || ''} disabled />
                </div>
              </div>
            )}
          </div>

          <div className="card">
            <div className="sectionTitle">修改密码</div>
            <form onSubmit={changePassword} className="configGrid" style={{ marginTop: 10 }}>
              <div>
                <div className="small">原密码</div>
                <input type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} />
              </div>
              <div>
                <div className="small">新密码</div>
                <input type="password" value={nextPassword} onChange={(e) => setNextPassword(e.target.value)} />
              </div>
              <div>
                <div className="small">确认新密码</div>
                <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              </div>
              <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
                <button className="primary" type="submit">更新密码</button>
              </div>
            </form>
          </div>
        </>
      )}
      {showCreateModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 20 }}>
          <div className="card" style={{ maxWidth: 640, margin: '80px auto', padding: 16 }}>
            <div className="sectionTitle">新增成员</div>
            <form onSubmit={createMember} className="configGrid" style={{ marginTop: 12 }}>
              <div>
                <div className="small">姓名</div>
                <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="输入姓名" />
              </div>
              <div>
                <div className="small">成员角色</div>
                <select value={newRole} onChange={(e) => setNewRole(e.target.value)}>
                  {MEMBER_ROLE_OPTIONS.map((role) => (
                    <option key={role.value} value={role.value}>{role.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <div className="small">登录账号（邮箱）</div>
                <input value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="name@example.com" />
              </div>
              <div>
                <div className="small">初始密码</div>
                <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="输入密码" />
              </div>
              <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" onClick={() => setShowCreateModal(false)}>取消</button>
                <button className="primary" type="submit">提交</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showEditModal && selectedMember && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 20 }}>
          <div className="card" style={{ maxWidth: 640, margin: '80px auto', padding: 16 }}>
            <div className="sectionTitle">成员详情</div>
            <form
              className="configGrid"
              style={{ marginTop: 12 }}
              onSubmit={(e) => {
                e.preventDefault()
                saveMemberDetail()
              }}
            >
              <div>
                <div className="small">姓名</div>
                <input value={editName} onChange={(e) => setEditName(e.target.value)} />
              </div>
              <div>
                <div className="small">角色</div>
                <select value={editRole} onChange={(e) => setEditRole(e.target.value)}>
                  {MEMBER_ROLE_OPTIONS.map((role) => (
                    <option key={role.value} value={role.value}>{role.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <div className="small">登录账号（邮箱）</div>
                <input value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
              </div>
              <div>
                <div className="small">状态</div>
                <label className="row" style={{ marginTop: 6 }}>
                  <input type="checkbox" checked={editActive} onChange={(e) => setEditActive(e.target.checked)} />
                  <span>{editActive ? '启用' : '停用'}</span>
                </label>
              </div>
              <div>
                <div className="small">初始化密码</div>
                <input
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="留空则不重置"
                />
              </div>
              <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" onClick={() => setShowEditModal(false)}>取消</button>
                <button className="primary" type="submit" disabled={memberActionId === selectedMember.id}>
                  保存修改
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
