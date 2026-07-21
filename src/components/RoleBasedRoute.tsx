import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AlertTriangle } from 'lucide-react';

interface RoleBasedRouteProps {
  children: React.ReactNode;
  allowedRoles: ('super_admin' | 'admin' | 'hr' | 'accountant' | 'immigration_manager')[];
  fallbackPath?: string;
  showUnauthorized?: boolean;
}

export default function RoleBasedRoute({
  children,
  allowedRoles,
  fallbackPath = '/',
  showUnauthorized = false
}: RoleBasedRouteProps) {
  const { isAuthenticated, canAccess, loading, currentUser } = useAuth();

  // Show loading state - this includes when currentUser is not yet loaded
  if (loading || !currentUser) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-600">Loading...</div>
      </div>
    );
  }

  // Redirect to login if not authenticated
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // Check if user has required role
  if (!canAccess(allowedRoles)) {
    if (showUnauthorized) {
      return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-8 text-center">
            <div className="mx-auto h-16 w-16 bg-red-100 rounded-full flex items-center justify-center mb-4">
              <AlertTriangle className="h-8 w-8 text-red-600" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h2>
            <p className="text-gray-600 mb-4">
              You don't have permission to access this page.
            </p>
            <p className="text-sm text-gray-500 mb-6">
              Your role: <span className="font-medium capitalize">{currentUser?.role}</span><br />
              Required roles: <span className="font-medium">{allowedRoles.join(', ')}</span>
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

    // Role-based fallback: redirect to user's appropriate default page instead of root
    const getRoleBasedFallback = () => {
      switch (currentUser?.role) {
        case 'super_admin':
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

// Higher-order component for role-based access
export function withRoleAccess<P extends object>(
  Component: React.ComponentType<P>,
  allowedRoles: ('super_admin' | 'admin' | 'hr' | 'accountant' | 'immigration_manager')[],
  options?: {
    fallbackPath?: string;
    showUnauthorized?: boolean;
  }
) {
  return function RoleProtectedComponent(props: P) {
    return (
      <RoleBasedRoute 
        allowedRoles={allowedRoles}
        fallbackPath={options?.fallbackPath}
        showUnauthorized={options?.showUnauthorized}
      >
        <Component {...props} />
      </RoleBasedRoute>
    );
  };
}

// Hook for conditional rendering based on roles
export function useRoleAccess() {
  const { canAccess, hasRole, hasAnyRole, userRole, currentUser } = useAuth();

  return {
    canAccess,
    hasRole,
    hasAnyRole,
    userRole,
    currentUser,
    isSuperAdmin: hasRole('super_admin'),
    isAdmin: hasRole('admin'),
    isHR: hasRole('hr'),
    isAccountant: hasRole('accountant'),
    isImmigrationManager: hasRole('immigration_manager'),
    canAccessConsultants: hasAnyRole(['super_admin', 'admin', 'hr']),
    canAccessFinancials: hasAnyRole(['super_admin', 'admin', 'accountant']),
    canAccessTracking: hasAnyRole(['super_admin', 'admin', 'immigration_manager']),
    canAccessUserManagement: hasAnyRole(['super_admin', 'admin']),
    canAccessProjectManagement: hasRole('super_admin')
  };
}
