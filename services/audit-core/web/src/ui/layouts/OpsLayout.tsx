import React from 'react'
import { Navigate, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { clearAuth, getStoredUser } from '../../utils/auth'

export function OpsLayout() {
  const navigate = useNavigate()
  const me = getStoredUser()
  const isOps = me?.role === 'ADMIN' || me?.role === 'OPS'

  function logout() {
    clearAuth()
    navigate('/login', { replace: true })
  }

  if (!isOps) {
    return <Navigate to="/app/dashboard" replace />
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

        <div className="navSection">运营管理用户</div>
        <NavLink to="/ops/users" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
          <span className="navTitle">租户中心</span>
          <span className="navSub">租户初始化与救援</span>
        </NavLink>
        <NavLink to="/ops/book-metadata" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
          <span className="navTitle">图书元数据中心</span>
          <span className="navSub">平台主数据</span>
        </NavLink>
        <NavLink to="/ops/config-center" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
          <span className="navTitle">配置中心</span>
          <span className="navSub">AI/机审/抓取配置</span>
        </NavLink>
        <NavLink to="/ops/extensions" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
          <span className="navTitle">扩展服务面板</span>
          <span className="navSub">扩展接口与授权状态</span>
        </NavLink>
        <NavLink to="/ops/risk-factors/terms" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
          <span className="navTitle">风险要素中心</span>
          <span className="navSub">平台机审敏感要素库</span>
        </NavLink>
      </aside>

      <main className="main">
        <Outlet />
      </main>
    </div>
  )
}
