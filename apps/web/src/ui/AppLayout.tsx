import React from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { clearAuth, getStoredUser } from '../utils/auth'

export function AppLayout() {
  const nav = useNavigate()
  const me = getStoredUser()

  function logout() {
    clearAuth()
    nav('/login', { replace: true })
  }

  return (
    <div className="container">
      <aside className="sidenav">
        <div className="brand">进口图书审读</div>

        <div className="small" style={{ marginBottom: 10 }}>
          当前用户：<b>{me?.username || '-'}</b>（{me?.role || '-'}）
          <div>
            <button onClick={logout} style={{ marginTop: 8, padding: '6px 10px' }}>
              退出登录
            </button>
          </div>
        </div>

        <NavLink to="/dashboard" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
          首页
        </NavLink>

        <NavLink to="/order" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
          订单图书审读
        </NavLink>
        <NavLink to="/physical" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
          实物图书审读
        </NavLink>

        <div className="small" style={{ marginTop: 14, marginBottom: 6, opacity: 0.8 }}>书目</div>
        <NavLink to="/books/permanent-pass" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
          永久通过书目
        </NavLink>

        {me?.role === 'ADMIN' ? (
          <>
            <NavLink to="/admin/users" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
              用户管理
            </NavLink>
            <NavLink to="/admin/ai-config" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
              AI配置
            </NavLink>
          </>
        ) : null}
      </aside>

      <main className="main">
        <Outlet />
      </main>
    </div>
  )
}
