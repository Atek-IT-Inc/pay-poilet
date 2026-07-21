import { supabase } from '../lib/supabase';
import { userService } from './userService';
import { auditLogsService } from './utilityServices';
import type { UserWithoutPassword } from '../types/database';

// Types for backup and safety operations
export interface UserDeletionBackup {
  id: string;
  timestamp: string;
  targetUserId: string;
  targetUserEmail: string;
  projectId: string;
  performingUserId: string;
  backupData: {
    user: UserWithoutPassword;
    relatedTables: Record<string, any[]>;
    projectCounts: {
      consultants: number;
      employees: number;
    };
  };
  checksums: Record<string, string>;
  filePath?: string;
}

export interface DryRunResult {
  targetUser: UserWithoutPassword;
  affectedTables: Array<{
    tableName: string;
    recordCount: number;
    records: any[];
  }>;
  projectCountChanges: {
    before: { consultants: number; employees: number };
    after: { consultants: number; employees: number };
  };
  warnings: string[];
  blockers: string[];
  canProceed: boolean;
}

export interface UserDeletionValidation {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  isOnlyAdmin: boolean;
  hasPermission: boolean;
  affectedRecordCount: number;
}

export class UserDeletionSafetyService {
  private static readonly MAX_AFFECTED_RECORDS = 10;
  private static readonly BACKUP_RETENTION_DAYS = 30;

  /**
   * Validate if user deletion is allowed and safe
   */
  static async validateUserDeletion(
    targetUserId: string,
    performingUserId: string,
    projectId: string
  ): Promise<UserDeletionValidation> {
    try {
      const errors: string[] = [];
      const warnings: string[] = [];

      // Get target user
      const targetUser = await userService.getById(targetUserId);
      if (!targetUser) {
        errors.push('Target user not found');
        return { isValid: false, errors, warnings, isOnlyAdmin: false, hasPermission: false, affectedRecordCount: 0 };
      }

      // Get performing user
      const performingUser = await userService.getById(performingUserId);
      if (!performingUser) {
        errors.push('Performing user not found');
        return { isValid: false, errors, warnings, isOnlyAdmin: false, hasPermission: false, affectedRecordCount: 0 };
      }

      // Check permissions
      const hasPermission = this.checkDeletionPermission(performingUser, targetUser, projectId);
      if (!hasPermission) {
        errors.push('You don\'t have permission to delete users.');
        return { isValid: false, errors, warnings, isOnlyAdmin: false, hasPermission: false, affectedRecordCount: 0 };
      }

      // Check if target user is the only admin
      const isOnlyAdmin = await this.isOnlyProjectAdmin(targetUserId, projectId);
      if (isOnlyAdmin) {
        errors.push('Cannot delete — this user is the only active project admin. Reassign a project admin before deleting this user.');
        return { isValid: false, errors, warnings, isOnlyAdmin: true, hasPermission: true, affectedRecordCount: 0 };
      }

      // Count affected records
      const affectedRecordCount = await this.countAffectedRecords(targetUserId, projectId);
      if (affectedRecordCount > this.MAX_AFFECTED_RECORDS) {
        warnings.push(`Deletion would affect ${affectedRecordCount} records across multiple tables. Manual approval required.`);
      }

      // Additional warnings
      if (targetUser.role === 'admin') {
        warnings.push('Deleting an admin user will remove their administrative privileges permanently.');
      }

      return {
        isValid: errors.length === 0,
        errors,
        warnings,
        isOnlyAdmin,
        hasPermission,
        affectedRecordCount
      };
    } catch (error) {
      console.error('Error validating user deletion:', error);
      return {
        isValid: false,
        errors: ['Validation failed due to system error'],
        warnings: [],
        isOnlyAdmin: false,
        hasPermission: false,
        affectedRecordCount: 0
      };
    }
  }

  /**
   * Perform dry run simulation of user deletion
   */
  static async performDryRun(
    targetUserId: string,
    performingUserId: string,
    projectId: string
  ): Promise<DryRunResult> {
    try {
      // Get target user
      const targetUser = await userService.getById(targetUserId);
      if (!targetUser) {
        throw new Error('Target user not found');
      }

      // Get current project counts
      const currentCounts = await this.getProjectUserCounts(projectId);

      // Simulate affected tables
      const affectedTables = await this.getAffectedTables(targetUserId, projectId);

      // Calculate count changes
      const countChanges = this.calculateCountChanges(targetUser, currentCounts);

      // Generate warnings and blockers
      const warnings: string[] = [];
      const blockers: string[] = [];

      // Check for blockers
      const validation = await this.validateUserDeletion(targetUserId, performingUserId, projectId);
      if (!validation.isValid) {
        blockers.push(...validation.errors);
      }
      warnings.push(...validation.warnings);

      // Check affected record count
      const totalAffectedRecords = affectedTables.reduce((sum, table) => sum + table.recordCount, 0);
      if (totalAffectedRecords > this.MAX_AFFECTED_RECORDS) {
        blockers.push(`Would affect ${totalAffectedRecords} records. Manual approval required.`);
      }

      return {
        targetUser,
        affectedTables,
        projectCountChanges: {
          before: currentCounts,
          after: countChanges
        },
        warnings,
        blockers,
        canProceed: blockers.length === 0
      };
    } catch (error) {
      console.error('Error performing dry run:', error);
      throw error;
    }
  }

  /**
   * Create backup before deletion
   */
  static async createBackup(
    targetUserId: string,
    performingUserId: string,
    projectId: string
  ): Promise<UserDeletionBackup> {
    try {
      const targetUser = await userService.getById(targetUserId);
      if (!targetUser) {
        throw new Error('Target user not found');
      }

      // Collect all related data
      const relatedTables = await this.collectRelatedData(targetUserId, projectId);
      const projectCounts = await this.getProjectUserCounts(projectId);

      // Generate checksums
      const checksums = this.generateChecksums(targetUser, relatedTables);

      const backup: UserDeletionBackup = {
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        targetUserId,
        targetUserEmail: targetUser.email,
        projectId,
        performingUserId,
        backupData: {
          user: targetUser,
          relatedTables,
          projectCounts
        },
        checksums
      };

      // Store backup (in production, this would be stored securely)
      await this.storeBackup(backup);

      return backup;
    } catch (error) {
      console.error('Error creating backup:', error);
      throw error;
    }
  }

  /**
   * Check if user has permission to delete another user
   */
  private static checkDeletionPermission(
    performingUser: UserWithoutPassword,
    targetUser: UserWithoutPassword,
    projectId: string
  ): boolean {
    // Super admin can delete anyone
    if (performingUser.role === 'super_admin') {
      return true;
    }

    // Project admin can delete users in their project (but not themselves if only admin)
    if (performingUser.role === 'admin' && performingUser.project_id === projectId) {
      return true;
    }

    return false;
  }

  /**
   * Check if user is the only active admin for the project
   */
  private static async isOnlyProjectAdmin(userId: string, projectId: string): Promise<boolean> {
    try {
      const { data: admins, error } = await supabase
        .from('users')
        .select('id')
        .eq('project_id', projectId)
        .eq('role', 'admin')
        .eq('is_active', true);

      if (error) throw error;

      return admins?.length === 1 && admins[0].id === userId;
    } catch (error) {
      console.error('Error checking admin status:', error);
      return false;
    }
  }

  /**
   * Count records that would be affected by user deletion
   */
  private static async countAffectedRecords(userId: string, projectId: string): Promise<number> {
    // This is a simplified count - in production, you'd check all user-related tables
    let totalCount = 0;

    try {
      // Count user record itself
      totalCount += 1;

      // Count project_users mapping (if exists)
      // Note: This system doesn't seem to have a separate project_users table
      // Users are linked via project_id column

      // Count audit logs for this user
      const { data: auditLogs, error: auditError } = await supabase
        .from('audit_logs')
        .select('id')
        .eq('user_id', userId);

      if (!auditError && auditLogs) {
        totalCount += auditLogs.length;
      }

      return totalCount;
    } catch (error) {
      console.error('Error counting affected records:', error);
      return 0;
    }
  }

  /**
   * Get current project user counts
   */
  private static async getProjectUserCounts(projectId: string): Promise<{ consultants: number; employees: number }> {
    try {
      // Count consultants
      const { data: consultants, error: consultantsError } = await supabase
        .from('consultants')
        .select('id')
        .eq('project_id', projectId);

      // Count employees
      const { data: employees, error: employeesError } = await supabase
        .from('employees')
        .select('id')
        .eq('project_id', projectId);

      return {
        consultants: consultants?.length || 0,
        employees: employees?.length || 0
      };
    } catch (error) {
      console.error('Error getting project counts:', error);
      return { consultants: 0, employees: 0 };
    }
  }

  /**
   * Get all tables that would be affected by user deletion
   */
  private static async getAffectedTables(userId: string, projectId: string): Promise<Array<{
    tableName: string;
    recordCount: number;
    records: any[];
  }>> {
    const affectedTables = [];

    try {
      // Users table
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId);

      if (!userError && userData) {
        affectedTables.push({
          tableName: 'users',
          recordCount: userData.length,
          records: userData
        });
      }

      // Audit logs
      const { data: auditData, error: auditError } = await supabase
        .from('audit_logs')
        .select('*')
        .eq('user_id', userId);

      if (!auditError && auditData) {
        affectedTables.push({
          tableName: 'audit_logs',
          recordCount: auditData.length,
          records: auditData
        });
      }

      return affectedTables;
    } catch (error) {
      console.error('Error getting affected tables:', error);
      return [];
    }
  }

  /**
   * Calculate how project counts would change after deletion
   */
  private static calculateCountChanges(
    targetUser: UserWithoutPassword,
    currentCounts: { consultants: number; employees: number }
  ): { consultants: number; employees: number } {
    // User deletion doesn't directly affect consultant/employee counts
    // Those are separate entities in the system
    return currentCounts;
  }

  /**
   * Collect all data related to the user for backup
   */
  private static async collectRelatedData(userId: string, projectId: string): Promise<Record<string, any[]>> {
    const relatedData: Record<string, any[]> = {};

    try {
      // Get user data
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId);

      if (!userError && userData) {
        relatedData.users = userData;
      }

      // Get audit logs
      const { data: auditData, error: auditError } = await supabase
        .from('audit_logs')
        .select('*')
        .eq('user_id', userId);

      if (!auditError && auditData) {
        relatedData.audit_logs = auditData;
      }

      return relatedData;
    } catch (error) {
      console.error('Error collecting related data:', error);
      return {};
    }
  }

  /**
   * Generate checksums for backup verification
   */
  private static generateChecksums(
    user: UserWithoutPassword,
    relatedTables: Record<string, any[]>
  ): Record<string, string> {
    const checksums: Record<string, string> = {};

    try {
      // Simple checksum based on JSON stringification
      // In production, use proper cryptographic hashing
      checksums.user = btoa(JSON.stringify(user)).slice(0, 16);

      for (const [tableName, records] of Object.entries(relatedTables)) {
        checksums[tableName] = btoa(JSON.stringify(records)).slice(0, 16);
      }

      return checksums;
    } catch (error) {
      console.error('Error generating checksums:', error);
      return {};
    }
  }

  /**
   * Store backup data
   */
  private static async storeBackup(backup: UserDeletionBackup): Promise<void> {
    try {
      // In production, store this in a secure backup location
      // For now, we'll log it and could store in a backup table
      console.log('🔒 User deletion backup created:', {
        id: backup.id,
        timestamp: backup.timestamp,
        targetUser: backup.targetUserEmail,
        checksums: backup.checksums
      });

      // Store backup metadata in audit logs (safe method)
      const auditResult = await auditLogsService.createSafe({
        user_id: backup.performingUserId,
        action: 'USER_DELETION_BACKUP_CREATED',
        entity_type: 'user',
        entity_id: backup.targetUserId,
        details: {
          backup_id: backup.id,
          target_user_email: backup.targetUserEmail,
          checksums: backup.checksums,
          affected_tables: Object.keys(backup.backupData.relatedTables)
        },
        project_id: backup.projectId
      });

    } catch (error) {
      throw error;
    }
  }
}
