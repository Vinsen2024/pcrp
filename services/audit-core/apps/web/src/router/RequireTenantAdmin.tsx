import React from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { getStoredUser } from '../utils/auth'

export function RequireTenantAdmin() {
  const me = getStoredUser()
  const isTenantAdmin = me?.role === 'TENANT_ADMIN'

  if (!isTenantAdmin) return <Navigate to="/app/account" replace />
  return <Outlet />
}
