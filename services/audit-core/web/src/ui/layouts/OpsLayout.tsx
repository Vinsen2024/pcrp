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
        <div className="navGroup" style={{ marginTop: 12 }}>
          <div className="navGroupTitle">服务中心</div>
          <NavLink
            to="/ops/service-center/management"
            className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}
          >
            <span className="navTitle">服务管理</span>
          </NavLink>
        </div>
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
        <div className="navGroup" style={{ marginTop: 12 }}>
          <div className="navGroupTitle">风险要素中心</div>
          <NavLink to="/ops/risk-factors/terms" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
            <span className="navTitle">单词/组合要素</span>
          </NavLink>
          <NavLink to="/ops/risk-factors/entities" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
            <span className="navTitle">敏感主体</span>
          </NavLink>
          <NavLink to="/ops/risk-factors/themes" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
            <span className="navTitle">敏感主题</span>
          </NavLink>
          <NavLink to="/ops/risk-factors/lists" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
            <span className="navTitle">清单</span>
          </NavLink>
          <NavLink to="/ops/risk-factors/releases" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
            <span className="navTitle">版本发布</span>
          </NavLink>
          <NavLink to="/ops/risk-factors/tester" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
            <span className="navTitle">机审测试器</span>
          </NavLink>
        </div>
      </aside>

      <main className="main">
        <Outlet />
      </main>
    </div>
  )
}
