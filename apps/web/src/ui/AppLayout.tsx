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
        <div className="brand">
          <div className="brandTitle">Content Review</div>
          <div className="brandSub">进口图书审读</div>
        </div>

        <div className="userCard">
          <div className="userLabel">Current user</div>
          <div className="userMeta">
            <span className="userName">{me?.username || '-'}</span>
            <span className="userRole">{me?.role || '-'}</span>
          </div>
          <button className="ghostButton" onClick={logout} style={{ marginTop: 10, width: '100%' }}>
            Sign out
          </button>
        </div>

        <NavLink to="/dashboard" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
          <span className="navTitle">Dashboard</span>
          <span className="navSub">首页</span>
        </NavLink>

        <NavLink to="/order" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
          <span className="navTitle">Review Tasks</span>
          <span className="navSub">待审任务</span>
        </NavLink>

        <div className="small" style={{ marginTop: 16, marginBottom: 6, opacity: 0.8 }}>
          Catalog
        </div>
        <NavLink to="/books/permanent-pass" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
          <span className="navTitle">Permanent Pass</span>
          <span className="navSub">永久通过书目</span>
        </NavLink>

        {me?.role === 'ADMIN' ? (
          <>
            <NavLink to="/admin/users" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
              <span className="navTitle">User Management</span>
              <span className="navSub">用户管理</span>
            </NavLink>
            <NavLink to="/admin/ai-config" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
              <span className="navTitle">AI Configuration</span>
              <span className="navSub">AI配置</span>
            </NavLink>
            <NavLink to="/admin/machine-review-config" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
              <span className="navTitle">Machine Review</span>
              <span className="navSub">机审策略配置</span>
            </NavLink>
            <NavLink to="/admin/sensitive-terms" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
              <span className="navTitle">Sensitive Terms</span>
              <span className="navSub">敏感词库管理</span>
            </NavLink>
            <NavLink to="/admin/risk-factors" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
              <span className="navTitle">Risk Factors</span>
              <span className="navSub">风险要素管理</span>
            </NavLink>
            <NavLink to="/admin/platform-master-data" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
              <span className="navTitle">Platform Master Data</span>
              <span className="navSub">平台主数据</span>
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
