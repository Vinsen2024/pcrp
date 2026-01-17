import React, { useMemo, useState } from 'react'
import { getStoredUser } from '../../utils/auth'

type OrgAccount = {
  id: number
  orgName: string
  loginAccount: string
  status: '启用' | '停用'
  createdAt: string
}

type SubAccount = {
  id: number
  accountName: string
  displayName: string
  role: '审读管理员' | '审读员' | '只读'
  status: '启用' | '停用'
  createdAt: string
}

const initialOrgAccounts: OrgAccount[] = [
  { id: 1001, orgName: '华文出版集团', loginAccount: 'hw_admin', status: '启用', createdAt: '2024-07-01 10:12' },
  { id: 1002, orgName: '星河文化机构', loginAccount: 'xh_admin', status: '启用', createdAt: '2024-07-05 09:18' },
]

const initialSubAccounts: SubAccount[] = [
  { id: 2101, accountName: 'reviewer_01', displayName: '王审读', role: '审读员', status: '启用', createdAt: '2024-07-03 14:30' },
  { id: 2102, accountName: 'viewer_02', displayName: '李观察', role: '只读', status: '启用', createdAt: '2024-07-04 09:40' },
]

export function AdminUsersPage() {
  const me = getStoredUser()
  const canManage = useMemo(() => me?.role === 'ADMIN', [me?.role])
  const [orgAccounts, setOrgAccounts] = useState<OrgAccount[]>(initialOrgAccounts)
  const [subAccounts, setSubAccounts] = useState<SubAccount[]>(initialSubAccounts)

  const [orgName, setOrgName] = useState('')
  const [orgLogin, setOrgLogin] = useState('')
  const [orgPassword, setOrgPassword] = useState('')

  const [subAccountName, setSubAccountName] = useState('')
  const [subDisplayName, setSubDisplayName] = useState('')
  const [subRole, setSubRole] = useState<SubAccount['role']>('审读员')
  const [subPassword, setSubPassword] = useState('')

  const [msg, setMsg] = useState<string | null>(null)

  function createOrgAccount(e: React.FormEvent) {
    e.preventDefault()
    if (!orgName || !orgLogin || !orgPassword) {
      setMsg('请填写机构名称、登录账号与密码')
      return
    }
    const next: OrgAccount = {
      id: Date.now(),
      orgName,
      loginAccount: orgLogin,
      status: '启用',
      createdAt: new Date().toLocaleString(),
    }
    setOrgAccounts((prev) => [next, ...prev])
    setOrgName('')
    setOrgLogin('')
    setOrgPassword('')
    setMsg('机构账号已开通（示意）')
  }

  function createSubAccount(e: React.FormEvent) {
    e.preventDefault()
    if (!canManage) {
      setMsg('子账号仅允许机构管理员创建')
      return
    }
    if (!subAccountName || !subDisplayName || !subPassword) {
      setMsg('请填写子账号名称、姓名与密码')
      return
    }
    const next: SubAccount = {
      id: Date.now(),
      accountName: subAccountName,
      displayName: subDisplayName,
      role: subRole,
      status: '启用',
      createdAt: new Date().toLocaleString(),
    }
    setSubAccounts((prev) => [next, ...prev])
    setSubAccountName('')
    setSubDisplayName('')
    setSubPassword('')
    setSubRole('审读员')
    setMsg('子账号已创建（示意）')
  }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="pageHeader">
        <div>
          <div className="title">用户中心</div>
          <div className="small">先开通机构账号，再由机构管理员创建子账号并分配角色。</div>
        </div>
      </div>

      {msg ? <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{msg}</div> : null}

      <div className="card">
        <div className="sectionTitle">机构账号开通</div>
        <div className="small" style={{ marginTop: 6 }}>
          机构账号用于登录系统，可访问用户域全部功能，并可创建子账号。
        </div>
        <form onSubmit={createOrgAccount} className="configGrid" style={{ marginTop: 12 }}>
          <div>
            <div className="small">机构名称</div>
            <input value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="请输入机构名称" />
          </div>
          <div>
            <div className="small">登录账号</div>
            <input value={orgLogin} onChange={(e) => setOrgLogin(e.target.value)} placeholder="请输入登录账号" />
          </div>
          <div>
            <div className="small">初始密码</div>
            <input type="password" value={orgPassword} onChange={(e) => setOrgPassword(e.target.value)} placeholder="请输入密码" />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
            <button className="primary" type="submit">开通机构账号</button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="sectionTitle">机构账号列表</div>
        <table style={{ marginTop: 10 }}>
          <thead>
            <tr>
              <th style={{ width: 80 }}>ID</th>
              <th>机构名称</th>
              <th>登录账号</th>
              <th style={{ width: 120 }}>状态</th>
              <th style={{ width: 180 }}>创建时间</th>
            </tr>
          </thead>
          <tbody>
            {orgAccounts.map((item) => (
              <tr key={item.id}>
                <td>{item.id}</td>
                <td style={{ fontWeight: 700 }}>{item.orgName}</td>
                <td>{item.loginAccount}</td>
                <td><span className="badge">{item.status}</span></td>
                <td>{item.createdAt}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <div className="sectionTitle">子账号管理</div>
        <div className="small" style={{ marginTop: 6 }}>
          子账号可访问用户域功能，但不能新增子账号、不能维护敏感要素管理内容（仅可查看）。
        </div>
        <form onSubmit={createSubAccount} className="configGrid" style={{ marginTop: 12 }}>
          <div>
            <div className="small">账号名称</div>
            <input
              value={subAccountName}
              onChange={(e) => setSubAccountName(e.target.value)}
              placeholder="请输入账号名称"
              disabled={!canManage}
            />
          </div>
          <div>
            <div className="small">姓名</div>
            <input
              value={subDisplayName}
              onChange={(e) => setSubDisplayName(e.target.value)}
              placeholder="请输入姓名"
              disabled={!canManage}
            />
          </div>
          <div>
            <div className="small">角色</div>
            <select value={subRole} onChange={(e) => setSubRole(e.target.value as SubAccount['role'])} disabled={!canManage}>
              <option value="审读管理员">审读管理员（可配置规则）</option>
              <option value="审读员">审读员（执行审读）</option>
              <option value="只读">只读（仅查看）</option>
            </select>
          </div>
          <div>
            <div className="small">初始密码</div>
            <input
              type="password"
              value={subPassword}
              onChange={(e) => setSubPassword(e.target.value)}
              placeholder="请输入密码"
              disabled={!canManage}
            />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
            <button className="primary" type="submit" disabled={!canManage}>创建子账号</button>
          </div>
          {!canManage ? <div className="small" style={{ color: '#BF2600' }}>当前账号无权限创建子账号。</div> : null}
        </form>
      </div>

      <div className="card">
        <div className="sectionTitle">子账号列表</div>
        <table style={{ marginTop: 10 }}>
          <thead>
            <tr>
              <th style={{ width: 80 }}>ID</th>
              <th>账号名称</th>
              <th>姓名</th>
              <th style={{ width: 160 }}>角色</th>
              <th style={{ width: 120 }}>状态</th>
              <th style={{ width: 180 }}>创建时间</th>
            </tr>
          </thead>
          <tbody>
            {subAccounts.map((item) => (
              <tr key={item.id}>
                <td>{item.id}</td>
                <td style={{ fontWeight: 700 }}>{item.accountName}</td>
                <td>{item.displayName}</td>
                <td><span className="badge">{item.role}</span></td>
                <td><span className="badge">{item.status}</span></td>
                <td>{item.createdAt}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
