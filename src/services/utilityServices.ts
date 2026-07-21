import { supabase } from '../lib/supabase';
import type {
  Comment,
  CommentWithUser,
  Setting,
  AuditLog,
  FileAttachment
} from '../types/database';

// Generic error handler
const handleError = (error: any, operation: string) => {
  throw error;
};

// Comments Service
export const commentsService = {
  async getByEntity(entityType: string, entityId: string): Promise<CommentWithUser[]> {
    try {
      const { data, error } = await supabase
        .from('comments')
        .select(`
          *,
          user:users(full_name)
        `)
        .eq('entity_type', entityType)
        .eq('entity_id', entityId)
        .order('created_at', { ascending: true });
      
      if (error) throw error;
      return data?.map(item => ({
        ...item,
        user_name: item.user?.full_name
      })) || [];
    } catch (error) {
      return handleError(error, 'getCommentsByEntity');
    }
  },

  async create(commentData: Omit<Comment, 'id' | 'created_at'>): Promise<Comment> {
    try {
      const { data, error } = await supabase
        .from('comments')
        .insert([commentData])
        .select()
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createComment');
    }
  },

  async update(id: string, commentData: Partial<Comment>): Promise<Comment> {
    try {
      const { data, error } = await supabase
        .from('comments')
        .update(commentData)
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'updateComment');
    }
  },

  async delete(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('comments')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    } catch (error) {
      return handleError(error, 'deleteComment');
    }
  }
};

// Settings Service - Project-aware
export const settingsService = {
  // Get current project ID from localStorage (fallback when hooks not available)
  getCurrentProjectId(): string | null {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('currentProjectId');
    }
    return null;
  },

  async getAll(projectId?: string): Promise<Setting[]> {
    try {
      const currentProjectId = projectId || this.getCurrentProjectId();
      if (!currentProjectId) {
        throw new Error('No project ID available');
      }

      const { data, error } = await supabase
        .from('settings')
        .select('*')
        .eq('project_id', currentProjectId)
        .order('key');

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getSettings');
    }
  },

  async getByKey(key: string, projectId?: string): Promise<Setting | null> {
    try {
      const currentProjectId = projectId || this.getCurrentProjectId();
      if (!currentProjectId) {
        throw new Error('No project ID available');
      }

      const { data, error } = await supabase
        .from('settings')
        .select('*')
        .eq('key', key)
        .eq('project_id', currentProjectId);

      if (error) throw error;

      // Return the first result if exists, otherwise null
      return data && data.length > 0 ? data[0] : null;
    } catch (error) {
      console.error(`Error in getSettingByKey for key "${key}":`, error);
      return null; // Return null instead of throwing error
    }
  },

  async getValue(key: string, projectId?: string): Promise<string | null> {
    try {
      const setting = await this.getByKey(key, projectId);
      return setting?.value || null;
    } catch (error) {
      return handleError(error, 'getSettingValue');
    }
  },

  async create(settingData: Omit<Setting, 'id' | 'created_at' | 'updated_at' | 'project_id'>, projectId?: string): Promise<Setting> {
    try {
      const currentProjectId = projectId || this.getCurrentProjectId();
      if (!currentProjectId) {
        throw new Error('No project ID available');
      }

      const { data, error } = await supabase
        .from('settings')
        .insert([{ ...settingData, project_id: currentProjectId }])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createSetting');
    }
  },

  async update(id: string, settingData: Partial<Setting>): Promise<Setting> {
    try {
      const { data, error } = await supabase
        .from('settings')
        .update(settingData)
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'updateSetting');
    }
  },

  async updateByKey(key: string, value: string, projectId?: string): Promise<Setting | null> {
    try {
      const currentProjectId = projectId || this.getCurrentProjectId();
      if (!currentProjectId) {
        throw new Error('No project ID available');
      }

      const { data, error } = await supabase
        .from('settings')
        .update({ value, updated_at: new Date().toISOString() })
        .eq('key', key)
        .eq('project_id', currentProjectId)
        .select();

      if (error) throw error;

      // Return the first result if exists, otherwise null
      return data && data.length > 0 ? data[0] : null;
    } catch (error) {
      console.error(`Error in updateSettingByKey for key "${key}":`, error);
      throw error; // Re-throw for this method since it should indicate failure
    }
  },

  async upsertByKey(key: string, value: string, description?: string, projectId?: string): Promise<Setting> {
    try {
      const currentProjectId = projectId || this.getCurrentProjectId();
      if (!currentProjectId) {
        throw new Error('No project ID available');
      }

      // Use Supabase's upsert functionality with the unique project_id + key constraint
      const { data, error } = await supabase
        .from('settings')
        .upsert(
          {
            key,
            value,
            description: description || `Setting for ${key}`,
            project_id: currentProjectId,
            updated_at: new Date().toISOString()
          },
          {
            onConflict: 'project_id,key',
            ignoreDuplicates: false
          }
        )
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error(`Error in upsertByKey for key "${key}":`, error);
      throw error;
    }
  },

  async delete(id: string, projectId?: string): Promise<void> {
    try {
      const currentProjectId = projectId || this.getCurrentProjectId();
      if (!currentProjectId) {
        throw new Error('No project ID available');
      }

      const { error } = await supabase
        .from('settings')
        .delete()
        .eq('id', id)
        .eq('project_id', currentProjectId);

      if (error) throw error;
    } catch (error) {
      return handleError(error, 'deleteSetting');
    }
  }
};

// Audit Logs Service
export const auditLogsService = {
  async getAll(limit: number = 100): Promise<AuditLog[]> {
    try {
      const { data, error } = await supabase
        .from('audit_logs')
        .select(`
          *,
          user:users(full_name)
        `)
        .order('created_at', { ascending: false })
        .limit(limit);
      
      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getAuditLogs');
    }
  },

  async getByEntity(entityType: string, entityId: string): Promise<AuditLog[]> {
    try {
      const { data, error } = await supabase
        .from('audit_logs')
        .select(`
          *,
          user:users(full_name)
        `)
        .eq('entity_type', entityType)
        .eq('entity_id', entityId)
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getAuditLogsByEntity');
    }
  },

  async create(auditData: Omit<AuditLog, 'id' | 'created_at'>): Promise<AuditLog> {
    try {
      const { data, error } = await supabase
        .from('audit_logs')
        .insert([auditData])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createAuditLog');
    }
  },

  // Safe audit log creation that doesn't throw errors
  async createSafe(auditData: Omit<AuditLog, 'id' | 'created_at'>): Promise<AuditLog | null> {
    try {
      const { data, error } = await supabase
        .from('audit_logs')
        .insert([auditData])
        .select()
        .single();

      if (error) {
        return null;
      }
      return data;
    } catch (error) {
      return null;
    }
  }
};

// File Attachments Service
export const fileAttachmentsService = {
  async getByEntity(entityType: string, entityId: string): Promise<FileAttachment[]> {
    try {
      const { data, error } = await supabase
        .from('file_attachments')
        .select(`
          *,
          uploader:users(full_name)
        `)
        .eq('entity_type', entityType)
        .eq('entity_id', entityId)
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getFileAttachmentsByEntity');
    }
  },

  async create(attachmentData: Omit<FileAttachment, 'id' | 'created_at'>): Promise<FileAttachment> {
    try {
      const { data, error } = await supabase
        .from('file_attachments')
        .insert([attachmentData])
        .select()
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createFileAttachment');
    }
  },

  async delete(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('file_attachments')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    } catch (error) {
      return handleError(error, 'deleteFileAttachment');
    }
  }
};

// Dashboard Service for aggregated data
export const dashboardService = {
  async getStats(projectId?: string) {
    try {
      if (!projectId) {
        throw new Error('Project ID is required for dashboard statistics');
      }

      // Get consultant counts filtered by project_id
      const { data: activeConsultants, error: activeConsultantsError } = await supabase
        .from('consultants')
        .select('id')
        .eq('status', 'Active')
        .eq('project_id', projectId);

      if (activeConsultantsError) throw activeConsultantsError;

      const { data: inactiveConsultants, error: inactiveConsultantsError } = await supabase
        .from('consultants')
        .select('id')
        .eq('status', 'Inactive')
        .eq('project_id', projectId);

      if (inactiveConsultantsError) throw inactiveConsultantsError;

      // Get invoice data with amounts based on accountant_status filtered by project_id
      const { data: receivedInvoices, error: receivedInvoicesError } = await supabase
        .from('invoices')
        .select('id, amount')
        .eq('accountant_status', 'Received')
        .eq('project_id', projectId);

      if (receivedInvoicesError) throw receivedInvoicesError;

      const { data: pendingInvoices, error: pendingInvoicesError } = await supabase
        .from('invoices')
        .select('id, amount')
        .eq('accountant_status', 'Pending')
        .eq('project_id', projectId);

      if (pendingInvoicesError) throw pendingInvoicesError;

      const { data: overdueInvoices, error: overdueInvoicesError } = await supabase
        .from('invoices')
        .select('id, amount')
        .eq('accountant_status', 'Overdue')
        .eq('project_id', projectId);

      if (overdueInvoicesError) throw overdueInvoicesError;

      // Get Not Settled invoices with remaining amounts
      const { data: notSettledInvoices, error: notSettledInvoicesError } = await supabase
        .from('invoices')
        .select('id, amount, paid_amount, remaining_amount')
        .eq('accountant_status', 'Not Settled')
        .eq('project_id', projectId);

      if (notSettledInvoicesError) throw notSettledInvoicesError;

      // Get consultant payment counts filtered by project_id
      const { data: paidConsultantPayments, error: paidConsultantPaymentsError } = await supabase
        .from('consultant_payments')
        .select('id')
        .eq('status', 'Paid')
        .eq('project_id', projectId);

      if (paidConsultantPaymentsError) throw paidConsultantPaymentsError;

      const { data: notPaidConsultantPayments, error: notPaidConsultantPaymentsError } = await supabase
        .from('consultant_payments')
        .select('id')
        .eq('status', 'Pending')
        .eq('project_id', projectId);

      if (notPaidConsultantPaymentsError) throw notPaidConsultantPaymentsError;

      // Get advance counts filtered by project_id
      const { data: paidAdvances, error: paidAdvancesError } = await supabase
        .from('advances')
        .select('id')
        .eq('status', 'Paid')
        .eq('project_id', projectId);

      if (paidAdvancesError) throw paidAdvancesError;

      const { data: recoveredAdvances, error: recoveredAdvancesError } = await supabase
        .from('advances')
        .select('id')
        .eq('status', 'Recovered')
        .eq('project_id', projectId);

      if (recoveredAdvancesError) throw recoveredAdvancesError;

      // Get timesheet statistics filtered by project_id
      const { data: allTimesheets, error: timesheetsError } = await supabase
        .from('timesheets')
        .select('id')
        .eq('project_id', projectId);

      if (timesheetsError) throw timesheetsError;

      // Get all invoiced timesheet IDs for this project
      const { data: invoicedTimesheets, error: invoicedTimesheetsError } = await supabase
        .from('invoices')
        .select('timesheet_id')
        .eq('project_id', projectId);

      if (invoicedTimesheetsError) throw invoicedTimesheetsError;

      // Calculate timesheets that need invoicing
      const invoicedTimesheetIds = new Set(invoicedTimesheets?.map(inv => inv.timesheet_id) || []);
      const timesheetsNeedingInvoicing = allTimesheets?.filter(ts => !invoicedTimesheetIds.has(ts.id)) || [];

      // Calculate amounts for invoices
      const receivedAmount = receivedInvoices?.reduce((sum, invoice) => sum + (invoice.amount || 0), 0) || 0;
      const pendingAmount = pendingInvoices?.reduce((sum, invoice) => sum + (invoice.amount || 0), 0) || 0;
      const overdueAmount = overdueInvoices?.reduce((sum, invoice) => sum + (invoice.amount || 0), 0) || 0;

      // For Not Settled invoices, calculate paid amounts and remaining amounts separately
      const notSettledPaidAmount = notSettledInvoices?.reduce((sum, invoice) => {
        return sum + (invoice.paid_amount || 0);
      }, 0) || 0;

      const notSettledRemainingAmount = notSettledInvoices?.reduce((sum, invoice) => {
        return sum + (invoice.remaining_amount || (invoice.amount - (invoice.paid_amount || 0)));
      }, 0) || 0;

      // Pending = Pending amounts + Not Settled remaining amounts (NOT including overdue)
      const totalPendingCount = (pendingInvoices?.length || 0) + (notSettledInvoices?.length || 0);
      const totalPendingAmount = pendingAmount + notSettledRemainingAmount;

      return {
        // Consultants
        activeConsultants: activeConsultants?.length || 0,
        inactiveConsultants: inactiveConsultants?.length || 0,

        // Timesheets
        totalTimesheets: allTimesheets?.length || 0,
        timesheetsNeedingInvoicing: timesheetsNeedingInvoicing.length,

        // Invoices (using accountant_status with amounts)
        receivedInvoices: receivedInvoices?.length || 0,
        receivedAmount: receivedAmount + notSettledPaidAmount, // Include paid amounts from Not Settled invoices
        pendingInvoices: totalPendingCount,
        pendingAmount: totalPendingAmount,
        overdueInvoices: overdueInvoices?.length || 0,
        overdueAmount: overdueAmount,

        // Consultant Payouts
        paidConsultantPayouts: paidConsultantPayments?.length || 0,
        notPaidConsultantPayouts: notPaidConsultantPayments?.length || 0,

        // Advances
        paidAdvances: paidAdvances?.length || 0,
        receivedAdvances: recoveredAdvances?.length || 0
      };
    } catch (error) {
      return handleError(error, 'getDashboardStats');
    }
  }
};
