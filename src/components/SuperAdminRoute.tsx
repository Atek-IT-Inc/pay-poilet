import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Shield, AlertTriangle } from 'lucide-react';

interface SuperAdminRouteProps {
  children: React.ReactNode;
  fallbackPath?: string;
  showUnauthorized?: boolean;
}

export default function SuperAdminRoute({
  children,
  fallbackPath = '/login/superadmin',
  showUnauthorized = false
}: SuperAdminRouteProps) {
  const { isAuthenticated, currentUser, loading } = useAuth();

  // Show loading state while checking authentication
  if (loading || !currentUser) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-600">Loading...</div>
      </div>
    );
  }

  // Redirect to superadmin login if not authenticated
  if (!isAuthenticated) {
    return <Navigate to="/login/superadmin" replace />;
  }

  // Check if user is superadmin
  if (currentUser.role !== 'super_admin') {
    if (showUnauthorized) {
      return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-8 text-center">
            <div className="mx-auto flex items-center justify-center h-16 w-16 rounded-full bg-red-100 mb-6">
              <AlertTriangle className="h-8 w-8 text-red-600" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-4">Access Denied</h2>
            <p className="text-gray-600 mb-6">
              This area is restricted to SuperAdmin users only. You do not have the required permissions to access this resource.
            </p>
            <p className="text-sm text-gray-500 mb-6">
              Current role: <span className="font-medium">{currentUser.role}</span><br />
              Required role: <span className="font-medium">super_admin</span>
            </p>
            <button
              onClick={() => window.history.back()}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
            >
              Go Back
            </button>
          </div>
        </div>
      );
    }

    // Redirect non-superadmin users to their appropriate default page
    const getRoleBasedFallback = () => {
      switch (currentUser?.role) {
        case 'admin':
          return '/dashboard';
        case 'hr':
          return '/consultants';
        case 'accountant':
          return '/timesheets';
        case 'immigration_manager':
          return '/tracking/green-card';
        default:
          return '/login';
      }
    };

    return <Navigate to={getRoleBasedFallback()} replace />;
  }

  return <>{children}</>;
}

// Component to block superadmin users from accessing regular routes
export function BlockSuperAdminRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, currentUser, loading } = useAuth();

  // Show loading state while checking authentication
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-600">Loading...</div>
      </div>
    );
  }

  // If not authenticated, allow access (will be handled by other route guards)
  if (!isAuthenticated || !currentUser) {
    return <>{children}</>;
  }

  // Block superadmin users from accessing regular routes
  if (currentUser.role === 'super_admin') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-8 text-center">
          <div className="mx-auto flex items-center justify-center h-16 w-16 rounded-full bg-yellow-100 mb-6">
            <Shield className="h-8 w-8 text-yellow-600" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Access Restricted</h2>
          <p className="text-gray-600 mb-6">
            As a SuperAdmin, you can only access the SuperAdmin dashboard for system administration tasks.
          </p>
          <p className="text-sm text-gray-500 mb-6">
            SuperAdmin users are restricted from accessing project-specific functionality to maintain system security and separation of concerns.
          </p>
          <button
            onClick={() => window.location.href = '/super-admin'}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
          >
            Go to SuperAdmin Dashboard
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
