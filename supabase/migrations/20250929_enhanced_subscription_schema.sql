-- Enhanced Subscription Management System Database Schema
-- This migration creates a comprehensive subscription system with advanced features
-- Supports dynamic tier management, billing periods, versioning, and analytics

-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements";

-- =====================================================
-- 1. PLAN TIERS TABLE (Enhanced with versioning and billing periods)
-- =====================================================

CREATE TABLE plan_tiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  description TEXT,
  max_users INTEGER NOT NULL CHECK (max_users > 0),
  max_consultants INTEGER NOT NULL CHECK (max_consultants >= 0),
  price_usd DECIMAL(10,2) NOT NULL CHECK (price_usd >= 0),
  price_inr DECIMAL(10,2) NOT NULL CHECK (price_inr >= 0),
  billing_period VARCHAR(20) DEFAULT 'monthly' CHECK (billing_period IN ('monthly', 'quarterly', 'yearly')),
  currency_default VARCHAR(3) DEFAULT 'USD' CHECK (currency_default IN ('USD', 'INR')),
  is_active BOOLEAN DEFAULT true,
  is_featured BOOLEAN DEFAULT false,
  sort_order INTEGER DEFAULT 0,
  version INTEGER DEFAULT 1,
  parent_tier_id UUID REFERENCES plan_tiers(id), -- For versioning
  features JSONB DEFAULT '[]'::jsonb, -- Array of feature descriptions
  metadata JSONB DEFAULT '{}'::jsonb, -- Additional tier metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES users(id),
  updated_by UUID REFERENCES users(id)
);

-- Create indexes for plan_tiers
CREATE INDEX idx_plan_tiers_active ON plan_tiers(is_active) WHERE is_active = true;
CREATE INDEX idx_plan_tiers_billing_period ON plan_tiers(billing_period);
CREATE INDEX idx_plan_tiers_sort_order ON plan_tiers(sort_order);
CREATE INDEX idx_plan_tiers_version ON plan_tiers(version);
CREATE INDEX idx_plan_tiers_parent ON plan_tiers(parent_tier_id);

-- =====================================================
-- 2. SUBSCRIPTIONS TABLE (Enhanced with lifecycle management)
-- =====================================================

CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  plan_tier_id UUID NOT NULL REFERENCES plan_tiers(id),
  status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('trial', 'active', 'expiring', 'expired', 'suspended', 'cancelled', 'pending')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  trial_end_date DATE, -- For trial subscriptions
  user_cap INTEGER NOT NULL CHECK (user_cap > 0),
  consultant_cap INTEGER NOT NULL CHECK (consultant_cap >= 0),
  auto_renew BOOLEAN DEFAULT true,
  billing_cycle_day INTEGER DEFAULT 1 CHECK (billing_cycle_day BETWEEN 1 AND 28),
  currency VARCHAR(3) DEFAULT 'USD' CHECK (currency IN ('USD', 'INR')),
  discount_percentage DECIMAL(5,2) DEFAULT 0 CHECK (discount_percentage >= 0 AND discount_percentage <= 100),
  discount_code VARCHAR(50),
  grace_period_days INTEGER DEFAULT 3 CHECK (grace_period_days >= 0),
  last_reminder_sent_at TIMESTAMPTZ,
  suspension_reason TEXT,
  cancellation_reason TEXT,
  cancelled_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES users(id),
  updated_by UUID REFERENCES users(id),
  
  -- Constraints
  CONSTRAINT valid_date_range CHECK (end_date > start_date),
  CONSTRAINT valid_trial_date CHECK (trial_end_date IS NULL OR trial_end_date >= start_date)
);

-- Create indexes for subscriptions
CREATE INDEX idx_subscriptions_client ON subscriptions(client_id);
CREATE INDEX idx_subscriptions_status ON subscriptions(status);
CREATE INDEX idx_subscriptions_end_date ON subscriptions(end_date);
CREATE INDEX idx_subscriptions_auto_renew ON subscriptions(auto_renew);
CREATE INDEX idx_subscriptions_billing_cycle ON subscriptions(billing_cycle_day);
CREATE INDEX idx_subscriptions_expiring ON subscriptions(end_date) WHERE status IN ('active', 'expiring');
CREATE INDEX idx_subscriptions_active ON subscriptions(client_id, status) WHERE status = 'active';

-- =====================================================
-- 3. SUBSCRIPTION INVOICES TABLE (Enhanced with comprehensive billing)
-- =====================================================

CREATE TABLE subscription_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  invoice_number VARCHAR(50) UNIQUE NOT NULL,
  invoice_type VARCHAR(20) DEFAULT 'subscription' CHECK (invoice_type IN ('subscription', 'upgrade', 'downgrade', 'proration', 'refund')),
  amount_usd DECIMAL(10,2) NOT NULL CHECK (amount_usd >= 0),
  amount_inr DECIMAL(10,2) NOT NULL CHECK (amount_inr >= 0),
  currency VARCHAR(3) NOT NULL CHECK (currency IN ('USD', 'INR')),
  exchange_rate DECIMAL(10,4) DEFAULT 1.0000,
  subtotal DECIMAL(10,2) NOT NULL CHECK (subtotal >= 0),
  discount_amount DECIMAL(10,2) DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount DECIMAL(10,2) DEFAULT 0 CHECK (tax_amount >= 0),
  tax_rate DECIMAL(5,2) DEFAULT 0 CHECK (tax_rate >= 0),
  total_amount DECIMAL(10,2) NOT NULL CHECK (total_amount >= 0),
  status VARCHAR(20) DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'viewed', 'paid', 'overdue', 'cancelled', 'refunded')),
  billing_period_start DATE NOT NULL,
  billing_period_end DATE NOT NULL,
  due_date DATE NOT NULL,
  sent_at TIMESTAMPTZ,
  viewed_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  payment_method VARCHAR(50),
  payment_reference VARCHAR(100),
  payment_gateway VARCHAR(50),
  payment_gateway_fee DECIMAL(10,2) DEFAULT 0,
  refund_amount DECIMAL(10,2) DEFAULT 0,
  refund_reason TEXT,
  notes TEXT,
  tier_snapshot JSONB NOT NULL, -- Snapshot of tier details at invoice time
  client_snapshot JSONB NOT NULL, -- Snapshot of client details
  line_items JSONB DEFAULT '[]'::jsonb, -- Detailed line items
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES users(id),
  
  -- Constraints
  CONSTRAINT valid_billing_period CHECK (billing_period_end > billing_period_start),
  CONSTRAINT valid_amounts CHECK (total_amount = subtotal - discount_amount + tax_amount)
);

-- Create indexes for subscription_invoices
CREATE INDEX idx_subscription_invoices_subscription ON subscription_invoices(subscription_id);
CREATE INDEX idx_subscription_invoices_number ON subscription_invoices(invoice_number);
CREATE INDEX idx_subscription_invoices_status ON subscription_invoices(status);
CREATE INDEX idx_subscription_invoices_due_date ON subscription_invoices(due_date);
CREATE INDEX idx_subscription_invoices_currency ON subscription_invoices(currency);
CREATE INDEX idx_subscription_invoices_overdue ON subscription_invoices(due_date, status) WHERE status IN ('sent', 'viewed');
CREATE INDEX idx_subscription_invoices_unpaid ON subscription_invoices(status) WHERE status IN ('draft', 'sent', 'viewed', 'overdue');

-- =====================================================
-- 4. SUBSCRIPTION AUDIT LOG (Enhanced with detailed tracking)
-- =====================================================

CREATE TABLE subscription_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID REFERENCES subscriptions(id) ON DELETE CASCADE,
  invoice_id UUID REFERENCES subscription_invoices(id) ON DELETE SET NULL,
  tier_id UUID REFERENCES plan_tiers(id) ON DELETE SET NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50) NOT NULL CHECK (entity_type IN ('subscription', 'invoice', 'tier', 'payment', 'reminder')),
  old_values JSONB,
  new_values JSONB,
  change_summary TEXT,
  ip_address INET,
  user_agent TEXT,
  performed_by UUID REFERENCES users(id),
  performed_at TIMESTAMPTZ DEFAULT NOW(),
  session_id VARCHAR(100),
  request_id VARCHAR(100),
  metadata JSONB DEFAULT '{}'::jsonb
);

-- Create indexes for audit log
CREATE INDEX idx_subscription_audit_subscription ON subscription_audit_log(subscription_id);
CREATE INDEX idx_subscription_audit_action ON subscription_audit_log(action);
CREATE INDEX idx_subscription_audit_entity ON subscription_audit_log(entity_type);
CREATE INDEX idx_subscription_audit_performed_by ON subscription_audit_log(performed_by);
CREATE INDEX idx_subscription_audit_performed_at ON subscription_audit_log(performed_at);

-- =====================================================
-- 5. REMINDER LOGS TABLE (Enhanced with delivery tracking)
-- =====================================================

CREATE TABLE reminder_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  reminder_type VARCHAR(50) NOT NULL CHECK (reminder_type IN ('renewal', 'expiry', 'overdue', 'suspension', 'trial_ending')),
  days_before_expiry INTEGER NOT NULL,
  recipient_email VARCHAR(255) NOT NULL,
  cc_emails TEXT[], -- Array of CC email addresses
  subject VARCHAR(500) NOT NULL,
  template_used VARCHAR(100),
  delivery_status VARCHAR(20) DEFAULT 'pending' CHECK (delivery_status IN ('pending', 'sent', 'delivered', 'failed', 'bounced')),
  delivery_attempts INTEGER DEFAULT 0,
  last_attempt_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  opened_at TIMESTAMPTZ,
  clicked_at TIMESTAMPTZ,
  bounce_reason TEXT,
  error_message TEXT,
  email_provider VARCHAR(50),
  message_id VARCHAR(255),
  metadata JSONB DEFAULT '{}'::jsonb,
  sent_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for reminder_logs
CREATE INDEX idx_reminder_logs_subscription ON reminder_logs(subscription_id);
CREATE INDEX idx_reminder_logs_type ON reminder_logs(reminder_type);
CREATE INDEX idx_reminder_logs_status ON reminder_logs(delivery_status);
CREATE INDEX idx_reminder_logs_sent_at ON reminder_logs(sent_at);
CREATE INDEX idx_reminder_logs_days_before ON reminder_logs(days_before_expiry);

-- =====================================================
-- 6. DISCOUNT CODES TABLE (New for promotional pricing)
-- =====================================================

CREATE TABLE discount_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) UNIQUE NOT NULL,
  description TEXT,
  discount_type VARCHAR(20) NOT NULL CHECK (discount_type IN ('percentage', 'fixed_amount')),
  discount_value DECIMAL(10,2) NOT NULL CHECK (discount_value > 0),
  currency VARCHAR(3) CHECK (currency IN ('USD', 'INR')), -- Only for fixed_amount discounts
  max_uses INTEGER,
  current_uses INTEGER DEFAULT 0,
  valid_from TIMESTAMPTZ NOT NULL,
  valid_until TIMESTAMPTZ NOT NULL,
  applicable_tiers UUID[], -- Array of tier IDs, NULL means all tiers
  minimum_amount DECIMAL(10,2) DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES users(id),
  
  -- Constraints
  CONSTRAINT valid_discount_period CHECK (valid_until > valid_from),
  CONSTRAINT valid_percentage CHECK (discount_type != 'percentage' OR discount_value <= 100),
  CONSTRAINT currency_for_fixed CHECK (discount_type != 'fixed_amount' OR currency IS NOT NULL)
);

-- Create indexes for discount_codes
CREATE INDEX idx_discount_codes_code ON discount_codes(code);
CREATE INDEX idx_discount_codes_active ON discount_codes(is_active) WHERE is_active = true;
CREATE INDEX idx_discount_codes_valid_period ON discount_codes(valid_from, valid_until);

-- =====================================================
-- 7. SUBSCRIPTION METRICS TABLE (New for analytics)
-- =====================================================

CREATE TABLE subscription_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_date DATE NOT NULL,
  metric_type VARCHAR(50) NOT NULL,
  total_subscriptions INTEGER DEFAULT 0,
  active_subscriptions INTEGER DEFAULT 0,
  trial_subscriptions INTEGER DEFAULT 0,
  suspended_subscriptions INTEGER DEFAULT 0,
  cancelled_subscriptions INTEGER DEFAULT 0,
  new_subscriptions INTEGER DEFAULT 0,
  churned_subscriptions INTEGER DEFAULT 0,
  upgraded_subscriptions INTEGER DEFAULT 0,
  downgraded_subscriptions INTEGER DEFAULT 0,
  mrr_usd DECIMAL(12,2) DEFAULT 0, -- Monthly Recurring Revenue
  mrr_inr DECIMAL(12,2) DEFAULT 0,
  arr_usd DECIMAL(12,2) DEFAULT 0, -- Annual Recurring Revenue
  arr_inr DECIMAL(12,2) DEFAULT 0,
  average_revenue_per_user DECIMAL(10,2) DEFAULT 0,
  customer_lifetime_value DECIMAL(10,2) DEFAULT 0,
  churn_rate DECIMAL(5,2) DEFAULT 0,
  growth_rate DECIMAL(5,2) DEFAULT 0,
  metadata JSONB DEFAULT '{}'::jsonb,
  calculated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Unique constraint to prevent duplicate metrics for same date/type
  UNIQUE(metric_date, metric_type)
);

-- Create indexes for subscription_metrics
CREATE INDEX idx_subscription_metrics_date ON subscription_metrics(metric_date);
CREATE INDEX idx_subscription_metrics_type ON subscription_metrics(metric_type);
CREATE INDEX idx_subscription_metrics_calculated ON subscription_metrics(calculated_at);

-- =====================================================
-- 8. PAYMENT WEBHOOKS TABLE (New for payment integration)
-- =====================================================

CREATE TABLE payment_webhooks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_id VARCHAR(255) UNIQUE NOT NULL,
  provider VARCHAR(50) NOT NULL CHECK (provider IN ('stripe', 'paypal', 'razorpay', 'square')),
  event_type VARCHAR(100) NOT NULL,
  subscription_id UUID REFERENCES subscriptions(id),
  invoice_id UUID REFERENCES subscription_invoices(id),
  payment_intent_id VARCHAR(255),
  amount DECIMAL(10,2),
  currency VARCHAR(3),
  status VARCHAR(50),
  raw_payload JSONB NOT NULL,
  processed BOOLEAN DEFAULT false,
  processed_at TIMESTAMPTZ,
  error_message TEXT,
  retry_count INTEGER DEFAULT 0,
  received_at TIMESTAMPTZ DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'::jsonb
);

-- Create indexes for payment_webhooks
CREATE INDEX idx_payment_webhooks_provider ON payment_webhooks(provider);
CREATE INDEX idx_payment_webhooks_event_type ON payment_webhooks(event_type);
CREATE INDEX idx_payment_webhooks_subscription ON payment_webhooks(subscription_id);
CREATE INDEX idx_payment_webhooks_invoice ON payment_webhooks(invoice_id);
CREATE INDEX idx_payment_webhooks_processed ON payment_webhooks(processed);
CREATE INDEX idx_payment_webhooks_received_at ON payment_webhooks(received_at);

-- =====================================================
-- 9. DATABASE FUNCTIONS FOR BUSINESS LOGIC
-- =====================================================

-- Function to generate sequential invoice numbers
CREATE OR REPLACE FUNCTION generate_subscription_invoice_number()
RETURNS TEXT AS $$
DECLARE
  current_year INTEGER := EXTRACT(YEAR FROM NOW());
  current_month INTEGER := EXTRACT(MONTH FROM NOW());
  sequence_num INTEGER;
  invoice_number TEXT;
BEGIN
  -- Get the next sequence number for current month
  SELECT COALESCE(MAX(
    CAST(SUBSTRING(invoice_number FROM 'SUB-\d{4}-\d{2}-(\d{4})') AS INTEGER)
  ), 0) + 1
  INTO sequence_num
  FROM subscription_invoices
  WHERE invoice_number LIKE 'SUB-' || current_year || '-' || LPAD(current_month::TEXT, 2, '0') || '-%';

  -- Format the invoice number
  invoice_number := 'SUB-' || current_year || '-' || LPAD(current_month::TEXT, 2, '0') || '-' || LPAD(sequence_num::TEXT, 4, '0');

  RETURN invoice_number;
END;
$$ LANGUAGE plpgsql;

-- Function to calculate subscription metrics
CREATE OR REPLACE FUNCTION calculate_subscription_metrics(target_date DATE DEFAULT CURRENT_DATE)
RETURNS VOID AS $$
DECLARE
  total_subs INTEGER;
  active_subs INTEGER;
  trial_subs INTEGER;
  suspended_subs INTEGER;
  cancelled_subs INTEGER;
  new_subs INTEGER;
  churned_subs INTEGER;
  mrr_usd_total DECIMAL(12,2);
  mrr_inr_total DECIMAL(12,2);
BEGIN
  -- Calculate subscription counts
  SELECT COUNT(*) INTO total_subs FROM subscriptions WHERE DATE(created_at) <= target_date;
  SELECT COUNT(*) INTO active_subs FROM subscriptions WHERE status = 'active' AND DATE(created_at) <= target_date;
  SELECT COUNT(*) INTO trial_subs FROM subscriptions WHERE status = 'trial' AND DATE(created_at) <= target_date;
  SELECT COUNT(*) INTO suspended_subs FROM subscriptions WHERE status = 'suspended' AND DATE(created_at) <= target_date;
  SELECT COUNT(*) INTO cancelled_subs FROM subscriptions WHERE status = 'cancelled' AND DATE(created_at) <= target_date;

  -- Calculate new subscriptions for the day
  SELECT COUNT(*) INTO new_subs FROM subscriptions WHERE DATE(created_at) = target_date;

  -- Calculate churned subscriptions for the day
  SELECT COUNT(*) INTO churned_subs FROM subscriptions WHERE DATE(cancelled_at) = target_date;

  -- Calculate MRR (Monthly Recurring Revenue)
  SELECT
    COALESCE(SUM(CASE WHEN s.currency = 'USD' THEN pt.price_usd ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN s.currency = 'INR' THEN pt.price_inr ELSE 0 END), 0)
  INTO mrr_usd_total, mrr_inr_total
  FROM subscriptions s
  JOIN plan_tiers pt ON s.plan_tier_id = pt.id
  WHERE s.status = 'active' AND DATE(s.created_at) <= target_date;

  -- Insert or update metrics
  INSERT INTO subscription_metrics (
    metric_date, metric_type, total_subscriptions, active_subscriptions,
    trial_subscriptions, suspended_subscriptions, cancelled_subscriptions,
    new_subscriptions, churned_subscriptions, mrr_usd, mrr_inr
  ) VALUES (
    target_date, 'daily', total_subs, active_subs, trial_subs, suspended_subs,
    cancelled_subs, new_subs, churned_subs, mrr_usd_total, mrr_inr_total
  )
  ON CONFLICT (metric_date, metric_type)
  DO UPDATE SET
    total_subscriptions = EXCLUDED.total_subscriptions,
    active_subscriptions = EXCLUDED.active_subscriptions,
    trial_subscriptions = EXCLUDED.trial_subscriptions,
    suspended_subscriptions = EXCLUDED.suspended_subscriptions,
    cancelled_subscriptions = EXCLUDED.cancelled_subscriptions,
    new_subscriptions = EXCLUDED.new_subscriptions,
    churned_subscriptions = EXCLUDED.churned_subscriptions,
    mrr_usd = EXCLUDED.mrr_usd,
    mrr_inr = EXCLUDED.mrr_inr,
    calculated_at = NOW();
END;
$$ LANGUAGE plpgsql;

-- Function to get subscription dashboard summary
CREATE OR REPLACE FUNCTION get_subscription_dashboard_summary(currency_filter TEXT DEFAULT 'USD')
RETURNS TABLE (
  total_subscriptions INTEGER,
  active_subscriptions INTEGER,
  expiring_soon_subscriptions INTEGER,
  suspended_subscriptions INTEGER,
  trial_subscriptions INTEGER,
  total_revenue DECIMAL(12,2),
  monthly_revenue DECIMAL(12,2),
  average_revenue_per_user DECIMAL(10,2),
  churn_rate DECIMAL(5,2),
  growth_rate DECIMAL(5,2)
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::INTEGER as total_subscriptions,
    COUNT(*) FILTER (WHERE s.status = 'active')::INTEGER as active_subscriptions,
    COUNT(*) FILTER (WHERE s.status IN ('active', 'expiring') AND s.end_date <= CURRENT_DATE + INTERVAL '30 days')::INTEGER as expiring_soon_subscriptions,
    COUNT(*) FILTER (WHERE s.status = 'suspended')::INTEGER as suspended_subscriptions,
    COUNT(*) FILTER (WHERE s.status = 'trial')::INTEGER as trial_subscriptions,
    COALESCE(SUM(
      CASE
        WHEN currency_filter = 'USD' THEN pt.price_usd
        ELSE pt.price_inr
      END
    ), 0) as total_revenue,
    COALESCE(SUM(
      CASE
        WHEN s.status = 'active' AND currency_filter = 'USD' THEN pt.price_usd
        WHEN s.status = 'active' AND currency_filter = 'INR' THEN pt.price_inr
        ELSE 0
      END
    ), 0) as monthly_revenue,
    CASE
      WHEN COUNT(*) FILTER (WHERE s.status = 'active') > 0 THEN
        COALESCE(SUM(
          CASE
            WHEN s.status = 'active' AND currency_filter = 'USD' THEN pt.price_usd
            WHEN s.status = 'active' AND currency_filter = 'INR' THEN pt.price_inr
            ELSE 0
          END
        ), 0) / COUNT(*) FILTER (WHERE s.status = 'active')
      ELSE 0
    END as average_revenue_per_user,
    COALESCE((
      SELECT churn_rate
      FROM subscription_metrics
      WHERE metric_date = CURRENT_DATE - INTERVAL '1 day'
      ORDER BY calculated_at DESC
      LIMIT 1
    ), 0) as churn_rate,
    COALESCE((
      SELECT growth_rate
      FROM subscription_metrics
      WHERE metric_date = CURRENT_DATE - INTERVAL '1 day'
      ORDER BY calculated_at DESC
      LIMIT 1
    ), 0) as growth_rate
  FROM subscriptions s
  JOIN plan_tiers pt ON s.plan_tier_id = pt.id;
END;
$$ LANGUAGE plpgsql;

-- Function to get expiring subscriptions
CREATE OR REPLACE FUNCTION get_expiring_subscriptions(days_ahead INTEGER DEFAULT 30)
RETURNS TABLE (
  id UUID,
  client_id UUID,
  client_name TEXT,
  plan_tier_name TEXT,
  end_date DATE,
  days_remaining INTEGER,
  status TEXT,
  user_cap INTEGER,
  users_used INTEGER,
  auto_renew BOOLEAN
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    s.id,
    s.client_id,
    p.display_name as client_name,
    pt.name as plan_tier_name,
    s.end_date,
    (s.end_date - CURRENT_DATE)::INTEGER as days_remaining,
    s.status,
    s.user_cap,
    COALESCE(user_counts.count, 0)::INTEGER as users_used,
    s.auto_renew
  FROM subscriptions s
  JOIN projects p ON s.client_id = p.id
  JOIN plan_tiers pt ON s.plan_tier_id = pt.id
  LEFT JOIN (
    SELECT
      project_id,
      COUNT(*) as count
    FROM users
    WHERE is_active = true AND role != 'super_admin'
    GROUP BY project_id
  ) user_counts ON s.client_id = user_counts.project_id
  WHERE s.status IN ('active', 'expiring')
    AND s.end_date <= CURRENT_DATE + INTERVAL '1 day' * days_ahead
    AND s.end_date >= CURRENT_DATE
  ORDER BY s.end_date ASC, days_remaining ASC;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 10. TRIGGERS FOR AUTOMATED BUSINESS LOGIC
-- =====================================================

-- Trigger function for updated_at timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply updated_at triggers to all relevant tables
CREATE TRIGGER update_plan_tiers_updated_at BEFORE UPDATE ON plan_tiers FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_subscriptions_updated_at BEFORE UPDATE ON subscriptions FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_subscription_invoices_updated_at BEFORE UPDATE ON subscription_invoices FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_discount_codes_updated_at BEFORE UPDATE ON discount_codes FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Trigger function for subscription audit logging
CREATE OR REPLACE FUNCTION log_subscription_changes()
RETURNS TRIGGER AS $$
DECLARE
  action_type TEXT;
  old_data JSONB;
  new_data JSONB;
BEGIN
  -- Determine action type
  IF TG_OP = 'INSERT' THEN
    action_type := 'created';
    old_data := NULL;
    new_data := to_jsonb(NEW);
  ELSIF TG_OP = 'UPDATE' THEN
    action_type := 'updated';
    old_data := to_jsonb(OLD);
    new_data := to_jsonb(NEW);
  ELSIF TG_OP = 'DELETE' THEN
    action_type := 'deleted';
    old_data := to_jsonb(OLD);
    new_data := NULL;
  END IF;

  -- Insert audit log entry
  INSERT INTO subscription_audit_log (
    subscription_id,
    action,
    entity_type,
    old_values,
    new_values,
    performed_by,
    performed_at
  ) VALUES (
    COALESCE(NEW.id, OLD.id),
    action_type,
    'subscription',
    old_data,
    new_data,
    COALESCE(NEW.updated_by, OLD.updated_by),
    NOW()
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  ELSE
    RETURN NEW;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Apply audit triggers
CREATE TRIGGER subscription_audit_trigger
  AFTER INSERT OR UPDATE OR DELETE ON subscriptions
  FOR EACH ROW EXECUTE FUNCTION log_subscription_changes();

-- Trigger function for invoice audit logging
CREATE OR REPLACE FUNCTION log_invoice_changes()
RETURNS TRIGGER AS $$
DECLARE
  action_type TEXT;
  old_data JSONB;
  new_data JSONB;
BEGIN
  IF TG_OP = 'INSERT' THEN
    action_type := 'invoice_created';
    old_data := NULL;
    new_data := to_jsonb(NEW);
  ELSIF TG_OP = 'UPDATE' THEN
    action_type := 'invoice_updated';
    old_data := to_jsonb(OLD);
    new_data := to_jsonb(NEW);
  ELSIF TG_OP = 'DELETE' THEN
    action_type := 'invoice_deleted';
    old_data := to_jsonb(OLD);
    new_data := NULL;
  END IF;

  INSERT INTO subscription_audit_log (
    subscription_id,
    invoice_id,
    action,
    entity_type,
    old_values,
    new_values,
    performed_by,
    performed_at
  ) VALUES (
    NEW.subscription_id,
    COALESCE(NEW.id, OLD.id),
    action_type,
    'invoice',
    old_data,
    new_data,
    NEW.created_by,
    NOW()
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  ELSE
    RETURN NEW;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Apply invoice audit trigger
CREATE TRIGGER invoice_audit_trigger
  AFTER INSERT OR UPDATE OR DELETE ON subscription_invoices
  FOR EACH ROW EXECUTE FUNCTION log_invoice_changes();

-- Trigger function to update subscription status based on dates
CREATE OR REPLACE FUNCTION update_subscription_status()
RETURNS TRIGGER AS $$
BEGIN
  -- Auto-update status based on dates
  IF NEW.end_date < CURRENT_DATE AND NEW.status NOT IN ('cancelled', 'suspended') THEN
    NEW.status := 'expired';
  ELSIF NEW.end_date <= CURRENT_DATE + INTERVAL '14 days' AND NEW.status = 'active' THEN
    NEW.status := 'expiring';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply status update trigger
CREATE TRIGGER subscription_status_trigger
  BEFORE UPDATE ON subscriptions
  FOR EACH ROW EXECUTE FUNCTION update_subscription_status();

-- =====================================================
-- 11. ROW LEVEL SECURITY (RLS) POLICIES
-- =====================================================

-- Enable RLS on all tables
ALTER TABLE plan_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE reminder_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE discount_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_webhooks ENABLE ROW LEVEL SECURITY;

-- Super Admin policies (full access)
CREATE POLICY "Super Admin full access to plan_tiers" ON plan_tiers
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users
      WHERE users.id = auth.uid()
      AND users.role = 'super_admin'
    )
  );

CREATE POLICY "Super Admin full access to subscriptions" ON subscriptions
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users
      WHERE users.id = auth.uid()
      AND users.role = 'super_admin'
    )
  );

CREATE POLICY "Super Admin full access to subscription_invoices" ON subscription_invoices
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users
      WHERE users.id = auth.uid()
      AND users.role = 'super_admin'
    )
  );

CREATE POLICY "Super Admin full access to audit_log" ON subscription_audit_log
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users
      WHERE users.id = auth.uid()
      AND users.role = 'super_admin'
    )
  );

-- Project Admin policies (read-only access to own subscription)
CREATE POLICY "Project Admin read own subscription" ON subscriptions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM users
      WHERE users.id = auth.uid()
      AND users.project_id = subscriptions.client_id
      AND users.role = 'admin'
    )
  );

CREATE POLICY "Project Admin read own invoices" ON subscription_invoices
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM subscriptions s
      JOIN users u ON u.project_id = s.client_id
      WHERE u.id = auth.uid()
      AND u.role = 'admin'
      AND s.id = subscription_invoices.subscription_id
    )
  );

-- =====================================================
-- 12. INSERT DEFAULT STARTER TIERS
-- =====================================================

-- Insert default plan tiers
INSERT INTO plan_tiers (
  name, description, max_users, max_consultants,
  price_usd, price_inr, billing_period, currency_default,
  is_active, is_featured, sort_order, features
) VALUES
(
  'Basic Tier',
  'Perfect for small teams getting started with PayPilot',
  4, 10, 299.00, 24999.00, 'monthly', 'USD',
  true, false, 1,
  '["4 user roles", "10 consultants", "Basic reporting", "Email support", "Standard integrations"]'::jsonb
),
(
  'Medium Tier',
  'Ideal for growing businesses with expanded needs',
  8, 20, 599.00, 49999.00, 'monthly', 'USD',
  true, true, 2,
  '["8 user roles", "20 consultants", "Advanced reporting", "Priority support", "API access", "Custom integrations"]'::jsonb
),
(
  'Advanced Tier',
  'Comprehensive solution for large organizations',
  12, 40, 999.00, 83999.00, 'monthly', 'USD',
  true, false, 3,
  '["12 user roles", "40 consultants", "Premium reporting", "24/7 support", "Full API access", "Custom integrations", "Dedicated account manager"]'::jsonb
);

-- =====================================================
-- 13. CREATE SAMPLE DISCOUNT CODES
-- =====================================================

INSERT INTO discount_codes (
  code, description, discount_type, discount_value,
  valid_from, valid_until, is_active
) VALUES
(
  'WELCOME20',
  '20% off first month for new customers',
  'percentage', 20.00,
  NOW(), NOW() + INTERVAL '1 year',
  true
),
(
  'UPGRADE50',
  '$50 off when upgrading to higher tier',
  'fixed_amount', 50.00,
  NOW(), NOW() + INTERVAL '6 months',
  true
);

-- =====================================================
-- 14. CREATE INITIAL METRICS ENTRY
-- =====================================================

-- Calculate initial metrics for today
SELECT calculate_subscription_metrics(CURRENT_DATE);

-- =====================================================
-- 15. PERFORMANCE OPTIMIZATIONS
-- =====================================================

-- Create materialized view for subscription analytics
CREATE MATERIALIZED VIEW subscription_analytics AS
SELECT
  DATE_TRUNC('month', s.created_at) as month,
  pt.name as tier_name,
  COUNT(*) as subscription_count,
  COUNT(*) FILTER (WHERE s.status = 'active') as active_count,
  COUNT(*) FILTER (WHERE s.status = 'cancelled') as cancelled_count,
  AVG(pt.price_usd) as avg_price_usd,
  AVG(pt.price_inr) as avg_price_inr,
  SUM(CASE WHEN s.status = 'active' THEN pt.price_usd ELSE 0 END) as monthly_revenue_usd,
  SUM(CASE WHEN s.status = 'active' THEN pt.price_inr ELSE 0 END) as monthly_revenue_inr
FROM subscriptions s
JOIN plan_tiers pt ON s.plan_tier_id = pt.id
GROUP BY DATE_TRUNC('month', s.created_at), pt.name, pt.id
ORDER BY month DESC, tier_name;

-- Create index on materialized view
CREATE INDEX idx_subscription_analytics_month ON subscription_analytics(month);
CREATE INDEX idx_subscription_analytics_tier ON subscription_analytics(tier_name);

-- Function to refresh analytics
CREATE OR REPLACE FUNCTION refresh_subscription_analytics()
RETURNS VOID AS $$
BEGIN
  REFRESH MATERIALIZED VIEW subscription_analytics;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 16. UTILITY FUNCTIONS
-- =====================================================

-- Function to check if user can create subscription
CREATE OR REPLACE FUNCTION can_create_subscription(project_uuid UUID)
RETURNS BOOLEAN AS $$
DECLARE
  existing_active_subscription BOOLEAN;
BEGIN
  SELECT EXISTS(
    SELECT 1 FROM subscriptions
    WHERE client_id = project_uuid
    AND status IN ('active', 'trial', 'expiring')
  ) INTO existing_active_subscription;

  RETURN NOT existing_active_subscription;
END;
$$ LANGUAGE plpgsql;

-- Function to get subscription health score
CREATE OR REPLACE FUNCTION get_subscription_health_score(subscription_uuid UUID)
RETURNS INTEGER AS $$
DECLARE
  score INTEGER := 100;
  days_to_expiry INTEGER;
  payment_history_score INTEGER;
  usage_score INTEGER;
BEGIN
  -- Get days to expiry
  SELECT (end_date - CURRENT_DATE) INTO days_to_expiry
  FROM subscriptions WHERE id = subscription_uuid;

  -- Deduct points based on expiry proximity
  IF days_to_expiry <= 3 THEN
    score := score - 40;
  ELSIF days_to_expiry <= 7 THEN
    score := score - 20;
  ELSIF days_to_expiry <= 14 THEN
    score := score - 10;
  END IF;

  -- Check payment history (simplified)
  SELECT COUNT(*) * 10 INTO payment_history_score
  FROM subscription_invoices si
  JOIN subscriptions s ON si.subscription_id = s.id
  WHERE s.id = subscription_uuid
  AND si.status = 'paid'
  AND si.created_at >= NOW() - INTERVAL '6 months';

  score := LEAST(score + payment_history_score, 100);

  RETURN GREATEST(score, 0);
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 17. COMMENTS AND DOCUMENTATION
-- =====================================================

COMMENT ON TABLE plan_tiers IS 'Configurable subscription tiers with pricing and feature definitions';
COMMENT ON TABLE subscriptions IS 'Active subscriptions linking projects to plan tiers with lifecycle management';
COMMENT ON TABLE subscription_invoices IS 'Comprehensive billing and invoice management separate from consultant invoicing';
COMMENT ON TABLE subscription_audit_log IS 'Complete audit trail for all subscription-related changes';
COMMENT ON TABLE reminder_logs IS 'Email reminder delivery tracking with status monitoring';
COMMENT ON TABLE discount_codes IS 'Promotional discount codes with usage tracking';
COMMENT ON TABLE subscription_metrics IS 'Daily aggregated metrics for analytics and reporting';
COMMENT ON TABLE payment_webhooks IS 'Payment provider webhook processing and tracking';

-- Grant necessary permissions to authenticated users
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;

-- Migration completed successfully
SELECT 'Enhanced Subscription Management System schema created successfully!' as result;
