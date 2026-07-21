import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Clock,
  FileText,
  Receipt,
  CreditCard,
  DollarSign,
  Banknote,
  FolderOpen,
  Settings,
  ChevronRight,
  X,
  Shield,
  Plane,
  Building,
  Settings2,
  Mail
} from 'lucide-react';
import { useRoleAccess } from './RoleBasedRoute';
import { useProject } from '../context/ProjectContext';
import logoImage from '../assets/logo.png';

interface NavigationItem {
  name: string;
  href: string;
  icon: any;
  roles: readonly string[];
  subItems?: {
    name: string;
    href: string;
    icon: any;
  }[];
}

const allNavigation: NavigationItem[] = [
  {
    name: 'Super Admin',
    href: '/super-admin/dashboard',
    icon: Settings,
    roles: ['super_admin'] as const,
    subItems: [
      {
        name: 'Dashboard',
        href: '/super-admin/dashboard',
        icon: LayoutDashboard,
      },
      {
        name: 'Projects',
        href: '/super-admin/projects',
        icon: Building,
      },
      {
        name: 'Subscriptions',
        href: '/super-admin/subscriptions',
        icon: CreditCard,
      },
      {
        name: 'Plan Tiers',
        href: '/super-admin/tiers',
        icon: Settings2,
      },
      {
        name: 'Email Templates',
        href: '/super-admin/email-templates',
        icon: Mail,
      },
      {
        name: 'Invoicing',
        href: '/super-admin/invoicing',
        icon: Receipt,
      },
      {
        name: 'Reports',
        href: '/super-admin/reports',
        icon: FileText,
      }
    ]
  },
  {
    name: 'Dashboard',
    href: '/dashboard',
    icon: LayoutDashboard,
    roles: ['admin'] as const
  },
  {
    name: 'Consultants',
    href: '/consultants',
    icon: Users,
    roles: ['admin', 'hr'] as const
  },
  {
    name: 'Timesheets',
    href: '/timesheets',
    icon: Clock,
    roles: ['admin', 'accountant'] as const
  },
  {
    name: 'Invoice Generation',
    href: '/invoices/generate',
    icon: FileText,
    roles: ['admin', 'accountant'] as const
  },
  {
    name: 'Invoice Log',
    href: '/invoices/log',
    icon: Receipt,
    roles: ['admin', 'accountant'] as const
  },
  {
    name: 'Advances',
    href: '/advances',
    icon: CreditCard,
    roles: ['admin', 'accountant'] as const
  },
  {
    name: 'Consultant Payments',
    href: '/payments/consultants',
    icon: DollarSign,
    roles: ['admin', 'accountant'] as const
  },
  {
    name: 'Employee Transaction',
    href: '/salaries',
    icon: Banknote,
    roles: ['admin', 'accountant'] as const
  },
  {
    name: 'Green Card Tracking',
    href: '/tracking/green-card',
    icon: Shield,
    roles: ['admin', 'immigration_manager'] as const
  },
  {
    name: 'H1B Tracking',
    href: '/tracking/h1b',
    icon: Plane,
    roles: ['admin', 'immigration_manager'] as const
  },
  {
    name: 'File Sections',
    href: '/files',
    icon: FolderOpen,
    roles: ['admin'] as const
  },
  {
    name: 'Settings',
    href: '/settings',
    icon: Settings,
    roles: ['admin'] as const
  },
];

interface SidebarProps {
  onClose?: () => void;
}

export default function Sidebar({ onClose }: SidebarProps) {
  const location = useLocation();
  const { canAccess, isSuperAdmin } = useRoleAccess();
  const { currentProject, availableProjects, setCurrentProject } = useProject();
  const [superAdminExpanded, setSuperAdminExpanded] = useState(true);

  // Filter navigation items based on user role
  // For superadmin users, only show the Super Admin navigation item
  const navigation = isSuperAdmin
    ? allNavigation.filter(item => item.roles.includes('super_admin' as any))
    : allNavigation.filter(item => canAccess(item.roles as any));

  const handleNavClick = () => {
    // Close sidebar on mobile when navigation item is clicked
    if (onClose) {
      onClose();
    }
  };

  return (
    <div className="flex flex-col w-64 bg-gray-50 h-full shadow-lg">
      {/* Header with close button for mobile */}
      <div className="flex items-center justify-center h-18 bg-white px-4 relative">
        {/* Centered logo */}
        <div className="h-20 w-32 bg-white flex items-center justify-center p-">
          <img
            src={logoImage}
            alt="PayPilot Logo"
            className="h-full w-full object-contain"
          />
        </div>

        {/* Close button - positioned absolutely in top right for mobile */}
        <button
          onClick={onClose}
          className="md:hidden absolute top-3 right-3 p-2 rounded-lg hover:bg-gray-100 transition-colors text-gray-600"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Project Selector - Hidden for SuperAdmin users */}
      {!isSuperAdmin && availableProjects.length > 1 && (
        <div className="px-4 py-3 border-b border-gray-200">
          <label className="block text-xs font-medium text-gray-500 mb-2">
            Current Project
          </label>
          <select
            value={currentProject?.id || ''}
            onChange={(e) => {
              const selectedProject = availableProjects.find(p => p.id === e.target.value);
              if (selectedProject) {
                setCurrentProject(selectedProject);
              }
            }}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            {availableProjects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.display_name}
              </option>
            ))}
          </select>
        </div>
      )}

      <nav className="flex-1 px-4 py-6 space-y-2 overflow-y-auto">
        {navigation.map((item) => {
          const isActive = location.pathname === item.href;
          const hasSubItems = item.subItems && item.subItems.length > 0;

          return (
            <div key={item.name}>
              {hasSubItems ? (
                // Super Admin with submenu
                <div>
                  <button
                    onClick={() => setSuperAdminExpanded(!superAdminExpanded)}
                    className={`w-full group flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-md'
                        : 'text-gray-700 hover:text-gray-900 hover:bg-gray-200'
                    }`}
                  >
                    <item.icon className="mr-3 h-5 w-5 flex-shrink-0" />
                    {item.name}
                    <ChevronRight className={`ml-auto h-4 w-4 transition-transform ${
                      superAdminExpanded ? 'rotate-90' : ''
                    }`} />
                  </button>

                  {/* Submenu items */}
                  {superAdminExpanded && item.subItems && (
                    <div className="ml-6 mt-2 space-y-1">
                      {item.subItems.map((subItem) => {
                        const subIsActive = location.pathname === subItem.href;
                        return (
                          <NavLink
                            key={subItem.name}
                            to={subItem.href}
                            onClick={handleNavClick}
                            className={`group flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                              subIsActive
                                ? 'bg-blue-600 text-white shadow-md'
                                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                            }`}
                          >
                            <subItem.icon className="mr-3 h-4 w-4 flex-shrink-0" />
                            {subItem.name}
                          </NavLink>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                // Regular navigation item
                <NavLink
                  to={item.href}
                  onClick={handleNavClick}
                  className={`group flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-md'
                      : 'text-gray-700 hover:text-gray-900 hover:bg-gray-200'
                  }`}
                >
                  <item.icon className="mr-3 h-5 w-5 flex-shrink-0" />
                  {item.name}
                  {isActive && <ChevronRight className="ml-auto h-4 w-4" />}
                </NavLink>
              )}
            </div>
          );
        })}
      </nav>
    </div>
  );
}