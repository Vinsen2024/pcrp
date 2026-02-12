import React, { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { clearAuth, getStoredUser } from '../../utils/auth'
import { isDevLikeEnv } from '../../utils/assessmentFlag'

export function TenantLayout() {
  const navigate = useNavigate()
  const me = getStoredUser()
  const devLike = isDevLikeEnv()
  const isPlatformAdmin = me?.role === 'ADMIN'
  const isTenantAdmin = me?.role === 'TENANT_ADMIN'
  const isTenantMember = !!me?.role && ['REVIEWER', 'REVIEW_LEAD', 'REVIEW_FINAL'].includes(me.role)
  const canViewReviewTasks = isTenantAdmin || isTenantMember
  const canViewDashboardAndAccount = isTenantMember
  const pendingToolsEnabled = String(import.meta.env.VITE_FEATURE_PENDING_TOOLS || 'false').toLowerCase() === 'true'
  const [toasts, setToasts] = useState<Array<{ id: number; message: string; variant: 'success' | 'error' | 'info' }>>([])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ message: string; variant?: 'success' | 'error' | 'info' }>).detail
      if (!detail?.message) return
      const id = Date.now()
      const variant = detail.variant || 'info'
      setToasts((prev) => [...prev, { id, message: detail.message, variant }])
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((toast) => toast.id !== id))
      }, 3200)
    }
    window.addEventListener('app:toast', handler)
    return () => {
      window.removeEventListener('app:toast', handler)
    }
  }, [])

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
          {isPlatformAdmin && (
            <button
              className="ghostButton"
              onClick={() => navigate('/app/debug/entrypoints')}
              style={{ marginTop: 8, width: '100%' }}
            >
              入口自检
            </button>
          )}
        </div>

        {(isPlatformAdmin || isTenantAdmin) && (
          <>
            <div className="navSection">组织与个人用户</div>
            <NavLink to="/app/dashboard" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
              <span className="navTitle">仪表盘</span>
              <span className="navSub">统计数据</span>
            </NavLink>

            <NavLink to="/app/book-metadata" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
              <span className="navTitle">图书元数据库</span>
              <span className="navSub">租户侧图书元数据</span>
            </NavLink>

            <NavLink to="/app/account" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
              <span className="navTitle">账号管理</span>
              <span className="navSub">机构与账号信息</span>
            </NavLink>
          </>
        )}

        {canViewDashboardAndAccount && (
          <>
            <NavLink to="/app/dashboard" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
              <span className="navTitle">仪表盘</span>
              <span className="navSub">统计数据</span>
            </NavLink>
            <NavLink to="/app/account" className={({ isActive }) => `navitem ${isActive ? 'active' : ''}`}>
              <span className="navTitle">账号管理</span>
              <span className="navSub">本人账号信息</span>
            </NavLink>
          </>
        )}

        {canViewReviewTasks && (
          <div className="navGroup">
            <div className="navGroupTitle">审读任务</div>
            <NavLink to="/app/order/new" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
              <span className="navTitle">新增任务</span>
            </NavLink>
            <NavLink to="/app/order/pending" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
              <span className="navTitle">待审读</span>
            </NavLink>
            <NavLink to="/app/order/done" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
              <span className="navTitle">已审读</span>
            </NavLink>
          </div>
        )}

        {devLike && (
          <div className="navGroup" style={{ marginTop: 12 }}>
            <div className="navGroupTitle">Dev Tools</div>
            <NavLink to="/app/debug/entrypoints" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
              <span className="navTitle">Entrypoint Check</span>
            </NavLink>
          </div>
        )}

        {me?.role && ['ADMIN', 'TENANT_ADMIN'].includes(me.role) && (
          <>
            <div className="navGroup" style={{ marginTop: 12 }}>
              <div className="navGroupTitle">敏感元素库（识别能力）</div>
              <NavLink to="/app/admin/sensitive/terms" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
                <span className="navTitle">敏感词</span>
              </NavLink>
              {pendingToolsEnabled && (
                <NavLink to="/app/admin/sensitive/pending" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
                  <span className="navTitle">待处理敏感元素（历史/人工导入）</span>
                </NavLink>
              )}
              <NavLink to="/app/admin/sensitive/entities" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
                <span className="navTitle">敏感主体</span>
              </NavLink>
              <NavLink to="/app/admin/sensitive/themes" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
                <span className="navTitle">敏感主题</span>
              </NavLink>
              <NavLink to="/app/admin/sensitive/lists/groups" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
                <span className="navTitle">清单</span>
              </NavLink>
              <NavLink to="/app/admin/sensitive/taxonomy" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
                <span className="navTitle">标签/集合</span>
              </NavLink>
            </div>

            <div className="navGroup" style={{ marginTop: 12 }}>
              <div className="navGroupTitle">过滤规则库</div>
              <NavLink to="/app/admin/sensitive/rules" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
                <span className="navTitle">过滤规则管理</span>
              </NavLink>
              <NavLink to="/app/admin/sensitive/publish-center" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
                <span className="navTitle">过滤版本管理</span>
              </NavLink>
              <NavLink to="/app/admin/sensitive/tester" className={({ isActive }) => `navitem subnav ${isActive ? 'active' : ''}`}>
                <span className="navTitle">过滤规则测试器</span>
              </NavLink>
            </div>
          </>
        )}
      </aside>

      <main className="main">
        <Outlet />
      </main>
      <div className="toast-container">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast toast-${toast.variant}`}>
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  )
}
