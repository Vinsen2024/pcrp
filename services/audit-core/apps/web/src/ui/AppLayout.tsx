import React, { useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { clearAuth, getStoredUser } from '../utils/auth'

export function AppLayout() {
  const nav = useNavigate()
  const me = getStoredUser()
  const buildSha = (import.meta as { env?: { VITE_BUILD_SHA?: string } })?.env?.VITE_BUILD_SHA || 'unknown'
  const apiBase = (import.meta as { env?: { VITE_API_BASE?: string } })?.env?.VITE_API_BASE || '/api'
  const diagInfo = useMemo(() => {
    if (typeof window === 'undefined') {
      return { href: '-', origin: '-' }
    }
    return { href: window.location.href, origin: window.location.origin }
  }, [])
  const [toasts, setToasts] = useState<Array<{ id: number; message: string; variant: 'success' | 'error' | 'info' }>>([])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const key = '__diagFetchInstalled__'
    const win = window as typeof window & { [key]?: boolean; __origFetch?: typeof window.fetch }
    if (!win[key]) {
      win[key] = true
      win.__origFetch = window.fetch.bind(window)
      window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url
        console.warn('[diag][fetch]', url)
        try {
          return await win.__origFetch!(input, init)
        } catch (error) {
          console.warn('[diag][fetch:error]', { url, error })
          throw error
        }
      }
    }

    const handleError = (event: ErrorEvent) => {
      console.warn('[diag][window.onerror]', {
        message: event.message,
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
        error: event.error?.stack || event.error,
      })
    }
    const handleRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason as { stack?: string } | string | undefined
      console.warn('[diag][unhandledrejection]', {
        reason: typeof reason === 'string' ? reason : reason?.stack || reason,
      })
    }

    window.addEventListener('error', handleError)
    window.addEventListener('unhandledrejection', handleRejection)
    return () => {
      window.removeEventListener('error', handleError)
      window.removeEventListener('unhandledrejection', handleRejection)
    }
  }, [])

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
    nav('/login', { replace: true })
  }

  return (
    <div className="container">
      <div
        className="softPanel"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 10,
          background: '#172B4D',
          color: '#fff',
          padding: '8px 12px',
          fontSize: 12,
          lineHeight: 1.4,
        }}
      >
        <div>Diagnostic Banner · BUILD={buildSha}</div>
        <div>href: {diagInfo.href}</div>
        <div>origin: {diagInfo.origin}</div>
        <div>API_BASE: {apiBase}</div>
      </div>
      <div
        className="small"
        style={{
          position: 'fixed',
          right: 12,
          bottom: 12,
          zIndex: 20,
          background: 'rgba(23, 43, 77, 0.85)',
          color: '#fff',
          padding: '4px 8px',
          borderRadius: 8,
          fontSize: 12,
          letterSpacing: 0.2,
        }}
      >
        Build: {buildSha}
      </div>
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
