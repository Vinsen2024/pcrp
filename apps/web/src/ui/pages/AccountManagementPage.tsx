import React, { useState } from 'react'
import { getStoredUser } from '../../utils/auth'

export function AccountManagementPage() {
  const me = getStoredUser()
  const [orgName, setOrgName] = useState(me?.orgName || '示例出版机构')
  const [accountName, setAccountName] = useState(me?.username || '')
  const [displayName, setDisplayName] = useState(me?.displayName || '管理员')
  const [role] = useState(me?.role || 'ADMIN')
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [msg, setMsg] = useState<string | null>(null)

  function saveProfile(e: React.FormEvent) {
    e.preventDefault()
    setMsg('账号信息已更新（示意）')
  }

  function savePassword(e: React.FormEvent) {
    e.preventDefault()
    if (!oldPassword || !newPassword || newPassword !== confirmPassword) {
      setMsg('请完整填写密码并确保两次输入一致')
      return
    }
    setOldPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setMsg('密码已更新（示意）')
  }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="pageHeader">
        <div>
          <div className="title">账号管理</div>
          <div className="small">维护机构信息、账号名称、姓名与角色，并支持修改密码。</div>
        </div>
      </div>

      {msg ? <div className="card" style={{ borderColor: '#bfe3c2', color: '#1e6630' }}>{msg}</div> : null}

      <div className="card">
        <div className="sectionTitle">账号信息</div>
        <form onSubmit={saveProfile} className="configGrid" style={{ marginTop: 10 }}>
          <div>
            <div className="small">所属机构</div>
            <input value={orgName} onChange={(e) => setOrgName(e.target.value)} />
          </div>
          <div>
            <div className="small">账号名称</div>
            <input value={accountName} onChange={(e) => setAccountName(e.target.value)} />
          </div>
          <div>
            <div className="small">姓名</div>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
          <div>
            <div className="small">角色</div>
            <input value={role} disabled />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
            <button className="primary" type="submit">保存账号信息</button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="sectionTitle">修改密码</div>
        <form onSubmit={savePassword} className="configGrid" style={{ marginTop: 10 }}>
          <div>
            <div className="small">原密码</div>
            <input type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} />
          </div>
          <div>
            <div className="small">新密码</div>
            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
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
    </div>
  )
}
