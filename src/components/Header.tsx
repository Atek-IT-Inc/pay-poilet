import React from 'react';
import { LogOut, Menu } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useProject } from '../context/ProjectContext';
import { useLocation } from 'react-router-dom';

interface HeaderProps {
  onToggleSidebar?: () => void;
  showMenuButton?: boolean;
}

export default function Header({ onToggleSidebar, showMenuButton }: HeaderProps) {
  const { user, logout, currentUser } = useAuth();
  const { currentProject, isSuperAdmin } = useProject();
  const location = useLocation();

  // Define page titles based on routes
  const getPageTitle = () => {
    const path = location.pathname;
    switch (path) {
      case '/':
      case '/dashboard':
        return 'Dashboard Overview';
      case '/super-admin':
        return 'PayPilot Super Admin';
      case '/test-multi-tenant':
        return 'Multi-Tenant System Test';
      case '/consultants':
        return 'Consultant Register';
      case '/timesheets':
        return 'Timesheet Entry';
      case '/invoices/generate':
        return 'Invoice Generation';
      case '/invoices/log':
        return 'Invoice Log';
      case '/advances':
        return 'Advances';
      case '/payments/consultants':
        return 'Consultant Payouts';
      case '/salaries':
        return 'Employee Transaction';
      case '/tracking/green-card':
        return 'Green Card Tracking';
      case '/tracking/h1b':
        return 'H1B Visa Tracking';
      case '/settings':
        return 'Settings';
      default:
        return 'Dashboard';
    }
  };

  const getPageDescription = () => {
    const path = location.pathname;
    switch (path) {
      case '/':
      case '/dashboard':
        return 'Monitor your consultants, invoices, payouts, and advances';
      case '/consultants':
        return 'Manage your consultant database';
      case '/timesheets':
        return 'Track consultant hours and project costs';
      case '/invoices/generate':
        return 'Create and manage invoices';
      case '/invoices/log':
        return 'View and track invoice history';
      case '/advances':
        return 'Manage consultant and employee advances';
      case '/payments/consultants':
        return 'Manage consultant payments and currency conversions';
      case '/salaries':
        return 'Manage employee salary payments';
      case '/tracking/green-card':
        return 'Track green card process status and timeline for consultants';
      case '/tracking/h1b':
        return 'Track H1B petition status and timeline for consultants';
      case '/settings':
        return 'Configure system settings';
      default:
        return `Welcome back, ${currentUser?.full_name || user?.email}`;
    }
  };

  return (
    <header className="bg-white border-b border-gray-200 px-4 md:px-6 py-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center">
          {/* Hamburger menu button for mobile */}
          {showMenuButton && (
            <button
              onClick={onToggleSidebar}
              className="mr-4 p-2 rounded-lg hover:bg-gray-100 transition-colors md:hidden"
              aria-label="Toggle sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}

          <div>
            {/* Show header for all pages */}
            <>
              <h1 className="text-xl md:text-2xl font-semibold text-gray-900">{getPageTitle()}</h1>
              <p className="text-sm md:text-base text-gray-600">
                {getPageDescription()}
              </p>
            </>
            {/* Show user role badge in top right for dashboard */}
            {currentUser?.role && location.pathname === '/' && (
              <div className="flex items-center">
                <span className="px-2 py-1 text-xs bg-blue-100 text-blue-800 rounded-full capitalize">
                  {currentUser.role}
                </span>
              </div>
            )}
          </div>
        </div>
        
        <div className="flex items-center space-x-2 md:space-x-4">
          {/* Date display for dashboard */}
          {location.pathname === '/' && (
            <div className="text-right hidden md:block mr-4">
              <p className="text-sm text-gray-600">
                {new Date().toLocaleDateString('en-US', {
                  weekday: 'long',
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric'
                })}
              </p>
            </div>
          )}



          <div className="flex items-center space-x-2 md:space-x-3">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-medium text-gray-900">{currentUser?.full_name || user?.email}</p>
              <p className="text-xs text-gray-500">
                {isSuperAdmin ? 'Super Admin' : currentProject?.display_name || 'No Project'}
              </p>
            </div>
            <div className="h-8 w-8 rounded-full bg-blue-600 flex items-center justify-center">
              <span className="text-white text-sm font-medium">
                {(currentUser?.full_name || user?.email)?.charAt(0)}
              </span>
            </div>
            <button
              onClick={logout}
              className="p-2 text-gray-400 hover:text-gray-600 transition-colors"
              title="Logout"
            >
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}