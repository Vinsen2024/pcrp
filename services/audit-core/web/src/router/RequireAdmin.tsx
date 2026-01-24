import React from 'react'
import { Navigate } from 'react-router-dom'
import { getStoredUser } from '../utils/auth'

export function RequireAdmin({ children }: { children: React.ReactElement }) {
  const me = getStoredUser()
  if (me?.role !== 'ADMIN') {
    return <Navigate to="/app/dashboard" replace />
  }
  return children
}

export default RequireAdmin
