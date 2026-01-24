import React from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { getStoredUser } from '../utils/auth'

export function RequireTenantUser() {
  const me = getStoredUser()
  const location = useLocation()
  const isOps = me?.role === 'ADMIN' || me?.role === 'OPS'

  if (isOps) {
    if (location.pathname.startsWith('/app/admin')) {
      return <Outlet />
    }
    return <Navigate to="/ops/users" replace />
  }
  return <Outlet />
}
