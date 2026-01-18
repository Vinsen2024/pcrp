import React from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { getStoredUser } from '../utils/auth'

export function RequireOps() {
  const me = getStoredUser()
  const isOps = me?.role === 'ADMIN' || me?.role === 'OPS'

  if (!isOps) return <Navigate to="/app/dashboard" replace />
  return <Outlet />
}
