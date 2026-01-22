import React from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { getStoredUser } from '../utils/auth'

export function RequireTenantUser() {
  const me = getStoredUser()
  const isOps = me?.role === 'ADMIN' || me?.role === 'OPS'

  if (isOps) return <Navigate to="/ops/users" replace />
  return <Outlet />
}
