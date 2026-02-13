import React from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { TenantLayout } from './ui/layouts/TenantLayout'
import { OpsLayout } from './ui/layouts/OpsLayout'
import { DoneOrderPage, PendingOrderPage } from './ui/pages/OrderPage'
import { NewTaskPage } from './ui/pages/NewTaskPage'
import { DashboardPage } from './ui/pages/DashboardPage'
import { PhysicalPage } from './ui/pages/PhysicalPage'
import { MobileUploadPage } from './ui/pages/MobileUploadPage'
import { LoginPage } from './ui/pages/LoginPage'
import { AdminUsersPage } from './ui/pages/AdminUsersPage'
import { ReviewPage } from './ui/pages/ReviewPage'
import { PlatformMasterDataPage } from './ui/pages/PlatformMasterDataPage'
import { BookMetadataPluginRoutes } from './plugins/book-metadata/BookMetadataPluginRoutes'
import { ConfigCenterPage } from './ui/pages/ConfigCenterPage'
import { AccountManagementPage } from './ui/pages/AccountManagementPage'
import { ExtensionsPanelPage } from './ui/pages/ExtensionsPanelPage'
import { NewReviewPage } from './ui/pages/review-new/NewReviewPage'
import { AssessmentPlaygroundPage } from './ui/pages/review-new/AssessmentPlaygroundPage'
import { EntrypointsPage } from './ui/pages/debug/EntrypointsPage'
import { RequireAuth } from './router/RequireAuth'
import { RequireAdmin } from './router/RequireAdmin'
import { RequireOps } from './router/RequireOps'
import { RequireTenantUser } from './router/RequireTenantUser'
import { SensitiveCooccurrencePage } from './ui/pages/admin-sensitive/SensitiveCooccurrencePage'
import { SensitiveListGroupsPage } from './ui/pages/admin-sensitive/SensitiveListGroupsPage'
import { SensitiveListItemsPage } from './ui/pages/admin-sensitive/SensitiveListItemsPage'
import { SensitiveReleasesPage } from './ui/pages/admin-sensitive/SensitiveReleasesPage'
import { SensitiveEntitiesPage } from './ui/pages/admin-sensitive/SensitiveEntitiesPage'
import { SensitivePendingPage } from './ui/pages/admin-sensitive/SensitivePendingPage'
import { SensitiveThemesPage } from './ui/pages/admin-sensitive/SensitiveThemesPage'
import { SensitiveTermsLibraryPage } from './ui/pages/admin-sensitive/SensitiveTermsLibraryPage'
import { MachineScanTesterPage } from './ui/pages/admin-sensitive/MachineScanTesterPage'
import { RuleListPage } from './ui/pages/admin-sensitive/RuleListPage'
import { RuleDetailPage } from './ui/pages/admin-sensitive/RuleDetailPage'
import { PublishCenterPage } from './ui/pages/admin-sensitive/PublishCenterPage'
import { TaxonomyPage } from './ui/pages/admin-sensitive/TaxonomyPage'
import { OpsRiskCooccurrencePage } from './ui/pages/ops-risk-factors/OpsRiskCooccurrencePage'
import { OpsRiskEntitiesPage } from './ui/pages/ops-risk-factors/OpsRiskEntitiesPage'
import { OpsRiskListGroupsPage } from './ui/pages/ops-risk-factors/OpsRiskListGroupsPage'
import { OpsRiskReleasesPage } from './ui/pages/ops-risk-factors/OpsRiskReleasesPage'
import { OpsRiskScanTesterPage } from './ui/pages/ops-risk-factors/OpsRiskScanTesterPage'
import { OpsRiskTermsLibraryPage } from './ui/pages/ops-risk-factors/OpsRiskTermsLibraryPage'
import { OpsRiskThemesPage } from './ui/pages/ops-risk-factors/OpsRiskThemesPage'
import { isAssessmentEnabled, isDevLikeEnv, notifyAssessmentDisabled } from './utils/assessmentFlag'

function LegacyReviewRedirect() {
  const { taskId } = useParams()
  return <Navigate to={`/app/review/${taskId}`} replace />
}

function AssessmentRouteGuard({ children }: { children: React.ReactElement }) {
  if (isAssessmentEnabled()) return children
  notifyAssessmentDisabled()
  return <Navigate to="/app/order/pending" replace />
}

function DevOnlyGuard({ children }: { children: React.ReactElement }) {
  if (isDevLikeEnv()) return children
  return <Navigate to="/app/order/pending" replace />
}

export function AppRouter() {
  const pendingToolsEnabled = String(import.meta.env.VITE_FEATURE_PENDING_TOOLS || 'false').toLowerCase() === 'true'
  return (
    <Routes>
      {/* public */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/m/upload" element={<MobileUploadPage />} />

      {/* protected */}
      <Route element={<RequireAuth />}>
        <Route element={<RequireTenantUser />}>
          <Route path="/app" element={<TenantLayout />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="order" element={<Navigate to="order/pending" replace />} />
            <Route path="order/new" element={<NewTaskPage />} />
            <Route path="order/pending" element={<PendingOrderPage />} />
            <Route path="order/done" element={<DoneOrderPage />} />
            <Route path="physical" element={<PhysicalPage />} />
            <Route path="review/:taskId" element={<ReviewPage />} />
            <Route
              path="review/tasks/:taskId/assessment"
              element={
                <AssessmentRouteGuard>
                  <NewReviewPage />
                </AssessmentRouteGuard>
              }
            />
            <Route path="review/tasks/:taskId/new" element={<Navigate to="../assessment" replace />} />
            <Route path="review/tasks/:taskId/v2" element={<Navigate to="../assessment" replace />} />
            <Route
              path="review/assessment-playground"
              element={
                <DevOnlyGuard>
                  <AssessmentPlaygroundPage />
                </DevOnlyGuard>
              }
            />
            <Route
              path="debug/entrypoints"
              element={
                <DevOnlyGuard>
                  <EntrypointsPage />
                </DevOnlyGuard>
              }
            />
            <Route
              path="admin/sensitive/lists/groups"
              element={
                <RequireAdmin>
                  <SensitiveListGroupsPage />
                </RequireAdmin>
              }
            />
            <Route path="admin/sensitive/lists" element={<Navigate to="lists/groups" replace />} />
            <Route
              path="admin/sensitive/lists/items"
              element={
                <RequireAdmin>
                  <SensitiveListItemsPage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/sensitive/entities"
              element={
                <RequireAdmin>
                  <SensitiveEntitiesPage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/sensitive/themes"
              element={
                <RequireAdmin>
                  <SensitiveThemesPage />
                </RequireAdmin>
              }
            />
            {pendingToolsEnabled && (
              <Route
                path="admin/sensitive/pending"
                element={
                  <RequireAdmin>
                    <SensitivePendingPage />
                  </RequireAdmin>
                }
              />
            )}
            <Route
              path="admin/sensitive/terms"
              element={
                <RequireAdmin>
                  <SensitiveTermsLibraryPage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/sensitive/cooccurrence"
              element={
                <RequireAdmin>
                  <SensitiveCooccurrencePage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/sensitive/releases"
              element={
                <RequireAdmin>
                  <SensitiveReleasesPage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/sensitive/tester"
              element={
                <RequireAdmin>
                  <MachineScanTesterPage />
                </RequireAdmin>
              }
            />

            <Route
              path="admin/sensitive/taxonomy"
              element={
                <RequireAdmin>
                  <TaxonomyPage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/sensitive/publish-center"
              element={
                <RequireAdmin>
                  <PublishCenterPage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/sensitive/rules"
              element={
                <RequireAdmin>
                  <RuleListPage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/sensitive/rules/:ruleId"
              element={
                <RequireAdmin>
                  <RuleDetailPage />
                </RequireAdmin>
              }
            />
            <Route path="account" element={<AccountManagementPage />} />
            {BookMetadataPluginRoutes()}
          </Route>
        </Route>

        <Route path="/ops" element={<RequireOps />}>
          <Route element={<OpsLayout />}>
            <Route index element={<Navigate to="book-metadata" replace />} />
            <Route path="users" element={<AdminUsersPage />} />
            <Route path="service-center/*" element={<Navigate to="users" replace />} />
            <Route path="config-center" element={<ConfigCenterPage />} />
            <Route path="book-metadata" element={<PlatformMasterDataPage />} />
            <Route path="extensions" element={<ExtensionsPanelPage />} />
            <Route path="risk-factors" element={<Navigate to="risk-factors/terms" replace />} />
            <Route path="risk-factors/terms" element={<OpsRiskTermsLibraryPage />} />
            <Route path="risk-factors/cooccurrence" element={<OpsRiskCooccurrencePage />} />
            <Route path="risk-factors/lists" element={<OpsRiskListGroupsPage />} />
            <Route path="risk-factors/entities" element={<OpsRiskEntitiesPage />} />
            <Route path="risk-factors/themes" element={<OpsRiskThemesPage />} />
            <Route path="risk-factors/releases" element={<OpsRiskReleasesPage />} />
            <Route path="risk-factors/tester" element={<OpsRiskScanTesterPage />} />
          </Route>
        </Route>

        <Route path="/" element={<Navigate to="/app/dashboard" replace />} />
        <Route path="/dashboard" element={<Navigate to="/app/dashboard" replace />} />
        <Route path="/order" element={<Navigate to="/app/order/pending" replace />} />
        <Route path="/physical" element={<Navigate to="/app/physical" replace />} />
        <Route path="/review/:taskId" element={<LegacyReviewRedirect />} />
        <Route path="/account" element={<Navigate to="/app/account" replace />} />
      </Route>

      <Route path="*" element={<Navigate to="/app/order/pending" replace />} />
    </Routes>
  )
}
