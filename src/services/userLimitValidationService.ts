import { supabase } from '../lib/supabase';
import { userLimitService } from './userLimitService';
import { userService } from './userService';
import type { UserWithoutPassword } from '../types/database';

export interface UserLimitValidationError {
  field: 'max_consultants' | 'max_employees';
  message: string;
  currentCount: number;
  proposedLimit: number;
  actionRequired: string;
}

export interface UserLimitValidationResult {
  isValid: boolean;
  errors: UserLimitValidationError[];
  warnings: string[];
  currentCounts: {
    consultants: number;
    employees: number;
    admins: number;
  };
}

export interface UserLimitUpdateRequest {
  projectId: string;
  maxConsultants?: number;
  maxEmployees?: number;
  performingUserId: string;
}

export class UserLimitValidationService {
  /**
   * Validate proposed user limit changes against current active users
   */
  static async validateUserLimitUpdate(
    projectId: string,
    proposedLimits: {
      max_consultants?: number;
      max_employees?: number;
    },
    performingUserId: string
  ): Promise<UserLimitValidationResult> {
    try {
      // Verify performing user has Super Admin privileges
      const performingUser = await userService.getById(performingUserId);
      if (!performingUser || performingUser.role !== 'super_admin') {
        return {
          isValid: false,
          errors: [{
            field: 'max_consultants',
            message: 'Only Super Admin users can modify user limits',
            currentCount: 0,
            proposedLimit: 0,
            actionRequired: 'Contact a Super Admin to modify user limits'
          }],
          warnings: [],
          currentCounts: { consultants: 0, employees: 0, admins: 0 }
        };
      }

      // Get current user counts
      const currentCounts = await userLimitService.getCurrentCounts(projectId);
      const errors: UserLimitValidationError[] = [];
      const warnings: string[] = [];

      // Validate consultant limit
      if (proposedLimits.max_consultants !== undefined) {
        const consultantValidation = await this.validateConsultantLimit(
          projectId,
          proposedLimits.max_consultants,
          currentCounts.consultants
        );
        if (consultantValidation.error) {
          errors.push(consultantValidation.error);
        }
        if (consultantValidation.warnings) {
          warnings.push(...consultantValidation.warnings);
        }
      }

      // Validate employee limit
      if (proposedLimits.max_employees !== undefined) {
        const employeeValidation = await this.validateEmployeeLimit(
          projectId,
          proposedLimits.max_employees,
          currentCounts.employees,
          currentCounts.admins
        );
        if (employeeValidation.error) {
          errors.push(employeeValidation.error);
        }
        if (employeeValidation.warnings) {
          warnings.push(...employeeValidation.warnings);
        }
      }

      return {
        isValid: errors.length === 0,
        errors,
        warnings,
        currentCounts
      };

    } catch (error) {
      console.error('Error validating user limit update:', error);
      return {
        isValid: false,
        errors: [{
          field: 'max_consultants',
          message: 'Validation failed due to system error',
          currentCount: 0,
          proposedLimit: 0,
          actionRequired: 'Please try again or contact support'
        }],
        warnings: [],
        currentCounts: { consultants: 0, employees: 0, admins: 0 }
      };
    }
  }

  /**
   * Validate consultant limit against current active consultants
   */
  private static async validateConsultantLimit(
    projectId: string,
    proposedLimit: number,
    currentCount: number
  ): Promise<{
    error?: UserLimitValidationError;
    warnings?: string[];
  }> {
    const warnings: string[] = [];

    // Check if proposed limit is below current count
    if (proposedLimit < currentCount) {
      return {
        error: {
          field: 'max_consultants',
          message: `The entered number of consultants is lesser than the predefined consultant. This cannot be modified.`,
          currentCount,
          proposedLimit,
          actionRequired: 'Consultant limit cannot be reduced below current count'
        }
      };
    }

    // Add warnings for significant changes
    if (proposedLimit > currentCount + 10) {
      warnings.push(`Large increase in consultant limit (from ${currentCount} to ${proposedLimit}). Ensure this aligns with project requirements.`);
    }

    return { warnings: warnings.length > 0 ? warnings : undefined };
  }

  /**
   * Validate employee limit against current active employees and admins
   */
  private static async validateEmployeeLimit(
    projectId: string,
    proposedLimit: number,
    currentEmployeeCount: number,
    currentAdminCount: number
  ): Promise<{
    error?: UserLimitValidationError;
    warnings?: string[];
  }> {
    const warnings: string[] = [];

    // Check if proposed limit is below current employee count
    if (proposedLimit < currentEmployeeCount) {
      return {
        error: {
          field: 'max_employees',
          message: `The entered number is less than the current number of active employees. Ask your admin to decrease the number by deleting employees from the user management.`,
          currentCount: currentEmployeeCount,
          proposedLimit,
          actionRequired: 'Contact admin to remove employees before reducing the limit'
        }
      };
    }

    // Check if proposed limit would conflict with project admins
    if (proposedLimit < currentAdminCount) {
      return {
        error: {
          field: 'max_employees',
          message: `Ask the project owner to delete existing project admins from the user management dashboard to reduce the count before lowering this limit.`,
          currentCount: currentAdminCount,
          proposedLimit,
          actionRequired: 'Contact project owner to remove project admins before reducing the limit'
        }
      };
    }

    // Add warnings for significant changes
    if (proposedLimit > currentEmployeeCount + 5) {
      warnings.push(`Large increase in employee limit (from ${currentEmployeeCount} to ${proposedLimit}). Ensure this aligns with project requirements.`);
    }

    return { warnings: warnings.length > 0 ? warnings : undefined };
  }

  /**
   * Get detailed user breakdown for validation display
   */
  static async getUserBreakdown(projectId: string): Promise<{
    consultants: UserWithoutPassword[];
    employees: UserWithoutPassword[];
    admins: UserWithoutPassword[];
    totalActive: number;
  }> {
    try {
      // Get all active users for the project
      const allUsers = await userService.getAll(projectId);
      const activeUsers = allUsers.filter(user => user.is_active);

      const consultants = activeUsers.filter(user => user.role === 'consultant');
      const employees = activeUsers.filter(user => 
        ['hr', 'accountant', 'immigration_manager'].includes(user.role)
      );
      const admins = activeUsers.filter(user => user.role === 'admin');

      return {
        consultants,
        employees,
        admins,
        totalActive: activeUsers.length
      };

    } catch (error) {
      console.error('Error getting user breakdown:', error);
      return {
        consultants: [],
        employees: [],
        admins: [],
        totalActive: 0
      };
    }
  }

  /**
   * Validate and update user limits with comprehensive checks
   */
  static async validateAndUpdateUserLimits(
    request: UserLimitUpdateRequest
  ): Promise<{
    success: boolean;
    errors?: UserLimitValidationError[];
    warnings?: string[];
    updatedProject?: any;
  }> {
    try {
      const { projectId, maxConsultants, maxEmployees, performingUserId } = request;

      // Validate the proposed changes
      const validation = await this.validateUserLimitUpdate(
        projectId,
        {
          max_consultants: maxConsultants,
          max_employees: maxEmployees
        },
        performingUserId
      );

      if (!validation.isValid) {
        return {
          success: false,
          errors: validation.errors,
          warnings: validation.warnings
        };
      }

      // If validation passes, update the project
      const updateData: any = {};
      if (maxConsultants !== undefined) {
        updateData.max_consultants = maxConsultants;
      }
      if (maxEmployees !== undefined) {
        updateData.max_employees = maxEmployees;
      }

      // Import projectService here to avoid circular dependencies
      const { projectService } = await import('./projectService');
      const updatedProject = await projectService.update(projectId, updateData);

      // Log the successful update
      await this.logUserLimitUpdate(projectId, performingUserId, updateData, validation.currentCounts);

      return {
        success: true,
        warnings: validation.warnings,
        updatedProject
      };

    } catch (error) {
      console.error('Error updating user limits:', error);
      return {
        success: false,
        errors: [{
          field: 'max_consultants',
          message: 'Failed to update user limits due to system error',
          currentCount: 0,
          proposedLimit: 0,
          actionRequired: 'Please try again or contact support'
        }]
      };
    }
  }

  /**
   * Log user limit updates for audit purposes
   */
  private static async logUserLimitUpdate(
    projectId: string,
    performingUserId: string,
    updates: any,
    previousCounts: { consultants: number; employees: number; admins: number }
  ): Promise<void> {
    try {
      // Import auditLogsService here to avoid circular dependencies
      const { auditLogsService } = await import('./utilityServices');
      
      const auditResult = await auditLogsService.createSafe({
        user_id: performingUserId,
        action: 'UPDATE_PROJECT_USER_LIMITS',
        entity_type: 'project',
        entity_id: projectId,
        details: {
          updates,
          previous_counts: previousCounts,
          timestamp: new Date().toISOString(),
          validation_passed: true
        },
        project_id: projectId
      });

    } catch (error) {
      // Don't throw error here as the main operation succeeded
    }
  }

  /**
   * Get validation summary for UI display
   */
  static async getValidationSummary(
    projectId: string,
    proposedLimits: {
      max_consultants?: number;
      max_employees?: number;
    }
  ): Promise<{
    canUpdate: boolean;
    summary: string;
    details: {
      consultants: { current: number; proposed?: number; valid: boolean };
      employees: { current: number; proposed?: number; valid: boolean };
    };
  }> {
    try {
      const currentCounts = await userLimitService.getCurrentCounts(projectId);
      
      const consultantValid = proposedLimits.max_consultants === undefined || 
                             proposedLimits.max_consultants >= currentCounts.consultants;
      const employeeValid = proposedLimits.max_employees === undefined || 
                           proposedLimits.max_employees >= currentCounts.employees;

      const canUpdate = consultantValid && employeeValid;
      
      let summary = '';
      if (canUpdate) {
        summary = 'All proposed limits are valid and can be applied.';
      } else {
        const issues = [];
        if (!consultantValid) {
          issues.push(`consultant limit too low (${currentCounts.consultants} active)`);
        }
        if (!employeeValid) {
          issues.push(`employee limit too low (${currentCounts.employees} active)`);
        }
        summary = `Cannot update: ${issues.join(', ')}.`;
      }

      return {
        canUpdate,
        summary,
        details: {
          consultants: {
            current: currentCounts.consultants,
            proposed: proposedLimits.max_consultants,
            valid: consultantValid
          },
          employees: {
            current: currentCounts.employees,
            proposed: proposedLimits.max_employees,
            valid: employeeValid
          }
        }
      };

    } catch (error) {
      console.error('Error getting validation summary:', error);
      return {
        canUpdate: false,
        summary: 'Validation check failed',
        details: {
          consultants: { current: 0, valid: false },
          employees: { current: 0, valid: false }
        }
      };
    }
  }
}
