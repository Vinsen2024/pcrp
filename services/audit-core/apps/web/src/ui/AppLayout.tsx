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

        <div className="navSection">组织与个人用户</div>
        <NavLink to="/app/dashboard" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
          <span className="navTitle">仪表盘</span>
          <span className="navSub">统计数据</span>
        </NavLink>

        <NavLink to="/app/order" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
          <span className="navTitle">审读任务</span>
          <span className="navSub">待审任务入口</span>
        </NavLink>

        <NavLink to="/app/sensitive-elements" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
          <span className="navTitle">敏感要素管理</span>
          <span className="navSub">用户自建敏感资产</span>
        </NavLink>

        <NavLink to="/app/account" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
          <span className="navTitle">账号管理</span>
          <span className="navSub">机构与账号信息</span>
        </NavLink>

        {me?.role === 'ADMIN' ? (
          <>
            <div className="navSection" style={{ marginTop: 12 }}>运营管理用户</div>
            <NavLink to="/ops/book-metadata" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
              <span className="navTitle">图书元数据中心</span>
              <span className="navSub">平台主数据</span>
            </NavLink>
            <NavLink to="/ops/risk-factors" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
              <span className="navTitle">风险要素中心</span>
              <span className="navSub">平台风险要素库</span>
            </NavLink>
            <NavLink to="/ops/users" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
              <span className="navTitle">用户中心</span>
              <span className="navSub">机构与子账号</span>
            </NavLink>
            <NavLink to="/ops/config-center" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
              <span className="navTitle">配置中心</span>
              <span className="navSub">AI/机审/抓取配置</span>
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
