import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import SuperAdminLoginPage from './pages/SuperAdminLoginPage';
import AcceptInvitation from './pages/AcceptInvitation';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Consultants from './pages/Consultants';
import Timesheets from './pages/Timesheets';
import InvoiceGeneration from './pages/InvoiceGeneration';
import InvoiceLog from './pages/InvoiceLog';
import Advances from './pages/Advances';
import ConsultantPayments from './pages/ConsultantPayments';
import EmployeeSalaries from './pages/EmployeeSalaries';
import FileSections from './pages/FileSections';
import Settings from './pages/Settings';
import GreenCardTracking from './pages/GreenCardTracking';
import H1BTracking from './pages/H1BTracking';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProjectProvider } from './context/ProjectContext';
import { CurrencyProvider } from './context/CurrencyContext';
import RoleBasedRoute from './components/RoleBasedRoute';
import SuperAdminRoute, { BlockSuperAdminRoute } from './components/SuperAdminRoute';
import ToastContainer from './components/ToastContainer';
// SuperAdmin Pages
import SuperAdminDashboard from './pages/SuperAdminDashboard';
import SuperAdminProjects from './pages/SuperAdminProjects';
import SuperAdminSubscriptions from './pages/SuperAdminSubscriptions';
import SuperAdminPlanTiers from './pages/SuperAdminPlanTiers';
import SuperAdminEmailTemplates from './pages/SuperAdminEmailTemplates';
import SuperAdminInvoicing from './pages/SuperAdminInvoicing';
import SuperAdminReports from './pages/SuperAdminReports';

import { useToast } from './hooks/useToast';

import ErrorBoundary from './components/ErrorBoundary';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-600">Loading...</div>
      </div>
    );
  }

  return isAuthenticated ? <>{children}</> : <Navigate to="/login" />;
}

// Component to handle the root route with role-based logic
function RootRoute() {
  const { currentUser, loading } = useAuth();

  // Show loading state to prevent premature redirects
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-600">Loading...</div>
      </div>
    );
  }

  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  // Redirect users to their appropriate default pages based on role
  switch (currentUser.role) {
    case 'super_admin':
      return <Navigate to="/super-admin/dashboard" replace />;
    case 'admin':
      return <Navigate to="/dashboard" replace />;
    case 'hr':
      return <Navigate to="/consultants" replace />;
    case 'accountant':
      return <Navigate to="/timesheets" replace />;
    case 'immigration_manager':
      return <Navigate to="/tracking/green-card" replace />;
    default:
      return <Navigate to="/login" replace />;
  }
}

function AppWithToast() {
  const { toasts, removeToast } = useToast();
  const { loading } = useAuth();

  // Show loading screen until authentication is fully restored
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <div className="text-gray-600">Loading...</div>
        </div>
      </div>
    );
  }

  return (
    <>
      <Router>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/login/superadmin" element={<SuperAdminLoginPage />} />
          <Route path="/accept-invitation" element={<AcceptInvitation />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/" element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }>
            <Route index element={<RootRoute />} />

            {/* SuperAdmin Routes */}
            <Route path="super-admin" element={
              <SuperAdminRoute showUnauthorized>
                <Navigate to="/super-admin/dashboard" replace />
              </SuperAdminRoute>
            } />
            <Route path="super-admin/dashboard" element={
              <SuperAdminRoute showUnauthorized>
                <SuperAdminDashboard />
              </SuperAdminRoute>
            } />
            <Route path="super-admin/projects" element={
              <SuperAdminRoute showUnauthorized>
                <SuperAdminProjects />
              </SuperAdminRoute>
            } />
            <Route path="super-admin/subscriptions" element={
              <SuperAdminRoute showUnauthorized>
                <SuperAdminSubscriptions />
              </SuperAdminRoute>
            } />
            <Route path="super-admin/tiers" element={
              <SuperAdminRoute showUnauthorized>
                <SuperAdminPlanTiers />
              </SuperAdminRoute>
            } />
            <Route path="super-admin/email-templates" element={
              <SuperAdminRoute showUnauthorized>
                <SuperAdminEmailTemplates />
              </SuperAdminRoute>
            } />
            <Route path="super-admin/invoicing" element={
              <SuperAdminRoute showUnauthorized>
                <SuperAdminInvoicing />
              </SuperAdminRoute>
            } />
            <Route path="super-admin/reports" element={
              <SuperAdminRoute showUnauthorized>
                <SuperAdminReports />
              </SuperAdminRoute>
            } />

            {/* Admin Routes */}
            <Route path="dashboard" element={
              <BlockSuperAdminRoute>
                <RoleBasedRoute allowedRoles={['admin']} showUnauthorized>
                  <Dashboard />
                </RoleBasedRoute>
              </BlockSuperAdminRoute>
            } />
            <Route path="consultants" element={
              <BlockSuperAdminRoute>
                <RoleBasedRoute allowedRoles={['admin', 'hr']} showUnauthorized>
                  <Consultants />
                </RoleBasedRoute>
              </BlockSuperAdminRoute>
            } />
            <Route path="timesheets" element={
              <BlockSuperAdminRoute>
                <RoleBasedRoute allowedRoles={['admin', 'accountant']} showUnauthorized>
                  <Timesheets />
                </RoleBasedRoute>
              </BlockSuperAdminRoute>
            } />
            <Route path="invoices/generate" element={
              <BlockSuperAdminRoute>
                <RoleBasedRoute allowedRoles={['admin', 'accountant']} showUnauthorized>
                  <InvoiceGeneration />
                </RoleBasedRoute>
              </BlockSuperAdminRoute>
            } />
            <Route path="invoices/log" element={
              <BlockSuperAdminRoute>
                <RoleBasedRoute allowedRoles={['admin', 'accountant']} showUnauthorized>
                  <InvoiceLog />
                </RoleBasedRoute>
              </BlockSuperAdminRoute>
            } />
            <Route path="advances" element={
              <BlockSuperAdminRoute>
                <RoleBasedRoute allowedRoles={['admin', 'accountant']} showUnauthorized>
                  <Advances />
                </RoleBasedRoute>
              </BlockSuperAdminRoute>
            } />
            <Route path="payments/consultants" element={
              <BlockSuperAdminRoute>
                <RoleBasedRoute allowedRoles={['admin', 'accountant']} showUnauthorized>
                  <ConsultantPayments />
                </RoleBasedRoute>
              </BlockSuperAdminRoute>
            } />
            <Route path="salaries" element={
              <BlockSuperAdminRoute>
                <RoleBasedRoute allowedRoles={['admin', 'accountant']} showUnauthorized>
                  <EmployeeSalaries />
                </RoleBasedRoute>
              </BlockSuperAdminRoute>
            } />
            <Route path="tracking/green-card" element={
              <BlockSuperAdminRoute>
                <RoleBasedRoute allowedRoles={['admin', 'immigration_manager']} showUnauthorized>
                  <GreenCardTracking />
                </RoleBasedRoute>
              </BlockSuperAdminRoute>
            } />
            <Route path="tracking/h1b" element={
              <BlockSuperAdminRoute>
                <RoleBasedRoute allowedRoles={['admin', 'immigration_manager']} showUnauthorized>
                  <H1BTracking />
                </RoleBasedRoute>
              </BlockSuperAdminRoute>
            } />
            <Route path="files" element={
              <BlockSuperAdminRoute>
                <RoleBasedRoute allowedRoles={['admin']} showUnauthorized>
                  <FileSections />
                </RoleBasedRoute>
              </BlockSuperAdminRoute>
            } />

            <Route path="settings" element={
              <BlockSuperAdminRoute>
                <RoleBasedRoute allowedRoles={['admin']} showUnauthorized>
                  <Settings />
                </RoleBasedRoute>
              </BlockSuperAdminRoute>
            } />

          </Route>
        </Routes>
      </Router>
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ProjectProvider>
          <CurrencyProvider>
            <AppWithToast />
          </CurrencyProvider>
        </ProjectProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;