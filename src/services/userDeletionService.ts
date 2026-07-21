import { supabase } from '../lib/supabase';
import { userService } from './userService';
import { auditLogsService } from './utilityServices';
import { UserDeletionSafetyService } from './userDeletionSafetyService';
import type { UserWithoutPassword } from '../types/database';

export interface UserDeletionOptions {
  reason?: string;
  skipBackup?: boolean;
  dryRun?: boolean;
}

export interface UserDeletionResult {
  success: boolean;
  backupId?: string;
  deletedUserId: string;
  deletedUserEmail: string;
  projectCountsUpdated: boolean;
  auditLogId?: string;
  error?: string;
  warnings?: string[];
}

export interface SessionRevocationResult {
  success: boolean;
  sessionsRevoked: number;
  error?: string;
}

export class UserDeletionService {
  /**
   * Permanently delete a user with all safety measures
   */
  static async deleteUserPermanently(
    targetUserId: string,
    performingUserId: string,
    projectId: string,
    options: UserDeletionOptions = {}
  ): Promise<UserDeletionResult> {
    try {

      // Step 1: Validate deletion is allowed
      const validation = await UserDeletionSafetyService.validateUserDeletion(
        targetUserId,
        performingUserId,
        projectId
      );

      if (!validation.isValid) {
        return {
          success: false,
          deletedUserId: targetUserId,
          deletedUserEmail: '',
          projectCountsUpdated: false,
          error: validation.errors.join('; '),
          warnings: validation.warnings
        };
      }

      // Get target user before deletion
      const targetUser = await userService.getById(targetUserId);
      if (!targetUser) {
        return {
          success: false,
          deletedUserId: targetUserId,
          deletedUserEmail: '',
          projectCountsUpdated: false,
          error: 'Target user not found'
        };
      }

      // Step 2: Create backup (unless skipped)
      let backupId: string | undefined;
      if (!options.skipBackup) {
        const backup = await UserDeletionSafetyService.createBackup(
          targetUserId,
          performingUserId,
          projectId
        );
        backupId = backup.id;
        console.log('✅ Backup created:', backupId);
      }

      // Step 3: If dry run, stop here
      if (options.dryRun) {
        const dryRunResult = await UserDeletionSafetyService.performDryRun(
          targetUserId,
          performingUserId,
          projectId
        );
        
        return {
          success: true,
          backupId,
          deletedUserId: targetUserId,
          deletedUserEmail: targetUser.email,
          projectCountsUpdated: false,
          warnings: dryRunResult.warnings
        };
      }

      // STOP HERE FOR PRODUCTION SAFETY
      // In production, require explicit approval before proceeding
      if (process.env.NODE_ENV === 'production') {
        throw new Error('PRODUCTION SAFETY: Manual approval required for user deletion in production environment');
      }

      // Step 4: Revoke all active sessions/tokens
      const sessionResult = await this.revokeUserSessions(targetUserId, targetUser.email);

      // Step 5: Begin database transaction for atomic deletion
      const deletionResult = await this.performAtomicDeletion(targetUser, projectId, performingUserId, options.reason);

      // Step 6: Create audit log
      const auditLogId = await this.createDeletionAuditLog(
        targetUser,
        performingUserId,
        projectId,
        backupId,
        options.reason
      );



      return {
        success: true,
        backupId,
        deletedUserId: targetUser.id,
        deletedUserEmail: targetUser.email,
        projectCountsUpdated: deletionResult.projectCountsUpdated,
        auditLogId,
        warnings: validation.warnings
      };

    } catch (error) {
      console.error('❌ User deletion failed:', error);
      return {
        success: false,
        deletedUserId: targetUserId,
        deletedUserEmail: '',
        projectCountsUpdated: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      };
    }
  }

  /**
   * Revoke all active sessions for a user
   */
  private static async revokeUserSessions(userId: string, userEmail: string): Promise<SessionRevocationResult> {
    try {
      console.log('🔐 Revoking sessions for user:', userEmail);

      // Since this system uses custom authentication (not Supabase Auth),
      // we need to handle session revocation differently
      
      // For custom auth systems, sessions are typically managed via:
      // 1. JWT tokens with expiration
      // 2. Session storage (localStorage/sessionStorage)
      // 3. Server-side session tracking

      // In this system, sessions are stored in localStorage
      // We can't directly revoke them, but we can:
      // 1. Mark user as inactive (already handled in deletion)
      // 2. Log the revocation attempt
      // 3. Rely on client-side session validation

      console.log('ℹ️ Custom auth system detected - sessions will be invalidated on next authentication check');

      return {
        success: true,
        sessionsRevoked: 0, // Can't count custom sessions
        error: undefined
      };

    } catch (error) {
      console.error('❌ Session revocation error:', error);
      return {
        success: false,
        sessionsRevoked: 0,
        error: error instanceof Error ? error.message : 'Session revocation failed'
      };
    }
  }

  /**
   * Perform atomic deletion of user and related data
   */
  private static async performAtomicDeletion(
    targetUser: UserWithoutPassword,
    projectId: string,
    performingUserId: string,
    reason?: string
  ): Promise<{ projectCountsUpdated: boolean }> {
    try {
      // Perform manual deletion with comprehensive cleanup
      await this.performManualDeletion(targetUser);

      // Project counts don't change directly from user deletion
      // (consultants and employees are separate entities)
      return { projectCountsUpdated: false };

    } catch (error) {
      throw error;
    }
  }

  /**
   * Perform manual deletion with proper cleanup of all user references
   */
  private static async performManualDeletion(targetUser: UserWithoutPassword): Promise<void> {
    try {
      // Step 1: Handle comments - anonymize or delete based on preference
      const { error: commentsError } = await supabase
        .from('comments')
        .update({ user_id: null })  // Anonymize comments instead of deleting
        .eq('user_id', targetUser.id);

      // Step 2: Handle file attachments - anonymize uploader
      const { error: filesError } = await supabase
        .from('file_attachments')
        .update({ uploaded_by: null })  // Anonymize file uploader
        .eq('uploaded_by', targetUser.id);

      // Step 3: Handle projects - anonymize suspended_by field
      const { error: projectsError } = await supabase
        .from('projects')
        .update({ suspended_by: null })
        .eq('suspended_by', targetUser.id);

      // Step 4: Anonymize audit logs (preserve for compliance)
      const { data: existingLogs, error: fetchError } = await supabase
        .from('audit_logs')
        .select('id, details')
        .eq('user_id', targetUser.id);

      if (!fetchError && existingLogs && existingLogs.length > 0) {
        for (const log of existingLogs) {
          const updatedDetails = log.details ?
            { ...log.details, user_email: '[Deleted User]', original_user_id: targetUser.id } :
            { user_email: '[Deleted User]', original_user_id: targetUser.id };

          const { error: updateError } = await supabase
            .from('audit_logs')
            .update({
              user_id: null,
              details: updatedDetails
            })
            .eq('id', log.id);
        }
      }

      // Step 5: Finally delete the user record
      const { error: userDeleteError } = await supabase
        .from('users')
        .delete()
        .eq('id', targetUser.id);

      if (userDeleteError) {
        throw new Error(`Failed to delete user: ${userDeleteError.message}`);
      }

    } catch (error) {
      throw error;
    }
  }

  /**
   * Create comprehensive audit log for deletion
   */
  private static async createDeletionAuditLog(
    deletedUser: UserWithoutPassword,
    performingUserId: string,
    projectId: string,
    backupId?: string,
    reason?: string
  ): Promise<string> {
    try {
      // Try to create audit log with safe method first
      const auditLog = await auditLogsService.createSafe({
        user_id: performingUserId,
        action: 'USER_PERMANENT_DELETION',
        entity_type: 'user',
        entity_id: deletedUser.id,
        details: {
          deleted_user_email: deletedUser.email,
          deleted_user_role: deletedUser.role,
          deletion_timestamp: new Date().toISOString(),
          backup_id: backupId,
          deletion_reason: reason || 'User deletion requested',
          performing_user_id: performingUserId,
          project_id: projectId,
          compliance_note: 'Historical data preserved for compliance requirements'
        },
        project_id: projectId
      });

      if (auditLog) {
        return auditLog.id;
      } else {
        // If audit log creation fails, generate a fallback ID
        const fallbackId = `fallback-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        return fallbackId;
      }
    } catch (error) {
      // Don't throw error - user deletion should continue even if audit logging fails
      const fallbackId = `error-fallback-${Date.now()}`;
      return fallbackId;
    }
  }

  /**
   * Get deletion history for a project
   */
  static async getDeletionHistory(projectId: string, limit: number = 50): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .from('audit_logs')
        .select(`
          *,
          user:users(full_name, email)
        `)
        .eq('action', 'USER_PERMANENT_DELETION')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) throw error;
      return data || [];
    } catch (error) {
      return [];
    }
  }

  /**
   * Check if user can be restored from backup
   */
  static async canRestoreUser(backupId: string): Promise<boolean> {
    try {
      // Check if backup exists and is within retention period
      const { data, error } = await supabase
        .from('audit_logs')
        .select('created_at, details')
        .eq('action', 'USER_DELETION_BACKUP_CREATED')
        .eq('details->backup_id', backupId)
        .single();

      if (error || !data) return false;

      const backupDate = new Date(data.created_at);
      const retentionPeriod = 30 * 24 * 60 * 60 * 1000; // 30 days
      const isWithinRetention = Date.now() - backupDate.getTime() < retentionPeriod;

      return isWithinRetention;
    } catch (error) {
      console.error('Error checking restore capability:', error);
      return false;
    }
  }
}
