import React from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AppLayout } from './ui/AppLayout'
import { OrderPage } from './ui/pages/OrderPage'
import { DashboardPage } from './ui/pages/DashboardPage'
import { PhysicalPage } from './ui/pages/PhysicalPage'
import { MobileUploadPage } from './ui/pages/MobileUploadPage'
import { LoginPage } from './ui/pages/LoginPage'
import { AdminUsersPage } from './ui/pages/AdminUsersPage'
import { ReviewPage } from './ui/pages/ReviewPage'
import { PlatformMasterDataPage } from './ui/pages/PlatformMasterDataPage'
import { ConfigCenterPage } from './ui/pages/ConfigCenterPage'
import { AccountManagementPage } from './ui/pages/AccountManagementPage'
import { PlatformRiskFactorsPage, UserSensitiveElementsPage } from './ui/pages/RiskFactorsPage'
import { isLoggedIn } from './utils/auth'

function RequireAuth() {
  if (!isLoggedIn()) return <Navigate to="/login" replace />
  return <Outlet />
}

export function AppRouter() {
  return (
    <Routes>
      {/* public */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/m/upload" element={<MobileUploadPage />} />

      {/* protected */}
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/order" element={<OrderPage />} />
          <Route path="/physical" element={<PhysicalPage />} />
          <Route path="/review/:taskId" element={<ReviewPage />} />
          <Route path="/sensitive-elements" element={<UserSensitiveElementsPage />} />
          <Route path="/account" element={<AccountManagementPage />} />
          <Route path="/ops/users" element={<AdminUsersPage />} />
          <Route path="/ops/config-center" element={<ConfigCenterPage />} />
          <Route path="/ops/risk-factors" element={<PlatformRiskFactorsPage />} />
          <Route path="/ops/book-metadata" element={<PlatformMasterDataPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}
