import React, { useState, useEffect } from 'react';
import { Plus, Edit, Trash2, Eye, EyeOff, UserCheck, UserX, Search, Key } from 'lucide-react';
import { userService } from '../services/userService';
import { userLimitService } from '../services/userLimitService';
import { useProject } from '../context/ProjectContext';
import { useAuth } from '../context/AuthContext';
import PasswordResetModal from './PasswordResetModal';

import UserDeletionModal from './UserDeletionModal';
import type { UserWithoutPassword, CreateUserData } from '../types/database';

interface UserFormData {
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
  full_name: string;
  role: 'hr' | 'accountant' | 'immigration_manager'; // Removed 'admin' - only Super Admin can create admins
  is_active: boolean;
}

export default function UserManagement() {
  const { currentProject, isSuperAdmin } = useProject();
  const { currentUser } = useAuth();
  const [users, setUsers] = useState<UserWithoutPassword[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState<UserWithoutPassword | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showPasswordReset, setShowPasswordReset] = useState(false);
  const [selectedUserForReset, setSelectedUserForReset] = useState<UserWithoutPassword | null>(null);
  const [showUserDeletion, setShowUserDeletion] = useState(false);
  const [selectedUserForDeletion, setSelectedUserForDeletion] = useState<UserWithoutPassword | null>(null);
  const [formData, setFormData] = useState<UserFormData>({
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
    full_name: '',
    role: 'hr',
    is_active: true
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
      setLoading(true);
      // For non-super-admin users, filter by current project
      const projectId = isSuperAdmin ? undefined : currentProject?.id;
      const data = await userService.getAll(projectId);
      setUsers(data);
    } catch (error) {
      // Error loading users
    } finally {
      setLoading(false);
    }
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (!formData.username.trim()) {
      errors.username = 'Username is required';
    }

    if (!formData.email.trim()) {
      errors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      errors.email = 'Invalid email format';
    }

    if (!editingUser) {
      if (!formData.password) {
        errors.password = 'Password is required';
      } else if (formData.password.length < 8) {
        errors.password = 'Password must be at least 8 characters';
      }

      if (formData.password !== formData.confirmPassword) {
        errors.confirmPassword = 'Passwords do not match';
      }
    }

    if (!formData.full_name.trim()) {
      errors.full_name = 'Full name is required';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) return;

    if (!currentProject) {
      setFormErrors({ submit: 'No project selected. Please select a project first.' });
      return;
    }

    try {
      if (editingUser) {
        // Update user
        const { password, confirmPassword, ...updateData } = formData;
        await userService.update(editingUser.id, updateData);
      } else {
        // Validate user limits before creation (only for new users)
        const validation = await userLimitService.validateUserCreation(
          currentProject.id,
          formData.role as any
        );

        if (!validation.allowed) {
          setFormErrors({
            submit: validation.reason || 'Cannot create user due to project limits.'
          });
          return;
        }

        // Create new user with project_id
        const { confirmPassword, ...createData } = formData;
        const createDataWithProject: CreateUserData = {
          ...createData,
          project_id: currentProject.id
        };
        await userService.create(createDataWithProject);
      }

      await loadUsers();
      resetForm();
    } catch (error) {
      // Error saving user

      // Parse different types of errors
      let errorMessage = 'Failed to save user. Please try again.';

      if (error.message) {
        // Check for specific database limit errors
        if (error.message.includes('Maximum employee limit reached') ||
            error.message.includes('Maximum consultant limit reached') ||
            error.message.includes('Maximum limit reached')) {
          errorMessage = 'Maximum user limit for this project has been reached. Please contact your Super Admin to increase the limit.';
        }
        // Check for database constraint errors (P0001 is the error code for RAISE EXCEPTION)
        else if (error.code === 'P0001' || error.message.includes('Cannot create user')) {
          if (error.message.includes('Maximum employee limit reached') || error.message.includes('Maximum consultant limit reached')) {
            errorMessage = 'Maximum user limit for this project has been reached. Please contact your Super Admin to increase the limit.';
          } else {
            errorMessage = error.message;
          }
        }
        // Check for duplicate email/username errors
        else if (error.message.includes('duplicate') || error.message.includes('already exists')) {
          errorMessage = 'A user with this email or username already exists. Please use different credentials.';
        }
        // Check for validation errors
        else if (error.message.includes('validation') || error.message.includes('invalid')) {
          errorMessage = error.message;
        }
      }

      setFormErrors({ submit: errorMessage });
    }
  };

  const resetForm = () => {
    setFormData({
      username: '',
      email: '',
      password: '',
      confirmPassword: '',
      full_name: '',
      role: 'hr',
      is_active: true
    });
    setFormErrors({});
    setShowForm(false);
    setEditingUser(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const handleEdit = (user: UserWithoutPassword) => {
    setEditingUser(user);
    setFormData({
      username: user.username,
      email: user.email,
      password: '',
      confirmPassword: '',
      full_name: user.full_name,
      role: user.role,
      is_active: user.is_active
    });
    setShowForm(true);
  };

  const handleToggleStatus = async (user: UserWithoutPassword) => {
    try {
      if (user.is_active) {
        await userService.deactivate(user.id);
      } else {
        await userService.activate(user.id);
      }
      await loadUsers();
    } catch (error) {
      // Error toggling user status
    }
  };

  const handlePasswordReset = (user: UserWithoutPassword) => {
    setSelectedUserForReset(user);
    setShowPasswordReset(true);
  };

  const handlePasswordResetSuccess = () => {
    // Password reset completed successfully
  };

  const handleDeleteUser = (user: UserWithoutPassword) => {
    setSelectedUserForDeletion(user);
    setShowUserDeletion(true);
  };

  const handleUserDeleted = () => {
    setShowUserDeletion(false);
    setSelectedUserForDeletion(null);
    loadUsers(); // Reload users to reflect deletion
  };

  const canDeleteUser = (user: UserWithoutPassword): boolean => {
    if (!currentUser || !currentProject) return false;

    // Super admin can delete anyone
    if (currentUser.role === 'super_admin') return true;

    // Project admin can delete users in their project
    if (currentUser.role === 'admin' && currentUser.project_id === currentProject.id) {
      return true;
    }

    return false;
  };

  // Filter users based on search and filters
  const filteredUsers = users.filter(user => {
    const matchesSearch = user.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         user.username.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesRole = !roleFilter || user.role === roleFilter;
    const matchesStatus = !statusFilter || 
                         (statusFilter === 'active' && user.is_active) ||
                         (statusFilter === 'inactive' && !user.is_active);

    return matchesSearch && matchesRole && matchesStatus;
  });

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'admin': return 'bg-purple-100 text-purple-800';
      case 'hr': return 'bg-blue-100 text-blue-800';
      case 'accountant': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-gray-600">Loading users...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-lg font-medium text-gray-900">User Management</h3>
          <p className="text-sm text-gray-600">Manage system users and their roles</p>
          <div className="mt-2 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
            <p className="text-xs text-yellow-800">
              <strong>Note:</strong> Admin users can only be created from the Super Admin portal.
              User creation is subject to project limits set by the Super Admin.
            </p>
          </div>
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 flex items-center space-x-2 transition-colors"
        >
          <Plus className="h-4 w-4" />
          <span>Add User</span>
        </button>
      </div>



      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search users..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        >
          <option value="">All Roles</option>
          <option value="admin">Admin</option>
          <option value="hr">HR</option>
          <option value="accountant">Accountant</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        >
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  User
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Role
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Created
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredUsers.map((user) => (
                <tr key={user.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div>
                      <div className="text-sm font-medium text-gray-900">{user.full_name}</div>
                      <div className="text-sm text-gray-500">{user.email}</div>
                      <div className="text-xs text-gray-400">@{user.username}</div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full capitalize ${getRoleBadgeColor(user.role)}`}>
                      {user.role}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                      user.is_active 
                        ? 'bg-green-100 text-green-800' 
                        : 'bg-red-100 text-red-800'
                    }`}>
                      {user.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {new Date(user.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                    <button
                      onClick={() => handleEdit(user)}
                      className="text-blue-600 hover:text-blue-900"
                      title="Edit User"
                    >
                      <Edit className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handlePasswordReset(user)}
                      className="text-orange-600 hover:text-orange-900"
                      title="Reset Password"
                    >
                      <Key className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleToggleStatus(user)}
                      className={`${user.is_active ? 'text-red-600 hover:text-red-900' : 'text-green-600 hover:text-green-900'}`}
                      title={user.is_active ? 'Deactivate User' : 'Activate User'}
                    >
                      {user.is_active ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                    </button>
                    {canDeleteUser(user) && (
                      <button
                        onClick={() => handleDeleteUser(user)}
                        className="text-red-600 hover:text-red-900 ml-2"
                        title="Permanently Delete User"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* User Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-medium text-gray-900 mb-4">
              {editingUser ? 'Edit User' : 'Add New User'}
            </h3>

            {!editingUser && currentProject && (
              <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-md">
                <p className="text-sm text-blue-800">
                  <strong>Project Assignment:</strong> {currentProject.display_name}
                </p>
                <p className="text-xs text-blue-600 mt-1">
                  New user will be assigned to this project
                </p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Username *
                </label>
                <input
                  type="text"
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  className={`w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                    formErrors.username ? 'border-red-300' : 'border-gray-300'
                  }`}
                />
                {formErrors.username && (
                  <p className="text-red-600 text-xs mt-1">{formErrors.username}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email *
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className={`w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                    formErrors.email ? 'border-red-300' : 'border-gray-300'
                  }`}
                />
                {formErrors.email && (
                  <p className="text-red-600 text-xs mt-1">{formErrors.email}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  value={formData.full_name}
                  onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                  className={`w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                    formErrors.full_name ? 'border-red-300' : 'border-gray-300'
                  }`}
                />
                {formErrors.full_name && (
                  <p className="text-red-600 text-xs mt-1">{formErrors.full_name}</p>
                )}
              </div>

              {!editingUser && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Password *
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        className={`w-full px-3 py-2 pr-10 border rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                          formErrors.password ? 'border-red-300' : 'border-gray-300'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {formErrors.password && (
                      <p className="text-red-600 text-xs mt-1">{formErrors.password}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Confirm Password *
                    </label>
                    <div className="relative">
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={formData.confirmPassword}
                        onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                        className={`w-full px-3 py-2 pr-10 border rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                          formErrors.confirmPassword ? 'border-red-300' : 'border-gray-300'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      >
                        {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {formErrors.confirmPassword && (
                      <p className="text-red-600 text-xs mt-1">{formErrors.confirmPassword}</p>
                    )}
                  </div>
                </>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Role *
                </label>
                <select
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value as 'admin' | 'hr' | 'accountant' | 'immigration_manager' })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="hr">HR</option>
                  <option value="accountant">Accountant</option>
                  <option value="immigration_manager">Immigration Manager</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="is_active"
                  checked={formData.is_active}
                  onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <label htmlFor="is_active" className="ml-2 text-sm text-gray-700">
                  Active User
                </label>
              </div>

              {formErrors.submit && (
                <p className="text-red-600 text-sm">{formErrors.submit}</p>
              )}

              <div className="flex justify-end space-x-3 pt-4">
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  {editingUser ? 'Update User' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Password Reset Modal */}
      {selectedUserForReset && (
        <PasswordResetModal
          user={selectedUserForReset}
          isOpen={showPasswordReset}
          onClose={() => {
            setShowPasswordReset(false);
            setSelectedUserForReset(null);
          }}
          onSuccess={handlePasswordResetSuccess}
        />
      )}

      {/* User Deletion Modal */}
      {selectedUserForDeletion && (
        <UserDeletionModal
          targetUser={selectedUserForDeletion}
          isOpen={showUserDeletion}
          onClose={() => {
            setShowUserDeletion(false);
            setSelectedUserForDeletion(null);
          }}
          onUserDeleted={handleUserDeleted}
        />
      )}
    </div>
  );
}
