import { supabase } from '../lib/supabase';
import type {
  PlanTier,
  Subscription,
  SubscriptionWithDetails,
  SubscriptionInvoice,
  SubscriptionInvoiceWithDetails,
  ReminderLog,
  ReminderLogWithDetails,
  SubscriptionDashboardSummary,
  SubscriptionAccessCheck,
  SubscriptionMetrics,
  ExpiringSubscription,
  SubscriptionHealthScore,
  DiscountCode,
  RenewalReminderStatus
} from '../types/database';

// Generic error handler
const handleError = (error: any, operation: string) => {
  console.error(`❌ Subscription service error in ${operation}:`, error);
  throw error;
};

export const subscriptionService = {
  // Plan Tiers Management
  async getAllPlanTiers(): Promise<PlanTier[]> {
    try {
      const { data, error } = await supabase
        .from('plan_tiers')
        .select('*')
        .eq('is_active', true)
        .order('min_users', { ascending: true });

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getAllPlanTiers');
    }
  },

  async createPlanTier(tierData: Omit<PlanTier, 'id' | 'created_at' | 'updated_at'>): Promise<PlanTier> {
    try {
      const { data, error } = await supabase
        .from('plan_tiers')
        .insert([tierData])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createPlanTier');
    }
  },

  async updatePlanTier(id: string, updates: Partial<PlanTier>): Promise<PlanTier> {
    try {
      const { data, error } = await supabase
        .from('plan_tiers')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'updatePlanTier');
    }
  },

  // Subscriptions Management
  async getAllSubscriptions(): Promise<SubscriptionWithDetails[]> {
    try {
      const { data, error } = await supabase
        .from('subscriptions')
        .select(`
          *,
          client:projects(display_name),
          plan_tier:plan_tiers(*)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Filter to get only the most recent subscription per project
      const latestSubscriptionsMap = new Map<string, any>();

      (data || []).forEach((sub: any) => {
        const projectId = sub.project_id;
        const existing = latestSubscriptionsMap.get(projectId);

        // If no existing subscription for this project, or this one is newer, use it
        if (!existing || new Date(sub.created_at) > new Date(existing.created_at)) {
          latestSubscriptionsMap.set(projectId, sub);
        }
      });

      // Convert map to array of latest subscriptions only
      const latestSubscriptions = Array.from(latestSubscriptionsMap.values());

      console.log(`📊 [getAllSubscriptions] Filtered to ${latestSubscriptions.length} latest subscriptions (from ${data?.length || 0} total)`);

      // Transform data to include computed fields
      const subscriptions = await Promise.all(latestSubscriptions.map(async (sub: any) => {
        // Get current user count
        const { count: users_used } = await supabase
          .from('users')
          .select('*', { count: 'exact', head: true })
          .eq('project_id', sub.project_id) // Use project_id from subscriptions table
          .neq('role', 'super_admin')
          .eq('is_active', true);

        // Calculate days remaining
        const expiresAt = new Date(sub.expires_at);
        const now = new Date();
        const days_remaining = Math.ceil((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

        return {
          ...sub,
          client_name: sub.client?.display_name || 'Unknown',
          users_used: users_used || 0,
          days_remaining: days_remaining > 0 ? days_remaining : 0
        };
      }));

      return subscriptions;
    } catch (error) {
      return handleError(error, 'getAllSubscriptions');
    }
  },

  async getSubscriptionById(id: string): Promise<SubscriptionWithDetails | null> {
    try {
      const { data, error } = await supabase
        .from('subscriptions')
        .select(`
          *,
          client:projects(display_name),
          plan_tier:plan_tiers(*)
        `)
        .eq('id', id)
        .single();

      if (error) throw error;
      if (!data) return null;

      // Get current user count
      const { count: users_used } = await supabase
        .from('users')
        .select('*', { count: 'exact', head: true })
        .eq('project_id', data.project_id) // Use project_id from subscriptions table
        .neq('role', 'super_admin')
        .eq('is_active', true);

      // Calculate days remaining
      const expiresAt = new Date(data.expires_at);
      const now = new Date();
      const days_remaining = Math.ceil((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

      return {
        ...data,
        client_name: data.client?.display_name || 'Unknown',
        users_used: users_used || 0,
        days_remaining: days_remaining > 0 ? days_remaining : 0
      };
    } catch (error) {
      return handleError(error, 'getSubscriptionById');
    }
  },

  async createSubscription(subscriptionData: Omit<Subscription, 'id' | 'created_at' | 'updated_at'>): Promise<Subscription> {
    try {
      const { data, error } = await supabase
        .from('subscriptions')
        .insert([subscriptionData])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createSubscription');
    }
  },

  /**
   * Create subscription when assigning plan tier to project
   */
  async createSubscriptionForProject(projectId: string, planTierId: string, startDate?: Date): Promise<Subscription> {
    try {
      // Get plan tier details for date calculation
      const planTier = await this.getPlanTierById(planTierId);
      if (!planTier) {
        throw new Error('Plan tier not found');
      }

      // Calculate subscription dates
      const subscriptionStartDate = startDate || new Date();
      const subscriptionEndDate = this.calculateEndDate(subscriptionStartDate, planTier.billing_period);

      // Create subscription data
      const subscriptionData = {
        project_id: projectId, // Use project_id to match database schema
        plan_tier_id: planTierId,
        status: 'active' as const,
        payment_status: 'pending' as const, // Set valid payment status for new subscriptions
        start_date: subscriptionStartDate.toISOString().split('T')[0],
        end_date: subscriptionEndDate.toISOString().split('T')[0],
        user_cap: (planTier.max_consultants || 0) + (planTier.max_employees || 0),
        consultant_cap: planTier.max_consultants || 10,
        auto_renew: true,
        billing_cycle_day: subscriptionStartDate.getDate(),
        currency: 'USD',
        discount_percentage: 0,
        grace_period_days: 7,
        metadata: {
          created_via: 'plan_assignment',
          billing_period: planTier.billing_period,
          assigned_at: new Date().toISOString()
        }
      };

      return await this.createSubscription(subscriptionData);
    } catch (error) {
      return handleError(error, 'createSubscriptionForProject');
    }
  },

  /**
   * Update project's plan tier and create new subscription
   */
  async updateProjectPlanTier(projectId: string, newPlanTierId: string): Promise<Subscription> {
    try {
      // Check if project has existing active subscription
      const existingSubscriptions = await this.getSubscriptionsByProject(projectId);
      const activeSubscription = existingSubscriptions.find(sub => sub.status === 'active');

      // If there's an active subscription, mark it as cancelled
      if (activeSubscription) {
        await this.updateSubscription(activeSubscription.id, {
          status: 'cancelled',
          cancellation_reason: 'Plan tier changed',
          cancelled_at: new Date().toISOString()
        });
      }

      // Create new subscription with the new plan tier
      return await this.createSubscriptionForProject(projectId, newPlanTierId);
    } catch (error) {
      return handleError(error, 'updateProjectPlanTier');
    }
  },

  /**
   * Calculate end date based on billing period
   */
  calculateEndDate(startDate: Date, billingPeriod: string): Date {
    const endDate = new Date(startDate);

    switch (billingPeriod) {
      case 'monthly':
        endDate.setMonth(endDate.getMonth() + 1);
        break;
      case 'quarterly':
        endDate.setMonth(endDate.getMonth() + 3);
        break;
      case 'yearly':
        endDate.setFullYear(endDate.getFullYear() + 1);
        break;
      default:
        // Default to monthly if billing period is not recognized
        endDate.setMonth(endDate.getMonth() + 1);
    }

    return endDate;
  },

  /**
   * Calculate days until renewal/expiry
   */
  calculateDaysUntilRenewal(endDate: string): number {
    const today = new Date();
    today.setHours(0, 0, 0, 0); // Reset time to start of day for accurate calculation
    const expiry = new Date(endDate);
    expiry.setHours(0, 0, 0, 0); // Reset time to start of day
    const diffTime = expiry.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  },

  /**
   * Get subscription status based on dates and current status
   */
  getSubscriptionStatus(subscription: any): string {
    const daysRemaining = this.calculateDaysUntilRenewal(subscription.end_date);
    const currentStatus = subscription.status;

    // If manually set to suspended or cancelled, keep that status
    if (currentStatus === 'suspended' || currentStatus === 'cancelled') {
      return currentStatus;
    }

    // Determine status based on days remaining
    if (daysRemaining < 0) {
      return 'expired';
    } else if (daysRemaining <= 7) {
      return 'expiring';
    } else if (subscription.trial_end_date && new Date(subscription.trial_end_date) > new Date()) {
      return 'trial';
    } else {
      return 'active';
    }
  },

  /**
   * Update subscription statuses based on current dates
   */
  async updateSubscriptionStatuses(): Promise<{ updated: number; errors: string[] }> {
    try {
      const subscriptions = await this.getAllSubscriptionsWithDetails();
      let updated = 0;
      const errors: string[] = [];

      for (const subscription of subscriptions) {
        try {
          const newStatus = this.getSubscriptionStatus(subscription);

          // Only update if status has changed
          if (newStatus !== subscription.status) {
            await this.updateSubscription(subscription.id, {
              status: newStatus as any
            });
            updated++;
            console.log(`Updated subscription ${subscription.id} status from ${subscription.status} to ${newStatus}`);
          }
        } catch (error) {
          const errorMsg = `Failed to update subscription ${subscription.id}: ${error instanceof Error ? error.message : 'Unknown error'}`;
          errors.push(errorMsg);
          console.error(errorMsg);
        }
      }

      return { updated, errors };
    } catch (error) {
      return {
        updated: 0,
        errors: [`Failed to update subscription statuses: ${error instanceof Error ? error.message : 'Unknown error'}`]
      };
    }
  },

  /**
   * Get subscriptions expiring within specified days
   */
  async getExpiringSubscriptions(withinDays: number = 30): Promise<SubscriptionWithDetails[]> {
    try {
      const allSubscriptions = await this.getAllSubscriptionsWithDetails();

      return allSubscriptions.filter(sub => {
        const daysRemaining = sub.days_remaining || 0;
        return daysRemaining >= 0 && daysRemaining <= withinDays && sub.status === 'active';
      });
    } catch (error) {
      return handleError(error, 'getExpiringSubscriptions');
    }
  },

  /**
   * Get overdue subscriptions
   */
  async getOverdueSubscriptions(): Promise<SubscriptionWithDetails[]> {
    try {
      const allSubscriptions = await this.getAllSubscriptionsWithDetails();

      return allSubscriptions.filter(sub => {
        const daysRemaining = sub.days_remaining || 0;
        return daysRemaining < 0;
      });
    } catch (error) {
      return handleError(error, 'getOverdueSubscriptions');
    }
  },

  /**
   * Calculate next billing date based on current subscription
   */
  calculateNextBillingDate(subscription: any): Date {
    const endDate = new Date(subscription.end_date);
    const planTier = subscription.plan_tier;

    if (!planTier) {
      // Default to monthly if no plan tier info
      endDate.setMonth(endDate.getMonth() + 1);
      return endDate;
    }

    return this.calculateEndDate(endDate, planTier.billing_period);
  },

  /**
   * Renew subscription for another billing period
   */
  async renewSubscription(subscriptionId: string): Promise<Subscription> {
    try {
      const subscription = await this.getSubscriptionById(subscriptionId);
      if (!subscription) {
        throw new Error('Subscription not found');
      }

      const newEndDate = this.calculateNextBillingDate(subscription);

      const updates = {
        end_date: newEndDate.toISOString().split('T')[0],
        status: 'active' as const,
        suspension_reason: null,
        suspended_at: null,
        metadata: {
          ...subscription.metadata,
          last_renewed: new Date().toISOString(),
          renewal_method: 'manual'
        }
      };

      return await this.updateSubscription(subscriptionId, updates);
    } catch (error) {
      return handleError(error, 'renewSubscription');
    }
  },

  /**
   * Get all subscriptions with detailed project and plan tier information
   * Returns only the most recent subscription per project
   */
  async getAllSubscriptionsWithDetails(): Promise<SubscriptionWithDetails[]> {
    try {
      const { data, error } = await supabase
        .from('subscriptions')
        .select(`
          *,
          client:projects(id, display_name, company_email),
          plan_tier:plan_tiers(*)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Filter to get only the most recent subscription per project
      const latestSubscriptionsMap = new Map<string, any>();

      (data || []).forEach((sub: any) => {
        const projectId = sub.project_id;
        const existing = latestSubscriptionsMap.get(projectId);

        // If no existing subscription for this project, or this one is newer, use it
        if (!existing || new Date(sub.created_at) > new Date(existing.created_at)) {
          latestSubscriptionsMap.set(projectId, sub);
        }
      });

      // Convert map to array of latest subscriptions only
      const latestSubscriptions = Array.from(latestSubscriptionsMap.values());

      console.log(`📊 [getAllSubscriptionsWithDetails] Filtered to ${latestSubscriptions.length} latest subscriptions (from ${data?.length || 0} total)`);

      // Transform data to include computed fields
      const subscriptions = await Promise.all(latestSubscriptions.map(async (sub: any) => {
        // Get current user count for this project
        const { count: users_used } = await supabase
          .from('users')
          .select('*', { count: 'exact', head: true })
          .eq('project_id', sub.project_id) // Use project_id from subscriptions table
          .neq('role', 'super_admin')
          .eq('is_active', true);

        // Calculate days remaining
        const days_remaining = this.calculateDaysUntilRenewal(sub.end_date);

        return {
          ...sub,
          client_name: sub.client?.display_name || 'Unknown Project',
          users_used: users_used || 0,
          user_cap: (sub.plan_tier?.max_consultants || 0) + (sub.plan_tier?.max_employees || 0),
          days_remaining
        };
      }));

      return subscriptions;
    } catch (error) {
      return handleError(error, 'getAllSubscriptionsWithDetails');
    }
  },

  async updateSubscription(id: string, updates: Partial<Subscription>): Promise<Subscription> {
    try {
      const { data, error } = await supabase
        .from('subscriptions')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'updateSubscription');
    }
  },

  /**
   * Synchronize subscription caps with plan tier limits
   * This ensures that subscription caps match the current plan tier limits
   */
  async syncSubscriptionWithPlanTierLimits(subscriptionId: string): Promise<Subscription> {
    try {
      // Get subscription with plan tier details
      const { data: subscription, error } = await supabase
        .from('subscriptions')
        .select('*, plan_tier:plan_tiers(max_consultants, max_employees, name)')
        .eq('id', subscriptionId)
        .single();

      if (error) throw error;

      const planTier = subscription.plan_tier as any;
      if (!planTier) {
        throw new Error('Plan tier not found for subscription');
      }

      // Update subscription caps to match plan tier limits
      const updates = {
        consultant_cap: planTier.max_consultants,
        user_cap: (planTier.max_consultants || 0) + (planTier.max_employees || 0),
        metadata: {
          ...subscription.metadata,
          last_sync_with_plan_tier: new Date().toISOString(),
          plan_tier_name: planTier.name,
          plan_tier_limits: {
            max_consultants: planTier.max_consultants,
            max_employees: planTier.max_employees
          }
        }
      };

      console.log(`📋 Syncing subscription ${subscriptionId} with plan tier "${planTier.name}": ${planTier.max_consultants} consultants, ${planTier.max_employees} employees`);

      return await this.updateSubscription(subscriptionId, updates);
    } catch (error) {
      return handleError(error, 'syncSubscriptionWithPlanTierLimits');
    }
  },

  /**
   * Synchronize all active subscriptions with their plan tier limits
   * Useful for fixing existing data inconsistencies
   */
  async syncAllSubscriptionsWithPlanTierLimits(): Promise<{ updated: number; errors: string[] }> {
    try {
      const { data: subscriptions, error } = await supabase
        .from('subscriptions')
        .select('id, plan_tier:plan_tiers(max_consultants, max_employees, name)')
        .in('status', ['active', 'trial', 'expiring']);

      if (error) throw error;

      let updated = 0;
      const errors: string[] = [];

      for (const subscription of subscriptions) {
        try {
          await this.syncSubscriptionWithPlanTierLimits(subscription.id);
          updated++;
        } catch (error) {
          const errorMsg = `Failed to sync subscription ${subscription.id}: ${error instanceof Error ? error.message : 'Unknown error'}`;
          errors.push(errorMsg);
          console.error(errorMsg);
        }
      }

      console.log(`📋 Synchronized ${updated} subscriptions with plan tier limits`);
      return { updated, errors };
    } catch (error) {
      return handleError(error, 'syncAllSubscriptionsWithPlanTierLimits');
    }
  },

  /**
   * Get all subscriptions for a specific project
   */
  async getSubscriptionsByProject(projectId: string): Promise<Subscription[]> {
    try {
      const { data, error } = await supabase
        .from('subscriptions')
        .select('*')
        .eq('project_id', projectId) // Use project_id to match database schema
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getSubscriptionsByProject');
    }
  },

  /**
   * Get plan tier by ID
   */
  async getPlanTierById(id: string): Promise<PlanTier | null> {
    try {
      const { data, error } = await supabase
        .from('plan_tiers')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          return null; // No rows returned
        }
        throw error;
      }
      return data;
    } catch (error) {
      return handleError(error, 'getPlanTierById');
    }
  },

  // Subscription Access Check
  async checkSubscriptionAccess(projectId: string, userRole?: string): Promise<SubscriptionAccessCheck> {
    try {
      const { data, error } = await supabase
        .rpc('check_subscription_access', {
          project_uuid: projectId,
          user_role: userRole || null
        });

      if (error) throw error;
      return data[0] || {
        access_allowed: false,
        subscription_status: 'no_subscription',
        user_cap: 0,
        users_used: 0,
        reason: 'No subscription found'
      };
    } catch (error) {
      return handleError(error, 'checkSubscriptionAccess');
    }
  },

  // Dashboard Summary
  async getDashboardSummary(currency: 'USD' | 'INR' = 'USD'): Promise<SubscriptionDashboardSummary> {
    try {
      const { data, error } = await supabase
        .rpc('get_subscription_dashboard_summary', {
          currency_filter: currency
        });

      if (error) throw error;
      return data[0] || {
        total_subscriptions: 0,
        active_subscriptions: 0,
        expiring_soon_subscriptions: 0,
        suspended_subscriptions: 0,
        total_revenue: 0,
        monthly_revenue: 0
      };
    } catch (error) {
      return handleError(error, 'getDashboardSummary');
    }
  },

  // Subscription Invoices Management
  async getAllSubscriptionInvoices(): Promise<SubscriptionInvoiceWithDetails[]> {
    try {
      const { data, error } = await supabase
        .from('subscription_invoices')
        .select(`
          *,
          client:projects(display_name),
          subscription:subscriptions(*)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return (data || []).map((invoice: any) => ({
        ...invoice,
        client_name: invoice.client?.display_name || 'Unknown'
      }));
    } catch (error) {
      return handleError(error, 'getAllSubscriptionInvoices');
    }
  },

  async getSubscriptionInvoiceById(id: string): Promise<SubscriptionInvoiceWithDetails | null> {
    try {
      const { data, error } = await supabase
        .from('subscription_invoices')
        .select(`
          *,
          client:projects(display_name),
          subscription:subscriptions(*)
        `)
        .eq('id', id)
        .single();

      if (error) throw error;
      if (!data) return null;

      return {
        ...data,
        client_name: data.client?.display_name || 'Unknown'
      };
    } catch (error) {
      return handleError(error, 'getSubscriptionInvoiceById');
    }
  },

  async createSubscriptionInvoice(invoiceData: Omit<SubscriptionInvoice, 'id' | 'invoice_no' | 'created_at' | 'updated_at'>): Promise<SubscriptionInvoice> {
    try {
      // Generate invoice number
      const { data: invoiceNumber, error: numberError } = await supabase
        .rpc('generate_subscription_invoice_number');

      if (numberError) throw numberError;

      const { data, error } = await supabase
        .from('subscription_invoices')
        .insert([{
          ...invoiceData,
          invoice_no: invoiceNumber
        }])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createSubscriptionInvoice');
    }
  },

  async updateSubscriptionInvoice(id: string, updates: Partial<SubscriptionInvoice>): Promise<SubscriptionInvoice> {
    try {
      const { data, error } = await supabase
        .from('subscription_invoices')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'updateSubscriptionInvoice');
    }
  },

  async markInvoiceAsSent(id: string): Promise<SubscriptionInvoice> {
    try {
      const { data, error } = await supabase
        .from('subscription_invoices')
        .update({
          status: 'sent',
          sent_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'markInvoiceAsSent');
    }
  },

  async markInvoiceAsPaid(id: string): Promise<SubscriptionInvoice> {
    try {
      const { data, error } = await supabase
        .from('subscription_invoices')
        .update({
          status: 'paid',
          paid_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      // If invoice is paid, check if we need to unsuspend the subscription
      if (data) {
        const subscription = await this.getSubscriptionById(data.subscription_id);
        if (subscription && subscription.status === 'suspended') {
          await this.updateSubscription(data.subscription_id, { status: 'active' });
        }
      }

      return data;
    } catch (error) {
      return handleError(error, 'markInvoiceAsPaid');
    }
  },

  // Reminder Logs
  async getReminderLogs(subscriptionId?: string): Promise<ReminderLogWithDetails[]> {
    try {
      let query = supabase
        .from('reminder_logs')
        .select(`
          *,
          subscription:subscriptions(
            *,
            client:projects(display_name),
            plan_tier:plan_tiers(*)
          )
        `)
        .order('sent_at', { ascending: false });

      if (subscriptionId) {
        query = query.eq('subscription_id', subscriptionId);
      }

      const { data, error } = await query;

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getReminderLogs');
    }
  },

  async createReminderLog(logData: Omit<ReminderLog, 'id' | 'sent_at' | 'created_at'>): Promise<ReminderLog> {
    try {
      const { data, error } = await supabase
        .from('reminder_logs')
        .insert([logData])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      return handleError(error, 'createReminderLog');
    }
  },

  // Utility Methods for Testing
  /**
   * Format date as MM/DD/YYYY (US format)
   */
  formatDateUS(date: Date): string {
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    const year = date.getFullYear();
    return `${month}/${day}/${year}`;
  },

  /**
   * Get Eastern timezone (EST/EDT) based on date
   */
  getEasternTimezone(date: Date): 'EST' | 'EDT' {
    const month = date.getMonth() + 1; // 1-based month
    const day = date.getDate();

    // DST runs from 2nd Sunday in March to 1st Sunday in November
    // Simplified check: March 8+ to November 1-
    if (month > 3 && month < 11) {
      return 'EDT';
    } else if (month === 3 && day >= 8) {
      return 'EDT';
    } else if (month === 11 && day < 1) {
      return 'EDT';
    } else {
      return 'EST';
    }
  },

  /**
   * Calculate days remaining until expiry
   */
  calculateDaysRemaining(currentDate: Date, expiryDate: Date): number {
    const timeDiff = expiryDate.getTime() - currentDate.getTime();
    return Math.ceil(timeDiff / (1000 * 60 * 60 * 24));
  },

  /**
   * Determine subscription status based on expiry and current status
   */
  determineSubscriptionStatus(subscription: any): string {
    const now = new Date();
    const expiryDate = new Date(subscription.expires_at);
    const daysRemaining = this.calculateDaysRemaining(now, expiryDate);

    if (subscription.status === 'suspended') {
      return 'suspended';
    } else if (daysRemaining < 0) {
      return 'expired';
    } else if (daysRemaining <= 14) {
      return 'expiring';
    } else {
      return 'active';
    }
  },

  /**
   * Convert currency amounts
   */
  convertCurrency(amount: number, fromCurrency: 'USD' | 'INR', toCurrency: 'USD' | 'INR', rate: number): number {
    if (fromCurrency === toCurrency) return amount;

    if (fromCurrency === 'USD' && toCurrency === 'INR') {
      return amount * rate;
    } else if (fromCurrency === 'INR' && toCurrency === 'USD') {
      return amount / rate;
    }

    return amount;
  },

  /**
   * Generate invoice number in format SUB-YYYY-MM-NNNN
   */
  generateInvoiceNumber(date: Date, sequenceNumber: number): string {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const sequence = sequenceNumber.toString().padStart(4, '0');
    return `SUB-${year}-${month}-${sequence}`;
  },

  /**
   * Check if reminder should be sent for given days remaining
   */
  shouldSendReminder(daysRemaining: number, reminderDays: number[]): boolean {
    return reminderDays.includes(daysRemaining) && daysRemaining > 0;
  },

  /**
   * Check if reminder has already been sent
   */
  hasReminderBeenSent(daysRemaining: number, existingReminders: any[]): boolean {
    return existingReminders.some(reminder => reminder.days_before_expiry === daysRemaining);
  },

  /**
   * Reactivate suspended subscription
   */
  async reactivateSubscription(subscriptionId: string): Promise<Subscription> {
    try {
      return await this.updateSubscription(subscriptionId, {
        status: 'active',
        updated_at: new Date().toISOString()
      });
    } catch (error) {
      return handleError(error, 'reactivateSubscription');
    }
  },

  // =====================================================
  // ENHANCED SUBSCRIPTION ANALYTICS
  // =====================================================

  /**
   * Get comprehensive subscription metrics
   */
  async getSubscriptionMetrics(dateRange?: { start: string; end: string }): Promise<SubscriptionMetrics[]> {
    try {
      let query = supabase
        .from('subscription_metrics')
        .select('*')
        .order('metric_date', { ascending: false });

      if (dateRange) {
        query = query
          .gte('metric_date', dateRange.start)
          .lte('metric_date', dateRange.end);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getSubscriptionMetrics');
    }
  },



  /**
   * Calculate subscription health score
   */
  async getSubscriptionHealthScore(subscriptionId: string): Promise<SubscriptionHealthScore | null> {
    try {
      const { data, error } = await supabase
        .rpc('get_subscription_health_score', { subscription_uuid: subscriptionId });

      if (error) throw error;

      if (!data) return null;

      // Enhanced health score calculation with additional factors
      const subscription = await this.getSubscriptionById(subscriptionId);
      if (!subscription) return null;

      const endDate = new Date(subscription.end_date);
      const today = new Date();
      const daysToExpiry = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

      // Get usage percentage
      const usagePercentage = subscription.user_cap > 0 ?
        (subscription.users_used || 0) / subscription.user_cap * 100 : 0;

      // Determine risk level
      let riskLevel: 'low' | 'medium' | 'high' | 'critical' = 'low';
      if (data < 30) riskLevel = 'critical';
      else if (data < 50) riskLevel = 'high';
      else if (data < 70) riskLevel = 'medium';

      // Generate recommendations
      const recommendations: string[] = [];
      if (daysToExpiry <= 7) {
        recommendations.push('Urgent: Subscription expires soon - contact customer immediately');
      }
      if (usagePercentage > 90) {
        recommendations.push('Customer is near user limit - suggest upgrade');
      }
      if (!subscription.auto_renew) {
        recommendations.push('Auto-renewal is disabled - follow up on renewal intentions');
      }

      return {
        subscription_id: subscriptionId,
        health_score: data,
        risk_level: riskLevel,
        factors: {
          days_to_expiry: daysToExpiry,
          payment_history: 85, // Placeholder - would calculate from invoice history
          usage_percentage: usagePercentage,
          support_tickets: 0 // Placeholder - would integrate with support system
        },
        recommendations
      };
    } catch (error) {
      return handleError(error, 'getSubscriptionHealthScore');
    }
  },

  /**
   * Get subscription analytics for dashboard charts
   */
  async getSubscriptionAnalytics(): Promise<any> {
    try {
      const { data, error } = await supabase
        .from('subscription_analytics')
        .select('*')
        .order('month', { ascending: false })
        .limit(12);

      if (error) throw error;
      return data || [];
    } catch (error) {
      return handleError(error, 'getSubscriptionAnalytics');
    }
  },

  /**
   * Refresh subscription analytics materialized view
   */
  async refreshAnalytics(): Promise<void> {
    try {
      const { error } = await supabase.rpc('refresh_subscription_analytics');
      if (error) throw error;
    } catch (error) {
      return handleError(error, 'refreshAnalytics');
    }
  },

  /**
   * Get renewal reminder status for a subscription
   */
  async getRenewalReminderStatus(subscriptionId: string): Promise<RenewalReminderStatus> {
    try {
      const { data, error } = await supabase
        .from('renewal_reminders')
        .select('reminder_type, sent_at, email_status')
        .eq('subscription_id', subscriptionId)
        .eq('email_status', 'sent')
        .order('sent_at', { ascending: false });

      if (error) throw error;

      const status: RenewalReminderStatus = {
        reminder_10_days_sent: false,
        reminder_5_days_sent: false,
        reminder_3_days_sent: false,
        total_reminders_sent: data?.length || 0
      };

      if (data) {
        for (const reminder of data) {
          switch (reminder.reminder_type) {
            case '10_days':
              status.reminder_10_days_sent = true;
              status.reminder_10_days_sent_at = reminder.sent_at;
              break;
            case '5_days':
              status.reminder_5_days_sent = true;
              status.reminder_5_days_sent_at = reminder.sent_at;
              break;
            case '3_days':
              status.reminder_3_days_sent = true;
              status.reminder_3_days_sent_at = reminder.sent_at;
              break;
          }
        }

        // Set last reminder type
        if (data.length > 0) {
          status.last_reminder_type = data[0].reminder_type as '10_days' | '5_days' | '3_days';
        }
      }

      return status;
    } catch (error) {
      return handleError(error, 'getRenewalReminderStatus');
    }
  },

  /**
   * Trigger renewal reminder emails manually
   */
  async triggerRenewalReminders(): Promise<any> {
    try {
      const response = await fetch(`${supabase.supabaseUrl}/functions/v1/send-renewal-reminders`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${supabase.supabaseKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({})
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      return handleError(error, 'triggerRenewalReminders');
    }
  },

  /**
   * Trigger subscription expiry enforcement manually
   */
  async triggerExpiryEnforcement(): Promise<any> {
    try {
      const { data, error } = await supabase.rpc('update_subscription_statuses');

      if (error) throw error;

      return data;
    } catch (error) {
      return handleError(error, 'triggerExpiryEnforcement');
    }
  },

};
