import React, { useEffect, useMemo, useState } from 'react'
import { apiGet, apiPatch, apiPost, apiPut } from '../../api/client'
import type { TenantEntitlement, TenantInfo } from '../../types/dto'

type UserItem = {
  id: number
  username: string
  displayName?: string | null
  role: string
  isActive: boolean
  tenantId: number
  createdAt: string
  updatedAt: string
}

type TenantDetail = TenantInfo

const FEATURE_LABELS: Record<string, string> = {
  AI: 'AI',
  VECTOR_FILTER: '向量过滤',
  PLATFORM_MASTER_DATA: '平台主数据',
  DASHBOARD: '仪表盘',
  MACHINE_REVIEW: '机审',
  PLATFORM_MACHINE_REVIEW: '平台机审',
}

const emptyTenantForm = {
  code: '',
  name: '',
  shortName: '',
  address: '',
  phone: '',
  contactName: '',
  contactEmail: '',
}

export function AdminUsersPage() {
  const [tenants, setTenants] = useState<TenantInfo[]>([])
  const [tenantId, setTenantId] = useState<number | null>(null)
  const [tenantDetail, setTenantDetail] = useState<TenantDetail | null>(null)
  const [entitlements, setEntitlements] = useState<TenantEntitlement[]>([])
  const [users, setUsers] = useState<UserItem[]>([])
  const [loadingTenants, setLoadingTenants] = useState(true)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [loadingUsers, setLoadingUsers] = useState(false)
  const [loadingEntitlements, setLoadingEntitlements] = useState(false)
  const [savingTenant, setSavingTenant] = useState(false)
  const [savingEntitlements, setSavingEntitlements] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  const [viewMode, setViewMode] = useState<'list' | 'create'>('list')
  const [tenantSearch, setTenantSearch] = useState('')
  const [createForm, setCreateForm] = useState({ ...emptyTenantForm })
  const [createEntitlements, setCreateEntitlements] = useState<TenantEntitlement[]>([])

  const [adminUsername, setAdminUsername] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [search, setSearch] = useState('')
  const [passwordDrafts, setPasswordDrafts] = useState<Record<number, string>>({})
  const [emailDrafts, setEmailDrafts] = useState<Record<number, string>>({})

  useEffect(() => {
    let cancelled = false
    async function loadTenants() {
      setLoadingTenants(true)
      setErr('')
      try {
        const resp = await apiGet<{ items: TenantInfo[] }>('/api/ops/tenants')
        if (cancelled) return
        setTenants(resp.items || [])
        if (!tenantId && resp.items?.length) {
          setTenantId(resp.items[0].id)
        }
      } catch (e: any) {
        if (!cancelled) setErr(e?.message || '加载租户失败')
      } finally {
        if (!cancelled) setLoadingTenants(false)
      }
    }
    loadTenants()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadDetail() {
      if (!tenantId || viewMode !== 'list') return
      setLoadingDetail(true)
      setErr('')
      try {
        const resp = await apiGet<{ tenant: TenantDetail }>(`/api/ops/tenants/${tenantId}`)
        if (!cancelled) setTenantDetail(resp.tenant)
      } catch (e: any) {
        if (!cancelled) setErr(e?.message || '加载租户信息失败')
      } finally {
        if (!cancelled) setLoadingDetail(false)
      }
    }
    loadDetail()
    return () => {
      cancelled = true
    }
  }, [tenantId, viewMode])

  useEffect(() => {
    let cancelled = false
    async function loadUsers() {
      if (!tenantId || viewMode !== 'list') return
      setLoadingUsers(true)
      setErr('')
      try {
        const resp = await apiGet<{ users: UserItem[] }>(`/api/users?tenantId=${tenantId}`)
        if (!cancelled) {
          const nextUsers = resp.users || []
          setUsers(nextUsers)
          setEmailDrafts(
            nextUsers.reduce((acc, user) => {
              acc[user.id] = user.username
              return acc
            }, {} as Record<number, string>)
          )
        }
      } catch (e: any) {
        if (!cancelled) setErr(e?.message || '加载用户失败')
      } finally {
        if (!cancelled) setLoadingUsers(false)
      }
    }
    loadUsers()
    return () => {
      cancelled = true
    }
  }, [tenantId, viewMode])

  useEffect(() => {
    let cancelled = false
    async function loadEntitlements() {
      if (!tenantId || viewMode !== 'list') return
      setLoadingEntitlements(true)
      setErr('')
      try {
        const resp = await apiGet<{ entitlements: TenantEntitlement[] }>(
          `/api/ops/tenants/${tenantId}/entitlements`
        )
        if (!cancelled) setEntitlements(resp.entitlements || [])
      } catch (e: any) {
        if (!cancelled) setErr(e?.message || '加载服务开通失败')
      } finally {
        if (!cancelled) setLoadingEntitlements(false)
      }
    }
    loadEntitlements()
    return () => {
      cancelled = true
    }
  }, [tenantId, viewMode])

  useEffect(() => {
    if (viewMode === 'create') {
      setCreateEntitlements(
        Object.keys(FEATURE_LABELS).map((feature) => ({
          feature,
          enabled: feature === 'DASHBOARD',
          quota: 0,
          usedCount: 0,
        }))
      )
      setCreateForm({ ...emptyTenantForm })
      setTenantId(null)
    }
  }, [viewMode])

  const filteredTenants = useMemo(() => {
    if (!tenantSearch) return tenants
    return tenants.filter((tenant) =>
      `${tenant.name}${tenant.code}${tenant.shortName || ''}`
        .toLowerCase()
        .includes(tenantSearch.toLowerCase())
    )
  }, [tenants, tenantSearch])

  const adminUsers = useMemo(() => users.filter((u) => u.role === 'TENANT_ADMIN'), [users])

  const filteredUsers = useMemo(() => {
    if (!search) return adminUsers
    return adminUsers.filter((u) => u.username.toLowerCase().includes(search.toLowerCase()))
  }, [adminUsers, search])

  const stats = useMemo(() => ({
    total: users.length,
    active: users.filter((u) => u.isActive).length,
    admins: users.filter((u) => u.role === 'TENANT_ADMIN').length,
  }), [users])

  function updateTenantDetail(patch: Partial<TenantDetail>) {
    setTenantDetail((prev) => (prev ? { ...prev, ...patch } : prev))
  }

  function updateEntitlement(feature: string, patch: Partial<TenantEntitlement>) {
    setEntitlements((prev) =>
      prev.map((item) => (item.feature === feature ? { ...item, ...patch } : item))
    )
  }

  function updateCreateEntitlement(feature: string, patch: Partial<TenantEntitlement>) {
    setCreateEntitlements((prev) =>
      prev.map((item) => (item.feature === feature ? { ...item, ...patch } : item))
    )
  }

  async function saveTenantDetail() {
    if (!tenantDetail) return
    setSavingTenant(true)
    setErr('')
    setMsg('')
    try {
      const resp = await apiPatch<{ tenant: TenantDetail }>(`/api/ops/tenants/${tenantDetail.id}`, {
        name: tenantDetail.name,
        shortName: tenantDetail.shortName,
        address: tenantDetail.address,
        phone: tenantDetail.phone,
        contactName: tenantDetail.contactName,
        contactEmail: tenantDetail.contactEmail,
      })
      setTenantDetail(resp.tenant)
      setMsg('租户信息已更新')
    } catch (e: any) {
      setErr(e?.message || '保存失败')
    } finally {
      setSavingTenant(false)
    }
  }

  async function saveEntitlements() {
    if (!tenantId) return
    setSavingEntitlements(true)
    setErr('')
    setMsg('')
    try {
      await Promise.all(
        entitlements.map((row) =>
          apiPut(`/api/ops/tenants/${tenantId}/entitlements/${row.feature}`, {
            enabled: row.enabled,
            quota: row.quota,
          })
        )
      )
      setMsg('服务开通与配额已更新')
    } catch (e: any) {
      setErr(e?.message || '保存失败')
    } finally {
      setSavingEntitlements(false)
    }
  }

  async function createTenant(e: React.FormEvent) {
    e.preventDefault()
    setErr('')
    setMsg('')
    if (!createForm.code || !createForm.name) {
      setErr('请输入租户编码与机构全称')
      return
    }
    try {
      const resp = await apiPost<{ tenant: TenantDetail }>('/api/ops/tenants', {
        ...createForm,
      })
      const newTenant = resp.tenant
      await Promise.all(
        createEntitlements.map((row) =>
          apiPut(`/api/ops/tenants/${newTenant.id}/entitlements/${row.feature}`, {
            enabled: row.enabled,
            quota: row.quota,
          })
        )
      )
      const listResp = await apiGet<{ items: TenantInfo[] }>('/api/ops/tenants')
      setTenants(listResp.items || [])
      setMsg('租户已创建')
      setMode('list')
      setTenantId(newTenant.id)
    } catch (e: any) {
      setErr(e?.message || '创建失败')
    }
  }

  async function createTenantAdmin(e: React.FormEvent) {
    e.preventDefault()
    if (!tenantId) return
    setErr('')
    setMsg('')
    if (!adminUsername || !adminPassword) {
      setErr('请输入管理员邮箱与初始密码')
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

  async function updateAdminEmail(userId: number) {
    setErr('')
    setMsg('')
    const username = emailDrafts[userId]
    if (!username) {
      setErr('请输入邮箱')
      return
    }
    try {
      await apiPatch(`/api/users/${userId}`, { username })
      setMsg('管理员邮箱已更新')
      if (!tenantId) return
      const resp = await apiGet<{ users: UserItem[] }>(`/api/users?tenantId=${tenantId}`)
      setUsers(resp.users || [])
    } catch (e: any) {
      setErr(e?.message || '更新失败')
    }
  }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="pageHeader">
        <div>
          <div className="title">租户中心</div>
          <div className="small">维护租户基础信息、服务开通配额与管理员救援。</div>
        </div>
      </div>

      {err && <div className="card" style={{ borderColor: '#f3c1c1', color: '#a40000' }}>{err}</div>}
      {msg && <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{msg}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 12, alignItems: 'start' }}>
        <div className="card" style={{ display: 'grid', gap: 10 }}>
          <button className={viewMode === 'create' ? 'primary' : ''} onClick={() => setViewMode('create')}>
            新增租户
          </button>
          <div className="sectionTitle" style={{ marginTop: 6 }}>租户列表</div>
          <input
            placeholder="搜索租户名称/编码"
            value={tenantSearch}
            onChange={(e) => setTenantSearch(e.target.value)}
          />
          {loadingTenants ? (
            <div className="small">加载中…</div>
          ) : (
            <div style={{ display: 'grid', gap: 6 }}>
              {filteredTenants.map((tenant) => (
                <button
                  key={tenant.id}
                  className={tenantId === tenant.id && viewMode === 'list' ? 'primary' : ''}
                  onClick={() => {
                    setViewMode('list')
                    setTenantId(tenant.id)
                  }}
                >
                  {tenant.name}（{tenant.code}）
                </button>
              ))}
              {!filteredTenants.length && <div className="small">未找到匹配租户。</div>}
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gap: 12 }}>
          {viewMode === 'create' && (
            <div className="card">
              <div className="sectionTitle">新增租户</div>
              <form onSubmit={createTenant} className="configGrid" style={{ marginTop: 12 }}>
                <div>
                  <div className="small">机构全称</div>
                  <input
                    value={createForm.name}
                    onChange={(e) => setCreateForm((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="输入机构全称"
                  />
                </div>
                <div>
                  <div className="small">简称</div>
                  <input
                    value={createForm.shortName}
                    onChange={(e) => setCreateForm((prev) => ({ ...prev, shortName: e.target.value }))}
                    placeholder="输入简称"
                  />
                </div>
                <div>
                  <div className="small">租户编码</div>
                  <input
                    value={createForm.code}
                    onChange={(e) => setCreateForm((prev) => ({ ...prev, code: e.target.value }))}
                    placeholder="唯一编码"
                  />
                </div>
                <div>
                  <div className="small">地址</div>
                  <input
                    value={createForm.address}
                    onChange={(e) => setCreateForm((prev) => ({ ...prev, address: e.target.value }))}
                    placeholder="机构地址"
                  />
                </div>
                <div>
                  <div className="small">电话</div>
                  <input
                    value={createForm.phone}
                    onChange={(e) => setCreateForm((prev) => ({ ...prev, phone: e.target.value }))}
                    placeholder="联系电话"
                  />
                </div>
                <div>
                  <div className="small">联系人</div>
                  <input
                    value={createForm.contactName}
                    onChange={(e) => setCreateForm((prev) => ({ ...prev, contactName: e.target.value }))}
                    placeholder="联系人姓名"
                  />
                </div>
                <div>
                  <div className="small">联系人邮箱</div>
                  <input
                    value={createForm.contactEmail}
                    onChange={(e) => setCreateForm((prev) => ({ ...prev, contactEmail: e.target.value }))}
                    placeholder="name@example.com"
                  />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <div className="sectionTitle">服务开通与配额</div>
                  <div style={{ marginTop: 8, overflowX: 'auto' }}>
                    <table className="table" style={{ minWidth: 640 }}>
                      <thead>
                        <tr>
                          <th style={{ textAlign: 'left' }}>能力</th>
                          <th>开通</th>
                          <th>配额</th>
                        </tr>
                      </thead>
                      <tbody>
                        {createEntitlements.map((row) => (
                          <tr key={row.feature}>
                            <td>{FEATURE_LABELS[row.feature] || row.feature}</td>
                            <td>
                              <input
                                type="checkbox"
                                checked={row.enabled}
                                onChange={(e) => updateCreateEntitlement(row.feature, { enabled: e.target.checked })}
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                min={0}
                                value={row.quota}
                                onChange={(e) => updateCreateEntitlement(row.feature, { quota: Number(e.target.value) })}
                                style={{ width: 120 }}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
                  <button className="primary" type="submit">提交并进入租户列表</button>
                </div>
              </form>
            </div>
          )}

          {viewMode === 'list' && !tenantId && (
            <div className="card">
              <div className="sectionTitle">请选择租户</div>
              <div className="small" style={{ marginTop: 8 }}>选择租户后可编辑基础信息与管理员设置。</div>
            </div>
          )}

          {viewMode === 'list' && tenantId && (
            <>
              <div className="card">
                <div className="sectionTitle">基本信息</div>
                {loadingDetail || !tenantDetail ? (
                  <div className="small" style={{ marginTop: 8 }}>加载中…</div>
                ) : (
                  <div className="configGrid" style={{ marginTop: 12 }}>
                    <div>
                      <div className="small">租户编码</div>
                      <input value={tenantDetail.code} disabled />
                    </div>
                    <div>
                      <div className="small">机构全称</div>
                      <input
                        value={tenantDetail.name}
                        onChange={(e) => updateTenantDetail({ name: e.target.value })}
                      />
                    </div>
                    <div>
                      <div className="small">简称</div>
                      <input
                        value={tenantDetail.shortName || ''}
                        onChange={(e) => updateTenantDetail({ shortName: e.target.value })}
                      />
                    </div>
                    <div>
                      <div className="small">地址</div>
                      <input
                        value={tenantDetail.address || ''}
                        onChange={(e) => updateTenantDetail({ address: e.target.value })}
                      />
                    </div>
                    <div>
                      <div className="small">电话</div>
                      <input
                        value={tenantDetail.phone || ''}
                        onChange={(e) => updateTenantDetail({ phone: e.target.value })}
                      />
                    </div>
                    <div>
                      <div className="small">联系人</div>
                      <input
                        value={tenantDetail.contactName || ''}
                        onChange={(e) => updateTenantDetail({ contactName: e.target.value })}
                      />
                    </div>
                    <div>
                      <div className="small">联系人邮箱</div>
                      <input
                        value={tenantDetail.contactEmail || ''}
                        onChange={(e) => updateTenantDetail({ contactEmail: e.target.value })}
                      />
                    </div>
                    <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
                      <button className="primary" onClick={saveTenantDetail} disabled={savingTenant}>
                        {savingTenant ? '保存中…' : '保存基本信息'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="card">
                <div className="sectionTitle">服务开通与配额情况</div>
                {loadingEntitlements ? (
                  <div className="small" style={{ marginTop: 8 }}>加载中…</div>
                ) : (
                  <>
                    <div style={{ marginTop: 10, overflowX: 'auto' }}>
                      <table className="table" style={{ minWidth: 640 }}>
                        <thead>
                          <tr>
                            <th style={{ textAlign: 'left' }}>能力</th>
                            <th>开通</th>
                            <th>配额</th>
                            <th>已用</th>
                          </tr>
                        </thead>
                        <tbody>
                          {entitlements.map((row) => (
                            <tr key={row.feature}>
                              <td>{FEATURE_LABELS[row.feature] || row.feature}</td>
                              <td>
                                <input
                                  type="checkbox"
                                  checked={row.enabled}
                                  onChange={(e) => updateEntitlement(row.feature, { enabled: e.target.checked })}
                                />
                              </td>
                              <td>
                                <input
                                  type="number"
                                  min={0}
                                  value={row.quota}
                                  onChange={(e) => updateEntitlement(row.feature, { quota: Number(e.target.value) })}
                                  style={{ width: 120 }}
                                />
                              </td>
                              <td>{row.usedCount}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
                      <button className="primary" onClick={saveEntitlements} disabled={savingEntitlements}>
                        {savingEntitlements ? '保存中…' : '保存开通配置'}
                      </button>
                    </div>
                  </>
                )}
              </div>

              <div className="card">
                <div className="sectionTitle">管理员设置</div>
                <form onSubmit={createTenantAdmin} className="configGrid" style={{ marginTop: 12 }}>
                  <div>
                    <div className="small">管理员邮箱</div>
                    <input value={adminUsername} onChange={(e) => setAdminUsername(e.target.value)} placeholder="邮箱地址" />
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
                <div className="sectionTitle">账号规模统计</div>
                {loadingUsers ? (
                  <div className="small" style={{ marginTop: 8 }}>加载中…</div>
                ) : (
                  <div className="row" style={{ marginTop: 8, gap: 12, flexWrap: 'wrap' }}>
                    <span className="badge">总数：{stats.total}</span>
                    <span className="badge">活跃：{stats.active}</span>
                    <span className="badge">管理员：{stats.admins}</span>
                  </div>
                )}
              </div>

              <div className="card">
                <div className="sectionTitle">管理员查看/重置/解锁</div>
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
                      <th style={{ width: 220 }}>邮箱修改</th>
                      <th style={{ width: 140 }}>角色</th>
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
                        <td>
                          <input
                            value={emailDrafts[user.id] || ''}
                            onChange={(e) => setEmailDrafts((prev) => ({ ...prev, [user.id]: e.target.value }))}
                            placeholder="邮箱地址"
                          />
                        </td>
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
                            <button onClick={() => updateAdminEmail(user.id)}>保存邮箱</button>
                            <button onClick={() => unlockUser(user.id)} disabled={user.isActive}>解锁</button>
                            <button className="primary" onClick={() => resetPassword(user.id)}>重置密码</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!filteredUsers.length && (
                      <tr>
                        <td colSpan={6} style={{ padding: 16 }}>
                          <div className="small">暂无可救援账号。</div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
