import { supabase } from '../lib/supabase';
import type { ProjectUserCounts, ProjectLimitsSummary } from '../types/database';

// Error handling helper
function handleError(error: any, operation: string): never {
  console.error(`Error in ${operation}:`, error);
  throw error;
}

export const userLimitService = {
  // Get current user counts for a project
  async getProjectUserCounts(projectId: string): Promise<ProjectUserCounts> {
    try {
      const { data, error } = await supabase
        .rpc('get_project_user_counts', { project_uuid: projectId });

      if (error) throw error;
      
      // Return the first row since the function returns a table
      return data?.[0] || {
        consultant_count: 0,
        employee_count: 0,
        admin_count: 0,
        total_users: 0
      };
    } catch (error) {
      return handleError(error, 'getProjectUserCounts');
    }
  },

  // Get project limits summary with usage statistics
  async getProjectLimitsSummary(projectId: string): Promise<ProjectLimitsSummary> {
    try {
      // First try to get limits from active subscription
      const { data: subscription } = await supabase
        .from('subscriptions')
        .select('consultant_cap, plan_tier:plan_tiers(max_consultants, max_employees, name)')
        .eq('project_id', projectId)
        .eq('status', 'active')
        .single();

      // Get project info and current counts
      const { data: project } = await supabase
        .from('projects')
        .select('display_name, max_consultants, max_employees')
        .eq('id', projectId)
        .single();

      const counts = await this.getCurrentCounts(projectId);

      // Use subscription limits if available, otherwise fallback to project table
      let maxConsultants, maxEmployees;
      if (subscription) {
        const planTier = subscription.plan_tier as any;

        // FIXED: Always prioritize plan tier limits over subscription caps
        maxConsultants = planTier?.max_consultants || subscription.consultant_cap || project?.max_consultants || 0;
        maxEmployees = planTier?.max_employees || project?.max_employees || 0;

        console.log(`📋 Project "${project?.display_name}" limits from plan tier "${planTier?.name}": ${maxConsultants} consultants, ${maxEmployees} employees`);
      } else {
        maxConsultants = project?.max_consultants || 0;
        maxEmployees = project?.max_employees || 0;
      }

      return {
        project_id: projectId,
        project_name: project?.display_name || 'Unknown',
        max_consultants: maxConsultants,
        max_employees: maxEmployees,
        current_consultants: counts.consultants,
        current_employees: counts.employees,
        consultants_remaining: maxConsultants - counts.consultants,
        employees_remaining: maxEmployees - counts.employees,
        consultants_usage_percent: maxConsultants > 0 ? Math.round((counts.consultants / maxConsultants) * 100) : 0,
        employees_usage_percent: maxEmployees > 0 ? Math.round((counts.employees / maxEmployees) * 100) : 0
      };
    } catch (error) {
      return handleError(error, 'getProjectLimitsSummary');
    }
  },

  // Validate if a new user can be created within project limits
  async validateUserLimit(projectId: string, userType: 'consultant' | 'employee'): Promise<boolean> {
    try {
      const { data, error } = await supabase
        .rpc('validate_project_user_limits', { 
          project_uuid: projectId, 
          user_type: userType 
        });

      if (error) throw error;
      return data || false;
    } catch (error) {
      return handleError(error, 'validateUserLimit');
    }
  },

  // Get current counts directly from tables (fallback method)
  async getCurrentCounts(projectId: string): Promise<{
    consultants: number;
    employees: number;
    admins: number;
  }> {
    try {
      const [consultantsResult, employeesTableResult, employeeUsersResult, adminsResult] = await Promise.all([
        supabase
          .from('consultants')
          .select('id', { count: 'exact' })
          .eq('project_id', projectId),
        supabase
          .from('employees')
          .select('id', { count: 'exact' })
          .eq('project_id', projectId),
        supabase
          .from('users')
          .select('id', { count: 'exact' })
          .eq('project_id', projectId)
          .in('role', ['admin', 'hr', 'accountant', 'immigration_manager']),
        supabase
          .from('users')
          .select('id', { count: 'exact' })
          .eq('project_id', projectId)
          .eq('role', 'admin')
      ]);

      // Total employees = employees table + employee-type users (admin, hr, accountant, immigration_manager)
      const totalEmployees = (employeesTableResult.count || 0) + (employeeUsersResult.count || 0);

      return {
        consultants: consultantsResult.count || 0,
        employees: totalEmployees,
        admins: adminsResult.count || 0
      };
    } catch (error) {
      return handleError(error, 'getCurrentCounts');
    }
  },

  // Check if consultant creation is allowed
  async canCreateConsultant(projectId: string): Promise<{
    allowed: boolean;
    reason?: string;
    current: number;
    limit: number;
  }> {
    try {
      // Get limits from active subscription instead of project
      const { data: subscription, error: subscriptionError } = await supabase
        .from('subscriptions')
        .select('consultant_cap, plan_tier:plan_tiers(max_consultants, name)')
        .eq('project_id', projectId)
        .eq('status', 'active')
        .single();

      if (subscriptionError) {
        // Fallback to project limits if no active subscription
        const { data: project, error: projectError } = await supabase
          .from('projects')
          .select('max_consultants')
          .eq('id', projectId)
          .single();

        if (projectError) throw projectError;

        const { consultants: current } = await this.getCurrentCounts(projectId);
        const limit = project.max_consultants;
        const allowed = current < limit;
        const reason = allowed ? undefined : 'Maximum user limit for this project has been reached. Please contact your Super Admin to increase the limit.';

        return { allowed, reason, current, limit };
      }

      // Get current count
      const { consultants: current } = await this.getCurrentCounts(projectId);

      // FIXED: Always prioritize plan tier limits over subscription caps for consistency
      const planTier = subscription.plan_tier as any;
      const limit = planTier?.max_consultants || subscription.consultant_cap || 10;

      console.log(`🔍 Consultant limit check for project ${projectId}: ${current}/${limit} (from plan tier "${planTier?.name}")`);

      const allowed = current < limit;
      const reason = allowed ? undefined : `Maximum consultant limit (${limit}) reached for this project's subscription plan. Please contact your Super Admin to upgrade the plan.`;

      return { allowed, reason, current, limit };
    } catch (error) {
      return handleError(error, 'canCreateConsultant');
    }
  },

  // Check if employee creation is allowed
  async canCreateEmployee(projectId: string): Promise<{
    allowed: boolean;
    reason?: string;
    current: number;
    limit: number;
  }> {
    try {
      // Get limits from active subscription instead of project
      const { data: subscription, error: subscriptionError } = await supabase
        .from('subscriptions')
        .select('user_cap, consultant_cap, plan_tier:plan_tiers(max_employees, max_consultants)')
        .eq('project_id', projectId)
        .eq('status', 'active')
        .single();

      if (subscriptionError) {
        // Fallback to project limits if no active subscription
        const { data: project, error: projectError } = await supabase
          .from('projects')
          .select('max_employees')
          .eq('id', projectId)
          .single();

        if (projectError) throw projectError;

        const { employees: current } = await this.getCurrentCounts(projectId);
        const limit = project.max_employees;
        const allowed = current < limit;
        const reason = allowed ? undefined : `Maximum employee limit (${limit}) reached for this project`;

        return { allowed, reason, current, limit };
      }

      // Get current count
      const { employees: current } = await this.getCurrentCounts(projectId);

      // Calculate employee limit: user_cap - consultant_cap = employee limit
      // Or use plan tier max_employees as fallback
      const planTier = subscription.plan_tier as any;
      const employeeLimit = planTier?.max_employees ||
                           (subscription.user_cap - (subscription.consultant_cap || 0)) ||
                           5; // fallback

      const allowed = current < employeeLimit;
      const reason = allowed ? undefined : 'Maximum employee limit reached for this project\'s subscription plan. Please contact your Super Admin to upgrade the plan.';

      return { allowed, reason, current, limit: employeeLimit };
    } catch (error) {
      return handleError(error, 'canCreateEmployee');
    }
  },

  // Get all project limits summaries (for Super Admin dashboard)
  async getAllProjectLimitsSummaries(): Promise<ProjectLimitsSummary[]> {
    try {
      const { data: projects, error: projectsError } = await supabase
        .from('projects')
        .select('id, display_name, max_consultants, max_employees')
        .eq('is_active', true)
        .order('display_name');

      if (projectsError) throw projectsError;

      const summaries = await Promise.all(
        projects.map(async (project) => {
          const counts = await this.getCurrentCounts(project.id);

          // Get limits from active subscription, fallback to project table
          let maxConsultants = project.max_consultants;
          let maxEmployees = project.max_employees;

          try {
            const { data: subscription } = await supabase
              .from('subscriptions')
              .select('consultant_cap, plan_tier:plan_tiers(max_consultants, max_employees)')
              .eq('project_id', project.id)
              .eq('status', 'active')
              .single();

            if (subscription) {
              const planTier = subscription.plan_tier as any;

              // FIXED: Always prioritize plan tier limits over subscription caps
              // This ensures that when a plan tier is reassigned, the correct limits are displayed
              maxConsultants = planTier?.max_consultants || subscription.consultant_cap || project.max_consultants;
              maxEmployees = planTier?.max_employees || project.max_employees;

              console.log(`📋 Project "${project.display_name}" limits from plan tier "${planTier?.name}": ${maxConsultants} consultants, ${maxEmployees} employees`);
            }
          } catch (error) {
            // Use project table limits as fallback
            console.warn(`Using project table limits for ${project.display_name}:`, error);
          }

          return {
            project_id: project.id,
            project_name: project.display_name,
            max_consultants: maxConsultants,
            max_employees: maxEmployees,
            current_consultants: counts.consultants,
            current_employees: counts.employees,
            consultants_remaining: maxConsultants - counts.consultants,
            employees_remaining: maxEmployees - counts.employees,
            consultants_usage_percent: maxConsultants > 0 ? Math.round((counts.consultants / maxConsultants) * 100) : 0,
            employees_usage_percent: maxEmployees > 0 ? Math.round((counts.employees / maxEmployees) * 100) : 0
          };
        })
      );

      return summaries;
    } catch (error) {
      return handleError(error, 'getAllProjectLimitsSummaries');
    }
  },

  // Validate user creation with detailed feedback
  async validateUserCreation(
    projectId: string,
    userType: 'consultant' | 'employee' | 'admin' | 'hr' | 'accountant' | 'immigration_manager'
  ): Promise<{
    allowed: boolean;
    reason?: string;
    details?: {
      current: number;
      limit: number;
      remaining: number;
    };
  }> {
    try {
      // Check specific limits for consultants
      if (userType === 'consultant') {
        const result = await this.canCreateConsultant(projectId);
        return {
          allowed: result.allowed,
          reason: result.reason,
          details: {
            current: result.current,
            limit: result.limit,
            remaining: result.limit - result.current
          }
        };
      }

      // Check employee limits for all non-consultant roles (admin, hr, accountant, immigration_manager, employee)
      if (userType === 'employee' || userType === 'admin' || userType === 'hr' || userType === 'accountant' || userType === 'immigration_manager') {
        const result = await this.canCreateEmployee(projectId);
        return {
          allowed: result.allowed,
          reason: result.allowed ? undefined : 'Maximum user limit for this project has been reached. Please contact your Super Admin to increase the limit.',
          details: {
            current: result.current,
            limit: result.limit,
            remaining: result.limit - result.current
          }
        };
      }

      return { allowed: true };
    } catch (error) {
      return handleError(error, 'validateUserCreation');
    }
  }
};
