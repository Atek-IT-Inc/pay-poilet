import { supabase } from '../lib/supabase';
import { userService } from './userService';
import type { UserWithoutPassword } from '../types/database';

export interface PermissionCheckResult {
  allowed: boolean;
  reason?: string;
  errorCode?: string;
  warnings?: string[];
}

export interface AdminProtectionResult {
  isProtected: boolean;
  reason?: string;
  adminCount: number;
  isOnlyAdmin: boolean;
}

export class UserDeletionPermissionService {
  /**
   * Check if a user has permission to delete another user
   */
  static async checkDeletionPermission(
    performingUserId: string,
    targetUserId: string,
    projectId: string
  ): Promise<PermissionCheckResult> {
    try {
      // Get both users
      const [performingUser, targetUser] = await Promise.all([
        userService.getById(performingUserId),
        userService.getById(targetUserId)
      ]);

      if (!performingUser) {
        return {
          allowed: false,
          reason: 'Performing user not found',
          errorCode: 'PERFORMING_USER_NOT_FOUND'
        };
      }

      if (!targetUser) {
        return {
          allowed: false,
          reason: 'Target user not found',
          errorCode: 'TARGET_USER_NOT_FOUND'
        };
      }

      // Check if performing user is active
      if (!performingUser.is_active) {
        return {
          allowed: false,
          reason: 'Your account is inactive',
          errorCode: 'PERFORMING_USER_INACTIVE'
        };
      }

      // Super Admin can delete anyone (except themselves in some cases)
      if (performingUser.role === 'super_admin') {
        return this.checkSuperAdminDeletionRules(performingUser, targetUser, projectId);
      }

      // Project Admin can delete users in their project
      if (performingUser.role === 'admin') {
        return this.checkProjectAdminDeletionRules(performingUser, targetUser, projectId);
      }

      // Other roles cannot delete users
      return {
        allowed: false,
        reason: 'You don\'t have permission to delete users.',
        errorCode: 'INSUFFICIENT_PERMISSIONS'
      };

    } catch (error) {
      console.error('Error checking deletion permission:', error);
      return {
        allowed: false,
        reason: 'Permission check failed due to system error',
        errorCode: 'PERMISSION_CHECK_ERROR'
      };
    }
  }

  /**
   * Check Super Admin deletion rules
   */
  private static async checkSuperAdminDeletionRules(
    performingUser: UserWithoutPassword,
    targetUser: UserWithoutPassword,
    projectId: string
  ): Promise<PermissionCheckResult> {
    const warnings: string[] = [];

    // Super Admin can delete most users, but with warnings
    if (targetUser.role === 'super_admin') {
      warnings.push('Deleting another Super Admin will remove their system-wide privileges');
    }

    if (targetUser.role === 'admin') {
      // Check if this is the only admin for the project
      const adminProtection = await this.checkAdminProtection(targetUser.id, projectId);
      if (adminProtection.isOnlyAdmin) {
        return {
          allowed: false,
          reason: 'Cannot delete — this user is the only active project admin. Reassign a project admin before deleting this user.',
          errorCode: 'ONLY_PROJECT_ADMIN'
        };
      }
      warnings.push('Deleting a project admin will remove their administrative privileges for this project');
    }

    // Self-deletion check for Super Admin
    if (performingUser.id === targetUser.id) {
      warnings.push('You are deleting your own account. Ensure another Super Admin exists to manage the system.');
    }

    return {
      allowed: true,
      warnings
    };
  }

  /**
   * Check Project Admin deletion rules
   */
  private static async checkProjectAdminDeletionRules(
    performingUser: UserWithoutPassword,
    targetUser: UserWithoutPassword,
    projectId: string
  ): Promise<PermissionCheckResult> {
    const warnings: string[] = [];

    // Project Admin must be in the same project
    if (performingUser.project_id !== projectId) {
      return {
        allowed: false,
        reason: 'You can only delete users from your assigned project',
        errorCode: 'WRONG_PROJECT'
      };
    }

    // Target user must be in the same project
    if (targetUser.project_id !== projectId) {
      return {
        allowed: false,
        reason: 'Target user is not in your project',
        errorCode: 'TARGET_WRONG_PROJECT'
      };
    }

    // Project Admin cannot delete Super Admin
    if (targetUser.role === 'super_admin') {
      return {
        allowed: false,
        reason: 'Project Admins cannot delete Super Admin users',
        errorCode: 'CANNOT_DELETE_SUPER_ADMIN'
      };
    }

    // Check admin protection rules
    if (targetUser.role === 'admin') {
      const adminProtection = await this.checkAdminProtection(targetUser.id, projectId);
      
      if (adminProtection.isOnlyAdmin) {
        return {
          allowed: false,
          reason: 'Cannot delete — this user is the only active project admin. Reassign a project admin before deleting this user.',
          errorCode: 'ONLY_PROJECT_ADMIN'
        };
      }

      // Self-deletion check
      if (performingUser.id === targetUser.id && adminProtection.adminCount <= 1) {
        return {
          allowed: false,
          reason: 'Cannot delete yourself as you are the only project admin',
          errorCode: 'SELF_DELETE_ONLY_ADMIN'
        };
      }

      warnings.push('Deleting an admin user will remove their administrative privileges');
    }

    // Self-deletion warning
    if (performingUser.id === targetUser.id) {
      warnings.push('You are deleting your own account');
    }

    return {
      allowed: true,
      warnings
    };
  }

  /**
   * Check admin protection rules for a project
   */
  static async checkAdminProtection(
    targetUserId: string,
    projectId: string
  ): Promise<AdminProtectionResult> {
    try {
      // Get all active admins for the project
      const { data: admins, error } = await supabase
        .from('users')
        .select('id, email, full_name')
        .eq('project_id', projectId)
        .eq('role', 'admin')
        .eq('is_active', true);

      if (error) {
        console.error('Error checking admin protection:', error);
        return {
          isProtected: true,
          reason: 'Unable to verify admin status',
          adminCount: 0,
          isOnlyAdmin: false
        };
      }

      const adminCount = admins?.length || 0;
      const isOnlyAdmin = adminCount === 1 && admins?.[0]?.id === targetUserId;

      if (isOnlyAdmin) {
        return {
          isProtected: true,
          reason: 'User is the only active project admin',
          adminCount,
          isOnlyAdmin: true
        };
      }

      return {
        isProtected: false,
        adminCount,
        isOnlyAdmin: false
      };

    } catch (error) {
      console.error('Error in admin protection check:', error);
      return {
        isProtected: true,
        reason: 'Admin protection check failed',
        adminCount: 0,
        isOnlyAdmin: false
      };
    }
  }

  /**
   * Get list of users that can be deleted by the performing user
   */
  static async getDeletableUsers(
    performingUserId: string,
    projectId: string
  ): Promise<UserWithoutPassword[]> {
    try {
      const performingUser = await userService.getById(performingUserId);
      if (!performingUser) return [];

      // Get all users in the project (or all users for Super Admin)
      const allUsers = await userService.getAll(
        performingUser.role === 'super_admin' ? undefined : projectId
      );

      // Filter users that can be deleted
      const deletableUsers: UserWithoutPassword[] = [];

      for (const user of allUsers) {
        const permission = await this.checkDeletionPermission(
          performingUserId,
          user.id,
          projectId
        );

        if (permission.allowed) {
          deletableUsers.push(user);
        }
      }

      return deletableUsers;

    } catch (error) {
      return [];
    }
  }

  /**
   * Check if deletion would violate business rules
   */
  static async checkBusinessRules(
    targetUserId: string,
    projectId: string
  ): Promise<PermissionCheckResult> {
    try {
      const targetUser = await userService.getById(targetUserId);
      if (!targetUser) {
        return {
          allowed: false,
          reason: 'Target user not found',
          errorCode: 'TARGET_USER_NOT_FOUND'
        };
      }

      const warnings: string[] = [];

      // Check if user has recent activity
      const hasRecentActivity = await this.checkRecentActivity(targetUserId);
      if (hasRecentActivity) {
        warnings.push('User has recent activity in the system');
      }

      // Check if user owns critical data
      const ownsCriticalData = await this.checkCriticalDataOwnership(targetUserId, projectId);
      if (ownsCriticalData) {
        warnings.push('User owns critical data that will be anonymized');
      }

      return {
        allowed: true,
        warnings
      };

    } catch (error) {
      console.error('Error checking business rules:', error);
      return {
        allowed: false,
        reason: 'Business rule check failed',
        errorCode: 'BUSINESS_RULE_ERROR'
      };
    }
  }

  /**
   * Check if user has recent activity
   */
  private static async checkRecentActivity(userId: string): Promise<boolean> {
    try {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      // Check audit logs for recent activity
      const { data: recentLogs, error } = await supabase
        .from('audit_logs')
        .select('id')
        .eq('user_id', userId)
        .gte('created_at', thirtyDaysAgo.toISOString())
        .limit(1);

      if (error) {
        console.warn('Error checking recent activity:', error);
        return false;
      }

      return (recentLogs?.length || 0) > 0;

    } catch (error) {
      console.error('Error checking recent activity:', error);
      return false;
    }
  }

  /**
   * Check if user owns critical data
   */
  private static async checkCriticalDataOwnership(userId: string, projectId: string): Promise<boolean> {
    try {
      // Check if user created any invoices, payments, or other critical records
      const { data: criticalRecords, error } = await supabase
        .from('audit_logs')
        .select('id')
        .eq('user_id', userId)
        .eq('project_id', projectId)
        .in('action', ['CREATE_INVOICE', 'CREATE_PAYMENT', 'CREATE_TIMESHEET'])
        .limit(1);

      if (error) {
        return false;
      }

      return (criticalRecords?.length || 0) > 0;

    } catch (error) {
      return false;
    }
  }

  /**
   * Get permission summary for UI display
   */
  static async getPermissionSummary(
    performingUserId: string,
    targetUserId: string,
    projectId: string
  ): Promise<{
    canDelete: boolean;
    reasons: string[];
    warnings: string[];
    adminInfo?: AdminProtectionResult;
  }> {
    try {
      const [permission, businessRules, adminProtection] = await Promise.all([
        this.checkDeletionPermission(performingUserId, targetUserId, projectId),
        this.checkBusinessRules(targetUserId, projectId),
        this.checkAdminProtection(targetUserId, projectId)
      ]);

      const reasons: string[] = [];
      const warnings: string[] = [];

      if (!permission.allowed && permission.reason) {
        reasons.push(permission.reason);
      }

      if (!businessRules.allowed && businessRules.reason) {
        reasons.push(businessRules.reason);
      }

      if (permission.warnings) {
        warnings.push(...permission.warnings);
      }

      if (businessRules.warnings) {
        warnings.push(...businessRules.warnings);
      }

      return {
        canDelete: permission.allowed && businessRules.allowed,
        reasons,
        warnings,
        adminInfo: adminProtection
      };

    } catch (error) {
      console.error('Error getting permission summary:', error);
      return {
        canDelete: false,
        reasons: ['Permission check failed'],
        warnings: []
      };
    }
  }
}
