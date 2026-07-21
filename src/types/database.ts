// Database types for the consultant operations system

// Multi-tenant project interface
export interface Project {
  id: string;
  name: string;
  display_name: string;
  description?: string;
  invoice_prefix: string;
  logo_url?: string;
  company_address?: string;
  company_email?: string;
  company_phone?: string;
  max_consultants: number;
  max_employees: number;
  is_active: boolean;
  suspended_at?: string | null;
  suspension_reason?: string | null;
  suspended_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateProjectData {
  name: string;
  display_name: string;
  description?: string;
  invoice_prefix: string;
  logo_url?: string;
  company_address?: string;
  company_email?: string;
  company_phone?: string;
  max_consultants?: number;
  max_employees?: number;
  is_active?: boolean;
}

export interface ProjectSettings {
  id: string;
  project_id: string;
  key: string;
  value?: string;
  description?: string;
  created_at: string;
  updated_at: string;
}

// Project statistics and user limits
export interface ProjectUserCounts {
  consultant_count: number;
  employee_count: number;
  admin_count: number;
  total_users: number;
}

export interface ProjectLimitsSummary {
  project_id: string;
  project_name: string;
  max_consultants: number;
  max_employees: number;
  current_consultants: number;
  current_employees: number;
  consultants_remaining: number;
  employees_remaining: number;
  consultants_usage_percent: number;
  employees_usage_percent: number;
}

// Additional Subscription Management Types (to complement existing interfaces)

export interface SubscriptionDashboardSummary {
  total_revenue: number;
  active_subscriptions: number;
  trial_subscriptions: number;
  expiring_soon_subscriptions: number;
  suspended_subscriptions: number;
  monthly_revenue: number;
  churn_rate: number;
  growth_rate: number;
  average_revenue_per_user: number;
}

export interface ExpiringSubscription {
  id: string;
  client_name: string;
  plan_tier_name: string;
  end_date: string;
  days_remaining: number;
  users_used: number;
  user_cap: number;
  auto_renew: boolean;
}

export interface SubscriptionMetrics {
  date: string;
  new_subscriptions: number;
  cancelled_subscriptions: number;
  revenue_usd: number;
  revenue_inr: number;
  active_subscriptions: number;
  churn_rate: number;
}

export interface SubscriptionHealthScore {
  subscription_id: string;
  health_score: number;
  risk_factors: string[];
  recommendations: string[];
}



// Admin creation data for Super Admin portal
export interface CreateProjectAdminData {
  username: string;
  email: string;
  password: string;
  full_name: string;
  project_id: string;
}

// Enhanced project creation with admin and limits
export interface CreateProjectWithAdminData extends CreateProjectData {
  admin_username: string;
  admin_email: string;
  admin_password: string;
  admin_full_name: string;
}

export interface User {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  full_name: string;
  role: 'super_admin' | 'admin' | 'hr' | 'accountant' | 'immigration_manager';
  project_id?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserWithoutPassword {
  id: string;
  username: string;
  email: string;
  full_name: string;
  role: 'super_admin' | 'admin' | 'hr' | 'accountant' | 'immigration_manager';
  project_id?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateUserData {
  username: string;
  email: string;
  password: string;
  full_name: string;
  role: 'super_admin' | 'admin' | 'hr' | 'accountant' | 'immigration_manager';
  project_id?: string;
  is_active?: boolean;
  supabase_user_id?: string;
}

export interface Company {
  id: string;
  name: string;
  address: string;
  project_id: string;
  created_at: string;
  updated_at: string;
}

export interface CompanyContact {
  id: string;
  company_id: string;
  project_id: string;
  contact_person_name?: string;
  email: string;
  phone?: string;
  notes?: string;
  created_at: string;
}

export interface Consultant {
  id: string;
  name: string; // Kept for backward compatibility - auto-generated from first_name + last_name
  first_name: string;
  last_name?: string;
  email: string;
  phone: string;
  address?: string;
  company_id: string;
  project_id: string;
  start_date: string;
  end_date?: string;
  status: 'Active' | 'Inactive' | 'Not Started' | 'Waiting for Payment' | 'Contract End' | 'On Hold';
  frequency: 'Weekly' | 'Bi-weekly' | 'Monthly';
  pay_rate: number;
  consultant_rate: number;
  adp_charges: number;
  payment_terms: 'Net 15' | 'Net 30' | 'Net 45' | 'Net 60';
  location: 'India' | 'USA';
  created_at: string;
  updated_at: string;
}

export interface Timesheet {
  id: string;
  consultant_id: string;
  project_id: string;
  period_start: string;
  period_end: string;
  hours_worked: number;
  pay_rate_snapshot: number;
  consultant_rate_snapshot: number;
  adp_charges_snapshot: number;
  total_billed: number;
  consultant_cost: number;
  project_profit: number;
  payment_received: 'Received' | 'Pending' | 'Not Received' | 'Not Settled';
  vendor_payment_date?: string;
  consultant_paid: 'Paid' | 'Pending';
  consultant_payment_date?: string;
  pay_location: 'India' | 'US';
  work_status: 'Working' | 'Absent';
  frequency_snapshot: 'Weekly' | 'Bi-weekly' | 'Monthly'; // Snapshot of consultant frequency at timesheet creation time
  compliance_period: string; // Format: YYYY-MM, tracks which month this timesheet counts towards for compliance
  required_count?: number; // Auto-calculated based on consultant frequency and start date within the compliance period (calendar weeks for Weekly, 2-week periods for Bi-weekly, 1 for Monthly)
  pending_count?: number; // Tracks remaining timesheets needed for compliance
  comments?: string;
  created_at: string;
  updated_at: string;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  consultant_id: string;
  timesheet_id: string;
  project_id: string;
  invoice_date: string;
  period_start: string;
  period_end: string;
  hours: number;
  amount: number;
  payment_terms: string;
  due_date: string;
  payment_status: 'Pending' | 'Received' | 'Overdue' | 'Not Settled';
  payment_received_date?: string;
  accountant_status: 'Pending' | 'Received' | 'Overdue' | 'Not Settled';
  comment?: string;
  not_settled_date?: string;
  paid_amount?: number;
  remaining_amount?: number;
  reminders_sent: number;
  last_reminder_date?: string;
  reminder_10_days_sent: boolean;
  reminder_1_day_sent: boolean;
  overdue_reminder_last_sent_date?: string;
  created_at: string;
  updated_at: string;
}

export interface ConsultantPayment {
  id: string;
  consultant_id: string;
  project_id: string;
  period_month: string;
  hours?: number;
  pay_rate_usd?: number;
  gross_usd: number;
  tax_percentage: number;
  net_usd?: number;
  fx_rate: number;
  gross_inr: number; // Generated column: gross_usd * fx_rate
  net_inr?: number;
  advance_deduction?: number; // Added field that exists in database
  payment_date?: string;
  pay_location: 'India' | 'USA' | 'Other';
  status: 'Paid' | 'Pending'; // Database constraint only allows 'Paid' and 'Pending'
  comments?: string;
  created_at: string;
  updated_at: string;
}

export interface Employee {
  id: string;
  name: string;
  email: string;
  phone?: string;
  employee_id?: string;
  department?: string;
  designation?: string;
  project_id: string;
  is_active: boolean;
  location: 'India' | 'USA';
  created_at: string;
  updated_at: string;
}

export interface EmployeeSalary {
  id: string;
  employee_name?: string;
  project_id: string;
  month: string;
  gross_usd: number;
  tax_percentage: number;
  net_usd: number;
  fx_rate: number;
  gross_inr: number;
  payment_date?: string;
  place: 'India' | 'USA';
  status: 'Paid' | 'Received';
  comments?: string;
  created_at: string;
  updated_at: string;
}

export interface Advance {
  id: string;
  person_type: 'Consultant' | 'Employee';
  person_id: string;
  project_id: string;
  employee_name?: string; // For manual employee name input
  amount: number; // Kept for backward compatibility
  currency_type: 'USD' | 'INR';
  amount_usd?: number;
  amount_inr?: number;
  status: 'Recovered' | 'Paid'; // Database constraint only allows 'Paid' and 'Recovered'
  reason: string;
  date: string;
  comments?: string;
  created_at: string;
  updated_at: string;
}

export interface Comment {
  id: string;
  entity_type: string;
  entity_id: string;
  project_id: string;
  user_id?: string;
  comment: string;
  created_at: string;
}

export interface Setting {
  id: string;
  project_id: string;
  key: string;
  value?: string;
  description?: string;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  user_id?: string;
  project_id: string;
  action: string;
  entity_type: string;
  entity_id?: string;
  old_values?: Record<string, any>;
  new_values?: Record<string, any>;
  details?: Record<string, any>;
  ip_address?: string;
  user_agent?: string;
  created_at: string;
}

export interface FileAttachment {
  id: string;
  entity_type: string;
  entity_id: string;
  project_id: string;
  file_name: string;
  file_path: string;
  file_size?: number;
  mime_type?: string;
  uploaded_by?: string;
  created_at: string;
}

export interface FxRate {
  id: string;
  from_currency: string;
  to_currency: string;
  rate: number;
  date: string;
  source: string;
  created_at: string;
  updated_at: string;
}

export interface GreenCardTracking {
  id: string;
  consultant_id: string;
  project_id: string;
  gc_category: 'EB1' | 'EB2' | 'EB2-NIW' | 'EB3';
  priority_date?: string;
  case_number?: string;
  job_title?: string;
  perm_status: 'Not Filed' | 'Filed' | 'Approved' | 'Denied';
  i140_status: string; // Changed to string to accept any USCIS API response text
  i485_status: string; // Changed to string to accept any USCIS API response text
  // Enhanced I-140 fields
  i140_case_number?: string;
  i140_case_status?: string;
  i140_date_of_filing?: string;
  i140_last_modified_date?: string;
  // Enhanced I-485 fields
  i485_case_number?: string;
  i485_case_status?: string;
  i485_date_of_filing?: string;
  i485_last_modified_date?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface H1BTracking {
  id: string;
  consultant_id: string;
  project_id: string;
  consultant_email?: string;
  date_of_filing: string;
  petition_type: 'New' | 'Amendment/Extension' | 'Transfer';
  designation_of_applicant: string;
  client_address?: string;
  home_address?: string;
  wages?: number;
  consultant_status: 'Active' | 'Inactive';
  location: 'India' | 'USA';
  withdrawal_status: 'Done' | 'Pending';
  receipt_number?: string;
  case_status?: string;
  status: 'Filed' | 'Approved' | 'RFE' | 'Denied' | 'Withdrawn';
  status_last_updated?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

// USCIS API Response Types
export interface USCISCaseStatusResponse {
  success: boolean;
  receiptNumber?: string;
  caseStatus?: string;
  formType?: string;
  dateOfReceipt?: string;
  lastUpdatedDate?: string;
  error?: string;
  timestamp: string;
}

// Extended types with joined data for UI components
export interface ConsultantWithCompany extends Consultant {
  company?: Company;
  company_contacts?: CompanyContact[];
}

export interface TimesheetWithConsultant extends Timesheet {
  consultant?: Consultant & {
    company?: Company;
  };
  consultant_name?: string;
}

export interface InvoiceWithDetails extends Invoice {
  consultant?: Consultant;
  consultant_name?: string;
  company_name?: string;
  consultant_status?: string;
  pay_rate?: number;
  hours_worked?: number;
  project_profit?: number;
  timesheet?: Timesheet;
  days_pending?: number;
}

export interface ConsultantPaymentWithDetails extends ConsultantPayment {
  consultant?: Consultant;
  consultant_name?: string;
}

export interface EmployeeSalaryWithDetails extends EmployeeSalary {
  employee?: Employee;
  employee_name?: string;
}

export interface AdvanceWithDetails extends Advance {
  person_name?: string;
}

export interface CommentWithUser extends Comment {
  user?: User;
  user_name?: string;
}

export interface GreenCardTrackingWithConsultant extends GreenCardTracking {
  consultant?: Consultant;
  consultant_name?: string;
}

export interface H1BTrackingWithConsultant extends H1BTracking {
  consultant?: Consultant;
  consultant_name?: string;
}

// Enhanced Subscription-related types
export interface PlanTier {
  id: string;
  name: string;
  description?: string;
  max_consultants: number;  // Maximum consultants allowed
  max_employees: number;    // Maximum employees allowed
  price_usd: number;
  price_inr: number;
  billing_period: 'monthly' | 'quarterly' | 'yearly';
  currency?: 'USD' | 'INR';  // Primary currency for the plan tier
  features?: any[];  // Made optional to match database
  is_active?: boolean;
  is_default?: boolean;
  sort_order?: number;
  version?: number;
  metadata?: Record<string, any>;
  created_at?: string;
  updated_at?: string;
}

export interface Subscription {
  id: string;
  project_id: string; // Database column name (references projects.id)
  plan_tier_id: string;
  status: 'trial' | 'active' | 'expiring' | 'expired' | 'suspended' | 'cancelled' | 'pending';
  start_date: string;
  end_date: string;
  trial_end_date?: string;
  auto_renew: boolean;
  billing_cycle_day: number;
  discount_percentage: number;
  grace_period_days: number;
  suspension_reason?: string;
  cancellation_reason?: string;
  cancelled_at?: string;
  suspended_at?: string;
  last_reminder_sent?: string;
  reminder_count?: number;
  payment_status?: 'paid' | 'unpaid' | 'pending' | 'overdue';
  last_invoice_sent_date?: string;
  last_payment_date?: string;
  currency?: 'USD' | 'INR';
  metadata?: Record<string, any>;
  created_at?: string;
  updated_at?: string;
}

export interface SubscriptionWithDetails extends Subscription {
  client_name: string;
  plan_tier: PlanTier;
  users_used: number;
  user_cap: number;
  days_remaining?: number;
  client_status?: 'active' | 'suspended';
  renewal_status?: 'paid' | 'unpaid' | 'invoice_sent' | 'expiring_soon';
  reminder_status?: RenewalReminderStatus;
}

export interface RenewalReminderStatus {
  reminder_10_days_sent?: boolean;
  reminder_10_days_sent_at?: string;
  reminder_5_days_sent?: boolean;
  reminder_5_days_sent_at?: string;
  reminder_3_days_sent?: boolean;
  reminder_3_days_sent_at?: string;
  last_reminder_type?: '10_days' | '5_days' | '3_days';
  total_reminders_sent?: number;
}

export interface SubscriptionInvoice {
  id: string;
  subscription_id: string;
  invoice_number: string;
  invoice_type: 'subscription' | 'upgrade' | 'downgrade' | 'proration' | 'refund';
  amount_usd: number;
  amount_inr: number;
  currency: 'USD' | 'INR';
  exchange_rate: number;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  tax_rate: number;
  total_amount: number;
  status: 'draft' | 'sent' | 'viewed' | 'paid' | 'overdue' | 'cancelled' | 'refunded';
  billing_period_start: string;
  billing_period_end: string;
  due_date: string;
  sent_at?: string;
  viewed_at?: string;
  paid_at?: string;
  payment_method?: string;
  payment_reference?: string;
  payment_gateway?: string;
  payment_gateway_fee: number;
  refund_amount: number;
  refund_reason?: string;
  notes?: string;
  tier_snapshot: Record<string, any>;
  client_snapshot: Record<string, any>;
  line_items: Array<Record<string, any>>;
  metadata: Record<string, any>;
  pdf_url?: string; // Public download URL for the generated invoice PDF
  created_at: string;
  updated_at: string;
  created_by?: string;
}

export interface SubscriptionInvoiceWithDetails extends SubscriptionInvoice {
  client_name: string;
  subscription: Subscription;
}

export interface ReminderLog {
  id: string;
  subscription_id: string;
  reminder_type: 'renewal' | 'expiry' | 'overdue' | 'suspension' | 'trial_ending';
  days_before_expiry: number;
  recipient_email: string;
  cc_emails?: string[];
  subject: string;
  template_used?: string;
  delivery_status: 'pending' | 'sent' | 'delivered' | 'failed' | 'bounced';
  delivery_attempts: number;
  last_attempt_at?: string;
  delivered_at?: string;
  opened_at?: string;
  clicked_at?: string;
  bounce_reason?: string;
  error_message?: string;
  email_provider?: string;
  message_id?: string;
  metadata: Record<string, any>;
  sent_at: string;
  created_at: string;
}

export interface ReminderLogWithDetails extends ReminderLog {
  subscription: SubscriptionWithDetails;
}

export interface SubscriptionAuditEvent {
  id: string;
  subscription_id?: string;
  invoice_id?: string;
  tier_id?: string;
  action: string;
  entity_type: 'subscription' | 'invoice' | 'tier' | 'payment' | 'reminder';
  old_values?: Record<string, any>;
  new_values?: Record<string, any>;
  change_summary?: string;
  ip_address?: string;
  user_agent?: string;
  performed_by?: string;
  performed_at: string;
  session_id?: string;
  request_id?: string;
  metadata: Record<string, any>;
}

export interface SubscriptionDashboardSummary {
  total_subscriptions: number;
  active_subscriptions: number;
  expiring_soon_subscriptions: number;
  suspended_subscriptions: number;
  trial_subscriptions: number;
  total_revenue: number;
  monthly_revenue: number;
  average_revenue_per_user: number;
  churn_rate: number;
  growth_rate: number;
}

export interface SubscriptionAccessCheck {
  access_allowed: boolean;
  subscription_status: string;
  user_cap: number;
  users_used: number;
  reason: string;
}

// New interfaces for enhanced subscription features

export interface DiscountCode {
  id: string;
  code: string;
  description?: string;
  discount_type: 'percentage' | 'fixed_amount';
  discount_value: number;
  currency?: 'USD' | 'INR';
  max_uses?: number;
  current_uses: number;
  valid_from: string;
  valid_until: string;
  applicable_tiers?: string[];
  minimum_amount: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  created_by?: string;
}

export interface SubscriptionMetrics {
  id: string;
  metric_date: string;
  metric_type: string;
  total_subscriptions: number;
  active_subscriptions: number;
  trial_subscriptions: number;
  suspended_subscriptions: number;
  cancelled_subscriptions: number;
  new_subscriptions: number;
  churned_subscriptions: number;
  upgraded_subscriptions: number;
  downgraded_subscriptions: number;
  mrr_usd: number;
  mrr_inr: number;
  arr_usd: number;
  arr_inr: number;
  average_revenue_per_user: number;
  customer_lifetime_value: number;
  churn_rate: number;
  growth_rate: number;
  metadata: Record<string, any>;
  calculated_at: string;
}

export interface PaymentWebhook {
  id: string;
  webhook_id: string;
  provider: 'stripe' | 'paypal' | 'razorpay' | 'square';
  event_type: string;
  subscription_id?: string;
  invoice_id?: string;
  payment_intent_id?: string;
  amount?: number;
  currency?: string;
  status?: string;
  raw_payload: Record<string, any>;
  processed: boolean;
  processed_at?: string;
  error_message?: string;
  retry_count: number;
  received_at: string;
  metadata: Record<string, any>;
}

export interface TierComparison {
  tier: PlanTier;
  is_current?: boolean;
  is_recommended?: boolean;
  price_difference?: number;
  feature_differences?: string[];
}

export interface SubscriptionAnalytics {
  month: string;
  tier_name: string;
  subscription_count: number;
  active_count: number;
  cancelled_count: number;
  avg_price_usd: number;
  avg_price_inr: number;
  monthly_revenue_usd: number;
  monthly_revenue_inr: number;
}

export interface ExpiringSubscription {
  id: string;
  client_id: string;
  client_name: string;
  plan_tier_name: string;
  end_date: string;
  days_remaining: number;
  status: string;
  user_cap: number;
  users_used: number;
  auto_renew: boolean;
}

export interface SubscriptionHealthScore {
  subscription_id: string;
  health_score: number;
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  factors: {
    days_to_expiry: number;
    payment_history: number;
    usage_percentage: number;
    support_tickets: number;
  };
  recommendations: string[];
}

export interface TierUsageStats {
  tier_id: string;
  tier_name: string;
  active_subscriptions: number;
  revenue_usd: number;
  revenue_inr: number;
  conversion_rate: number;
  avg_user_count: number;
}
