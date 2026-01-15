import React from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AppLayout } from './ui/AppLayout'
import { OrderPage } from './ui/pages/OrderPage'
import { DashboardPage } from './ui/pages/DashboardPage'
import { PhysicalPage } from './ui/pages/PhysicalPage'
import { PermanentPassPage } from './ui/pages/PermanentPassPage'
import { MobileUploadPage } from './ui/pages/MobileUploadPage'
import { LoginPage } from './ui/pages/LoginPage'
import { AdminUsersPage } from './ui/pages/AdminUsersPage'
import { ReviewPage } from './ui/pages/ReviewPage'
import { AdminAiConfigPage } from './ui/pages/AdminAiConfigPage'
import { AdminMachineReviewConfigPage } from './ui/pages/AdminMachineReviewConfigPage'
import { AdminSensitiveTermsPage } from './ui/pages/AdminSensitiveTermsPage'
import { RiskFactorsPage } from './ui/pages/RiskFactorsPage'
import { PlatformMasterDataPage } from './ui/pages/PlatformMasterDataPage'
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
          <Route path="/books/permanent-pass" element={<PermanentPassPage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/admin/ai-config" element={<AdminAiConfigPage />} />
          <Route path="/admin/machine-review-config" element={<AdminMachineReviewConfigPage />} />
          <Route path="/admin/sensitive-terms" element={<AdminSensitiveTermsPage />} />
          <Route path="/admin/risk-factors" element={<RiskFactorsPage />} />
          <Route path="/admin/platform-master-data" element={<PlatformMasterDataPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}
