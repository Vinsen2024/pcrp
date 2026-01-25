import React from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { clearAuth, getStoredUser } from '../../utils/auth'
import { isDevLikeEnv } from '../../utils/assessmentFlag'

export function TenantLayout() {
  const navigate = useNavigate()
  const me = getStoredUser()
  const devLike = isDevLikeEnv()

  function logout() {
    clearAuth()
    navigate('/login', { replace: true })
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
          {me?.role === 'ADMIN' && (
            <button
              className="ghostButton"
              onClick={() => navigate('/app/debug/entrypoints')}
              style={{ marginTop: 8, width: '100%' }}
            >
              入口自检
            </button>
          )}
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

        <div className="navGroup">
          <div className="navGroupTitle">敏感要素管理</div>
          <NavLink to="/app/sensitive-elements/content" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
            <span className="navTitle">敏感词</span>
          </NavLink>
          <NavLink to="/app/sensitive-elements/groups" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
            <span className="navTitle">词组</span>
          </NavLink>
          <NavLink to="/app/sensitive-elements/patterns" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
            <span className="navTitle">Patterns</span>
          </NavLink>
          <NavLink to="/app/sensitive-elements/subject" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
            <span className="navTitle">敏感主体</span>
          </NavLink>
          <NavLink to="/app/sensitive-elements/topic" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
            <span className="navTitle">敏感主题</span>
          </NavLink>
          <NavLink to="/app/sensitive-elements/list" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
            <span className="navTitle">名单</span>
          </NavLink>
          <NavLink to="/app/sensitive-elements/config" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
            <span className="navTitle">要素配置</span>
          </NavLink>
        </div>

        <NavLink to="/app/account" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
          <span className="navTitle">账号管理</span>
          <span className="navSub">机构与账号信息</span>
        </NavLink>

        {devLike && (
          <div className="navGroup" style={{ marginTop: 12 }}>
            <div className="navGroupTitle">Dev Tools</div>
            <NavLink to="/app/debug/entrypoints" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
              <span className="navTitle">Entrypoint Check</span>
            </NavLink>
          </div>
        )}

        {me?.role && ['ADMIN', 'TENANT_ADMIN'].includes(me.role) && (
          <div className="navGroup" style={{ marginTop: 12 }}>
            <div className="navGroupTitle">敏感元素库</div>
            <NavLink to="/app/admin/sensitive/terms" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
              <span className="navTitle">敏感词</span>
            </NavLink>
            <NavLink to="/app/admin/sensitive/entities" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
              <span className="navTitle">敏感主体</span>
            </NavLink>
            <NavLink to="/app/admin/sensitive/themes" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
              <span className="navTitle">敏感主题</span>
            </NavLink>
            <NavLink to="/app/admin/sensitive/lists/groups" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
              <span className="navTitle">清单</span>
            </NavLink>
            <NavLink to="/app/admin/sensitive/releases" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
              <span className="navTitle">版本发布</span>
            </NavLink>
            <NavLink to="/app/admin/sensitive/tester" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
              <span className="navTitle">机审测试器</span>
            </NavLink>
          </div>
        )}
      </aside>

      <main className="main">
        <Outlet />
      </main>
    </div>
  )
}
