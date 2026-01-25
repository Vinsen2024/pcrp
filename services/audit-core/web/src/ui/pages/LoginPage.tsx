import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiPost } from '../../api/client'
import { setAuth } from '../../utils/auth'

type LoginResp = {
  token: string
  user: { id: number; username: string; role: string; isActive?: boolean; tenantId?: number; tenantCode?: string | null }
}

export function LoginPage() {
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErr(null)
    setLoading(true)
    try {
      const resp = await apiPost<LoginResp>('/api/auth/login', { username, password })
      setAuth(resp.token, resp.user)
      navigate('/app/dashboard', { replace: true })
    } catch (e: any) {
      const msg = String(e?.message || '')
      if (msg.includes('User disabled') || msg.includes('403')) setErr('该账号已被禁用，请联系管理员')
      else setErr('用户名或密码错误')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ maxWidth: 360, margin: '10vh auto', padding: 16 }}>
      <h2 style={{ margin: '0 0 12px' }}>系统登录</h2>
      <div className="small" style={{ marginBottom: 12 }}>
        账号需要由管理员创建
      </div>

      <form onSubmit={onSubmit} className="card" style={{ padding: 16 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label>
            <div className="small">用户名</div>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              style={{ width: '100%', padding: 8 }}
              autoFocus
            />
          </label>

          <label>
            <div className="small">密码</div>
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              style={{ width: '100%', padding: 8 }}
            />
          </label>

          {err ? <div style={{ color: 'crimson' }}>{err}</div> : null}

          <button disabled={loading} style={{ padding: '10px 12px' }}>
            {loading ? '登录中...' : '登录'}
          </button>
        </div>
      </form>
    </div>
  )
}
