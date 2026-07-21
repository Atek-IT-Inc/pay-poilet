import { supabase } from '../lib/supabase';
import type { Project, CreateProjectData, ProjectSettings } from '../types/database';

// Generic error handler
const handleError = (error: any, operation: string) => {
  throw error;
};

export const projectService = {
  // Get all projects
  async getAll(): Promise<Project[]> {
    try {
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getAllProjects');
    }
  },

  // Get active projects only
  async getActive(): Promise<Project[]> {
    try {
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('is_active', true)
        .order('display_name', { ascending: true });

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getActiveProjects');
    }
  },

  // Get project by ID
  async getById(id: string): Promise<Project | null> {
    try {
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null; // Not found
        throw error;
      }
      return data;
    } catch (error) {
      return handleError(error, 'getProjectById');
    }
  },

  // Get project by name
  async getByName(name: string): Promise<Project | null> {
    try {
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('name', name)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null; // Not found
        throw error;
      }
      return data;
    } catch (error) {
      return handleError(error, 'getProjectByName');
    }
  },

  // Create new project
  async create(projectData: CreateProjectData): Promise<Project> {
    try {
      const { data, error } = await supabase
        .from('projects')
        .insert([projectData])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createProject');
    }
  },

  // Update project
  async update(id: string, updates: Partial<CreateProjectData>): Promise<Project> {
    try {
      const { data, error } = await supabase
        .from('projects')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'updateProject');
    }
  },

  // Update project with user limit validation
  async updateWithValidation(
    id: string,
    updates: Partial<CreateProjectData>,
    performingUserId: string
  ): Promise<{
    success: boolean;
    project?: Project;
    errors?: Array<{
      field: string;
      message: string;
      currentCount: number;
      proposedLimit: number;
    }>;
    warnings?: string[];
  }> {
    try {
      // Check if user limits are being updated
      const hasLimitUpdates = updates.max_consultants !== undefined || updates.max_employees !== undefined;

      if (hasLimitUpdates) {
        // Import validation service to avoid circular dependencies
        const { UserLimitValidationService } = await import('./userLimitValidationService');

        // Validate the user limit update
        const result = await UserLimitValidationService.validateAndUpdateUserLimits({
          projectId: id,
          maxConsultants: updates.max_consultants,
          maxEmployees: updates.max_employees,
          performingUserId
        });

        if (!result.success) {
          return {
            success: false,
            errors: result.errors,
            warnings: result.warnings
          };
        }

        return {
          success: true,
          project: result.updatedProject,
          warnings: result.warnings
        };
      } else {
        // No limit updates, proceed with normal update
        const project = await this.update(id, updates);
        return {
          success: true,
          project
        };
      }

    } catch (error) {
      console.error('Error updating project with validation:', error);
      return {
        success: false,
        errors: [{
          field: 'general',
          message: 'Failed to update project due to system error',
          currentCount: 0,
          proposedLimit: 0
        }]
      };
    }
  },

  // Deactivate project (soft delete)
  async deactivate(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('projects')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      return handleError(error, 'deactivateProject');
    }
  },

  // Activate project
  async activate(id: string): Promise<void> {
    try {
      const { error } = await supabase.rpc('activate_project', {
        project_uuid: id
      });
      if (error) throw error;
    } catch (rpcError) {
      console.warn('activate_project RPC failed, applying fallback activation...', rpcError);
      // Fallback: directly update project and related subscriptions
      const now = new Date().toISOString();
      const { error: projError } = await supabase
        .from('projects')
        .update({
          is_active: true,
          suspended_at: null,
          suspension_reason: null,
          suspended_by: null,
          updated_at: now
        })
        .eq('id', id);
      if (projError) return handleError(projError, 'activateProject.fallbackProject');

      // Reactivate any suspended subscriptions for this project (best effort)
      try {
        await supabase
          .from('subscriptions')
          .update({ status: 'active', updated_at: now })
          .eq('project_id', id)
          .in('status', ['suspended']);
      } catch (subsErr) {
        console.warn('Non-fatal: failed to reactivate suspended subscriptions on fallback.', subsErr);
      }
    }
  },

  // Suspend project
  async suspend(id: string, reason: string = 'Administrative action', suspendedBy?: string): Promise<void> {
    try {
      const { error } = await supabase.rpc('suspend_project', {
        project_uuid: id,
        reason: reason,
        suspended_by_user: suspendedBy || null
      });
      if (error) throw error;
    } catch (rpcError) {
      console.warn('suspend_project RPC failed, applying fallback suspension...', rpcError);
      const now = new Date().toISOString();
      // Fallback: directly mark project inactive with suspension details
      const { error: projError } = await supabase
        .from('projects')
        .update({
          is_active: false,
          suspended_at: now,
          suspension_reason: reason,
          suspended_by: suspendedBy || null,
          updated_at: now
        })
        .eq('id', id);
      if (projError) return handleError(projError, 'suspendProject.fallbackProject');

      // Fallback: mark active/expiring/trial subscriptions as suspended (best effort)
      try {
        await supabase
          .from('subscriptions')
          .update({ status: 'suspended', updated_at: now })
          .eq('project_id', id)
          .in('status', ['active', 'trial', 'expiring']);
      } catch (subsErr) {
        console.warn('Non-fatal: failed to suspend subscriptions on fallback.', subsErr);
      }
    }
  },

  // Delete project with audit logging
  async delete(id: string, deletedBy?: string, reason?: string): Promise<{
    success: boolean;
    error?: string;
    audit_id?: string;
    project_name?: string;
    deleted_counts?: {
      users: number;
      consultants: number;
      employees: number;
      timesheets: number;
      invoices: number;
      subscriptions: number;
    };
  }> {
    try {
      // Try to use the RPC function for safe deletion with audit logging
      const { data, error } = await supabase.rpc('delete_project_with_audit', {
        project_uuid: id,
        deleted_by_user: deletedBy || null,
        deletion_reason: reason || 'Deleted by Super Admin'
      });

      if (error) {
        console.error('RPC delete_project_with_audit error:', error);
        throw error;
      }

      // The RPC function returns a JSONB object
      if (data && typeof data === 'object') {
        return data as {
          success: boolean;
          error?: string;
          audit_id?: string;
          project_name?: string;
          deleted_counts?: {
            users: number;
            consultants: number;
            employees: number;
            timesheets: number;
            invoices: number;
            subscriptions: number;
          };
        };
      }

      // If data is not in expected format, return error
      return {
        success: false,
        error: 'Unexpected response format from deletion function'
      };
    } catch (error: any) {
      console.error('Error deleting project:', error);
      return {
        success: false,
        error: error?.message || 'Failed to delete project'
      };
    }
  },

  // Check if user's project is active AND subscription is valid
  async isUserProjectActive(userId: string): Promise<boolean> {
    try {
      // Get user data to determine role and project association
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('id, email, project_id, role')
        .eq('id', userId)
        .single();

      if (userError) {
        console.error('Error fetching user data:', userError);
        return false;
      }

      // Super admins always have access
      if (userData.role === 'super_admin') {
        return true;
      }

      // Legacy admin users without project_id
      if (userData.role === 'admin' && !userData.project_id) {
        return true;
      }

      // Check if project exists and is active (not suspended)
      const { data: projectData, error: projectError } = await supabase
        .from('projects')
        .select('id, is_active, suspended_at, suspension_reason')
        .eq('id', userData.project_id)
        .single();

      if (projectError || !projectData) {
        console.error('Error fetching project data:', projectError);
        return false;
      }

      // Block access if project is inactive or suspended
      if (!projectData.is_active || projectData.suspended_at) {
        console.log(`Project ${userData.project_id} is suspended or inactive`);
        return false;
      }

      // For users with project_id, check both project AND subscription status
      if (userData.project_id) {
        // Step 1: Check project is_active status using RPC function
        const { data: isProjectActive, error: rpcError } = await supabase.rpc('is_user_project_active', {
          user_uuid: userId
        });

        if (rpcError) {
          console.error('Database function error:', rpcError);

          // Fallback: Direct check of project status
          const { data: projectData, error: projectError } = await supabase
            .from('projects')
            .select('is_active')
            .eq('id', userData.project_id)
            .single();

          if (projectError || !projectData || !projectData.is_active) {
            console.log('❌ Project is inactive or not found');
            return false;
          }
        } else if (!isProjectActive) {
          console.log('❌ Project is inactive (RPC check)');
          return false;
        }

        // Step 2: Check subscription status (must not be 'suspended' or 'inactive')
        const { data: subscriptions, error: subError } = await supabase
          .from('subscriptions')
          .select('id, status')
          .eq('client_id', userData.project_id)
          .order('created_at', { ascending: false })
          .limit(1);

        if (subError) {
          console.error('Error fetching subscription:', subError);
          // If we can't fetch subscription, allow access if project is active
          // This handles projects without subscriptions (legacy)
          return true;
        }

        if (subscriptions && subscriptions.length > 0) {
          const subscription = subscriptions[0];
          const blockedStatuses = ['suspended', 'inactive', 'expired'];

          if (blockedStatuses.includes(subscription.status.toLowerCase())) {
            console.log(`❌ Subscription is ${subscription.status} - blocking access`);
            return false;
          }
        }

        // Both project is active AND subscription is valid
        return true;
      }

      // No project_id and not a legacy admin - deny access
      return false;
    } catch (error) {
      console.error('Error checking user project status:', error);
      return false;
    }
  },

  // Get project suspension info
  async getSuspensionInfo(id: string): Promise<{
    is_suspended: boolean;
    suspended_at?: string;
    suspension_reason?: string;
    suspended_by_name?: string;
    suspended_by_email?: string;
  } | null> {
    try {
      const { data, error } = await supabase.rpc('get_project_suspension_info', {
        project_uuid: id
      });

      if (error) throw error;
      return data?.[0] || null;
    } catch (error) {
      console.error('Error getting suspension info:', error);
      return null;
    }
  },

  // Get project logo URL by project ID (for PDF generation)
  async getLogoUrl(projectId: string): Promise<string | null> {
    try {
      const { data, error } = await supabase
        .from('projects')
        .select('logo_url')
        .eq('id', projectId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null; // Not found
        throw error;
      }
      return data?.logo_url || null;
    } catch (error) {
      console.error('Error getting project logo URL:', error);
      return null;
    }
  },

  // Check if invoice prefix is available
  async isInvoicePrefixAvailable(prefix: string, excludeProjectId?: string): Promise<boolean> {
    try {
      let query = supabase
        .from('projects')
        .select('id')
        .eq('invoice_prefix', prefix);

      if (excludeProjectId) {
        query = query.neq('id', excludeProjectId);
      }

      const { data, error } = await query;

      if (error) throw error;
      return data.length === 0;
    } catch (error) {
      return handleError(error, 'checkInvoicePrefixAvailability');
    }
  },

  // Get project settings
  async getSettings(projectId: string): Promise<ProjectSettings[]> {
    try {
      const { data, error } = await supabase
        .from('settings')
        .select('*')
        .eq('project_id', projectId)
        .order('key', { ascending: true });

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getProjectSettings');
    }
  },

  // Get specific project setting
  async getSetting(projectId: string, key: string): Promise<ProjectSettings | null> {
    try {
      const { data, error } = await supabase
        .from('settings')
        .select('*')
        .eq('project_id', projectId)
        .eq('key', key)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null; // Not found
        throw error;
      }
      return data;
    } catch (error) {
      return handleError(error, 'getProjectSetting');
    }
  },

  // Upsert project setting
  async upsertSetting(projectId: string, key: string, value: string, description?: string): Promise<ProjectSettings> {
    try {
      const { data, error } = await supabase
        .from('settings')
        .upsert({
          project_id: projectId,
          key,
          value,
          description,
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'upsertProjectSetting');
    }
  },

  // Delete project setting
  async deleteSetting(projectId: string, key: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('settings')
        .delete()
        .eq('project_id', projectId)
        .eq('key', key);

      if (error) throw error;
    } catch (error) {
      return handleError(error, 'deleteProjectSetting');
    }
  },

  // Get project statistics
  async getStatistics(projectId: string): Promise<{
    consultants: number;
    activeConsultants: number;
    employees: number;
    activeEmployees: number;
    totalInvoices: number;
    pendingInvoices: number;
  }> {
    try {
      const [consultantsResult, employeesResult, invoicesResult] = await Promise.all([
        supabase
          .from('consultants')
          .select('id, status')
          .eq('project_id', projectId),
        supabase
          .from('employees')
          .select('id, is_active')
          .eq('project_id', projectId),
        supabase
          .from('invoices')
          .select('id, payment_status')
          .eq('project_id', projectId)
      ]);

      if (consultantsResult.error) throw consultantsResult.error;
      if (employeesResult.error) throw employeesResult.error;
      if (invoicesResult.error) throw invoicesResult.error;

      const consultants = consultantsResult.data || [];
      const employees = employeesResult.data || [];
      const invoices = invoicesResult.data || [];

      return {
        consultants: consultants.length,
        activeConsultants: consultants.filter(c => c.status === 'Active').length,
        employees: employees.length,
        activeEmployees: employees.filter(e => e.is_active).length,
        totalInvoices: invoices.length,
        pendingInvoices: invoices.filter(i => i.payment_status === 'Pending').length
      };
    } catch (error) {
      return handleError(error, 'getProjectStatistics');
    }
  },

  // Get or create a default project for admin users without project assignment
  async getOrCreateDefaultProject(): Promise<string | null> {
    try {
      console.log('🔍 Looking for default project for admin user');

      // First, try to find an existing active project
      const { data: existingProjects, error: fetchError } = await supabase
        .from('projects')
        .select('id, name, display_name')
        .eq('is_active', true)
        .limit(1);

      if (fetchError) {
        console.error('❌ Error fetching existing projects:', fetchError);
        return null;
      }

      if (existingProjects && existingProjects.length > 0) {
        console.log('✅ Found existing active project:', existingProjects[0].name);
        return existingProjects[0].id;
      }

      // If no active projects exist, create a default one
      const defaultProject = {
        name: 'default-project',
        display_name: 'Default Project',
        description: 'Default project for admin users',
        invoice_prefix: 'DEF',
        is_active: true,
        max_consultants: 20,
        max_employees: 5
      };

      const { data: newProject, error: createError } = await supabase
        .from('projects')
        .insert([defaultProject])
        .select('id')
        .single();

      if (createError) {
        return null;
      }

      return newProject.id;
    } catch (error) {
      return null;
    }
  }
};
