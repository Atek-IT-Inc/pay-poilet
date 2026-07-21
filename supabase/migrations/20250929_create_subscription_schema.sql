-- Create subscription management schema for Super-Admin
-- Migration: Add subscription capabilities with timezone support (EST/EDT) and dual currency (USD/INR)

-- Step 1: Create plan_tiers table for tiered pricing
CREATE TABLE IF NOT EXISTS plan_tiers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  min_users INTEGER NOT NULL DEFAULT 1,
  max_users INTEGER NOT NULL DEFAULT 100,
  price_per_period_usd DECIMAL(10,2) NOT NULL,
  price_per_period_inr DECIMAL(12,2) NOT NULL,
  currency_default VARCHAR(3) NOT NULL DEFAULT 'USD' CHECK (currency_default IN ('USD', 'INR')),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure logical user range
  CONSTRAINT check_user_range CHECK (min_users <= max_users),
  CONSTRAINT check_positive_prices CHECK (price_per_period_usd > 0 AND price_per_period_inr > 0)
);

-- Step 2: Create subscriptions table
CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  plan_tier_id UUID NOT NULL REFERENCES plan_tiers(id) ON DELETE RESTRICT,
  start_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  user_cap INTEGER NOT NULL DEFAULT 10,
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expiring', 'expired', 'suspended')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure logical date range
  CONSTRAINT check_subscription_dates CHECK (start_at < expires_at),
  CONSTRAINT check_positive_user_cap CHECK (user_cap > 0)
);

-- Step 3: Create subscription invoices table (separate from consultant invoices)
CREATE TABLE IF NOT EXISTS subscription_invoices (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  subscription_id UUID NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  invoice_no VARCHAR(50) NOT NULL UNIQUE,
  invoice_date DATE NOT NULL DEFAULT CURRENT_DATE,
  amount_due DECIMAL(12,2) NOT NULL,
  currency VARCHAR(3) NOT NULL DEFAULT 'USD' CHECK (currency IN ('USD', 'INR')),
  tier_snapshot JSONB NOT NULL, -- Store tier details at time of invoice
  user_count_snapshot INTEGER NOT NULL,
  payment_link_url TEXT, -- External PSP payment link
  status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'paid', 'overdue')),
  sent_at TIMESTAMP WITH TIME ZONE,
  paid_at TIMESTAMP WITH TIME ZONE,
  due_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure logical dates and positive amount
  CONSTRAINT check_invoice_amount CHECK (amount_due > 0),
  CONSTRAINT check_invoice_dates CHECK (invoice_date <= due_at::date)
);

-- Step 4: Create reminder_logs table for tracking email reminders
CREATE TABLE IF NOT EXISTS reminder_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  subscription_id UUID NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  kind VARCHAR(10) NOT NULL CHECK (kind IN ('T-10', 'T-5', 'T-3')),
  email_to VARCHAR(255) NOT NULL,
  sent_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  delivery_status VARCHAR(20) NOT NULL DEFAULT 'sent' CHECK (delivery_status IN ('sent', 'delivered', 'failed', 'bounced')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Step 5: Create audit_events table for subscription actions
CREATE TABLE IF NOT EXISTS audit_events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_role VARCHAR(50),
  entity_type VARCHAR(50) NOT NULL,
  entity_id UUID NOT NULL,
  action VARCHAR(100) NOT NULL,
  meta JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Step 6: Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_subscriptions_expires_at ON subscriptions(expires_at);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_client_id ON subscriptions(client_id);
CREATE INDEX IF NOT EXISTS idx_subscription_invoices_status ON subscription_invoices(status);
CREATE INDEX IF NOT EXISTS idx_subscription_invoices_due_at ON subscription_invoices(due_at);
CREATE INDEX IF NOT EXISTS idx_subscription_invoices_subscription_id ON subscription_invoices(subscription_id);
CREATE INDEX IF NOT EXISTS idx_reminder_logs_subscription_id ON reminder_logs(subscription_id);
CREATE INDEX IF NOT EXISTS idx_reminder_logs_kind_sent_at ON reminder_logs(kind, sent_at);
CREATE INDEX IF NOT EXISTS idx_audit_events_entity ON audit_events(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_events_created_at ON audit_events(created_at);
CREATE INDEX IF NOT EXISTS idx_plan_tiers_active ON plan_tiers(is_active);

-- Step 7: Add comments for documentation
COMMENT ON TABLE plan_tiers IS 'Subscription plan tiers with dual currency pricing (USD/INR)';
COMMENT ON TABLE subscriptions IS 'Client subscription records with user caps and expiry tracking';
COMMENT ON TABLE subscription_invoices IS 'Subscription invoices separate from consultant invoicing';
COMMENT ON TABLE reminder_logs IS 'Email reminder tracking for subscription renewals';
COMMENT ON TABLE audit_events IS 'Audit trail for subscription-related actions';

COMMENT ON COLUMN subscriptions.user_cap IS 'Maximum users allowed for this subscription (enforced across ALL roles including Admins)';
COMMENT ON COLUMN subscription_invoices.tier_snapshot IS 'JSON snapshot of plan tier details at invoice creation time';
COMMENT ON COLUMN subscription_invoices.payment_link_url IS 'External PSP payment link (Razorpay/Stripe/PayPal)';
COMMENT ON COLUMN reminder_logs.kind IS 'Reminder type: T-10 (10 days), T-5 (5 days), T-3 (3 days) before expiry';

-- Step 8: Create functions for subscription management

-- Function to check subscription status and enforce user cap
CREATE OR REPLACE FUNCTION check_subscription_access(project_uuid UUID, user_role TEXT DEFAULT NULL)
RETURNS TABLE(
  access_allowed BOOLEAN,
  subscription_status VARCHAR(20),
  user_cap INTEGER,
  users_used INTEGER,
  reason TEXT
) AS $$
DECLARE
  sub_record RECORD;
  current_users INTEGER;
BEGIN
  -- Get subscription details
  SELECT s.status, s.user_cap, s.expires_at
  INTO sub_record
  FROM subscriptions s
  WHERE s.client_id = project_uuid
  ORDER BY s.created_at DESC
  LIMIT 1;

  -- If no subscription found, deny access
  IF sub_record IS NULL THEN
    RETURN QUERY SELECT FALSE, 'no_subscription'::VARCHAR(20), 0, 0, 'No subscription found for this project'::TEXT;
    RETURN;
  END IF;

  -- Count current users (ALL roles including admins, excluding super_admin)
  SELECT COUNT(*)::INTEGER INTO current_users
  FROM users u
  WHERE u.project_id = project_uuid
    AND u.role != 'super_admin'
    AND u.is_active = true;

  -- Check if subscription is suspended
  IF sub_record.status = 'suspended' THEN
    RETURN QUERY SELECT FALSE, sub_record.status, sub_record.user_cap, current_users, 'Subscription is suspended'::TEXT;
    RETURN;
  END IF;

  -- Check if subscription is expired
  IF sub_record.status = 'expired' OR sub_record.expires_at < NOW() THEN
    RETURN QUERY SELECT FALSE, 'expired'::VARCHAR(20), sub_record.user_cap, current_users, 'Subscription has expired'::TEXT;
    RETURN;
  END IF;

  -- Check user cap (only for new user creation)
  IF user_role IS NOT NULL AND current_users >= sub_record.user_cap THEN
    RETURN QUERY SELECT FALSE, sub_record.status, sub_record.user_cap, current_users, 'User cap limit reached'::TEXT;
    RETURN;
  END IF;

  -- Access allowed
  RETURN QUERY SELECT TRUE, sub_record.status, sub_record.user_cap, current_users, 'Access granted'::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get subscription dashboard summary
CREATE OR REPLACE FUNCTION get_subscription_dashboard_summary(currency_filter VARCHAR(3) DEFAULT 'USD')
RETURNS TABLE(
  total_subscriptions INTEGER,
  active_subscriptions INTEGER,
  expiring_soon_subscriptions INTEGER, -- expiring in next 30 days
  suspended_subscriptions INTEGER,
  total_revenue DECIMAL(12,2),
  monthly_revenue DECIMAL(12,2)
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::INTEGER as total_subscriptions,
    COUNT(CASE WHEN s.status = 'active' THEN 1 END)::INTEGER as active_subscriptions,
    COUNT(CASE WHEN s.status IN ('active', 'expiring') AND s.expires_at <= NOW() + INTERVAL '30 days' THEN 1 END)::INTEGER as expiring_soon_subscriptions,
    COUNT(CASE WHEN s.status = 'suspended' THEN 1 END)::INTEGER as suspended_subscriptions,
    COALESCE(SUM(CASE
      WHEN currency_filter = 'USD' THEN si.amount_due * CASE WHEN si.currency = 'USD' THEN 1 ELSE si.amount_due / 83.0 END
      ELSE si.amount_due * CASE WHEN si.currency = 'INR' THEN 1 ELSE si.amount_due * 83.0 END
    END), 0) as total_revenue,
    COALESCE(SUM(CASE
      WHEN si.invoice_date >= DATE_TRUNC('month', CURRENT_DATE) THEN
        CASE
          WHEN currency_filter = 'USD' THEN si.amount_due * CASE WHEN si.currency = 'USD' THEN 1 ELSE si.amount_due / 83.0 END
          ELSE si.amount_due * CASE WHEN si.currency = 'INR' THEN 1 ELSE si.amount_due * 83.0 END
        END
      ELSE 0
    END), 0) as monthly_revenue
  FROM subscriptions s
  LEFT JOIN subscription_invoices si ON s.id = si.subscription_id AND si.status = 'paid';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get subscriptions expiring soon (for reminders)
CREATE OR REPLACE FUNCTION get_expiring_subscriptions(days_ahead INTEGER DEFAULT 10)
RETURNS TABLE(
  subscription_id UUID,
  client_id UUID,
  client_name TEXT,
  expires_at TIMESTAMP WITH TIME ZONE,
  days_remaining INTEGER,
  billing_email TEXT,
  user_cap INTEGER,
  users_used INTEGER,
  plan_name TEXT,
  latest_invoice_id UUID,
  payment_link_url TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    s.id as subscription_id,
    s.client_id,
    p.display_name as client_name,
    s.expires_at,
    EXTRACT(DAY FROM s.expires_at - NOW())::INTEGER as days_remaining,
    p.company_email as billing_email,
    s.user_cap,
    (SELECT COUNT(*)::INTEGER FROM users u WHERE u.project_id = s.client_id AND u.role != 'super_admin' AND u.is_active = true) as users_used,
    pt.name as plan_name,
    si.id as latest_invoice_id,
    si.payment_link_url
  FROM subscriptions s
  JOIN projects p ON s.client_id = p.id
  JOIN plan_tiers pt ON s.plan_tier_id = pt.id
  LEFT JOIN LATERAL (
    SELECT id, payment_link_url
    FROM subscription_invoices
    WHERE subscription_id = s.id
    ORDER BY created_at DESC
    LIMIT 1
  ) si ON true
  WHERE s.status IN ('active', 'expiring')
    AND s.expires_at <= NOW() + INTERVAL '1 day' * days_ahead
    AND s.expires_at > NOW()
  ORDER BY s.expires_at ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update subscription status based on expiry and payment
CREATE OR REPLACE FUNCTION update_subscription_statuses()
RETURNS TABLE(
  updated_count INTEGER,
  suspended_count INTEGER
) AS $$
DECLARE
  updated_subs INTEGER := 0;
  suspended_subs INTEGER := 0;
BEGIN
  -- Mark subscriptions as expiring (30 days before expiry)
  UPDATE subscriptions
  SET status = 'expiring', updated_at = NOW()
  WHERE status = 'active'
    AND expires_at <= NOW() + INTERVAL '30 days'
    AND expires_at > NOW();

  GET DIAGNOSTICS updated_subs = ROW_COUNT;

  -- Mark subscriptions as expired and suspend if no paid invoice exists
  UPDATE subscriptions
  SET status = 'suspended', updated_at = NOW()
  WHERE status IN ('active', 'expiring', 'expired')
    AND expires_at <= NOW()
    AND NOT EXISTS (
      SELECT 1 FROM subscription_invoices si
      WHERE si.subscription_id = subscriptions.id
        AND si.status = 'paid'
        AND si.due_at >= subscriptions.expires_at
    );

  GET DIAGNOSTICS suspended_subs = ROW_COUNT;

  RETURN QUERY SELECT updated_subs, suspended_subs;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to generate next invoice number
CREATE OR REPLACE FUNCTION generate_subscription_invoice_number()
RETURNS TEXT AS $$
DECLARE
  current_year INTEGER;
  current_month INTEGER;
  counter INTEGER;
  invoice_number TEXT;
BEGIN
  current_year := EXTRACT(YEAR FROM CURRENT_DATE);
  current_month := EXTRACT(MONTH FROM CURRENT_DATE);

  -- Get or create counter for current month
  INSERT INTO invoice_counters (year, month, counter)
  VALUES (current_year, current_month, 1)
  ON CONFLICT (year, month)
  DO UPDATE SET
    counter = invoice_counters.counter + 1,
    updated_at = NOW()
  RETURNING invoice_counters.counter INTO counter;

  -- Format: SUB-YYYY-MM-NNNN
  invoice_number := 'SUB-' || current_year || '-' || LPAD(current_month::TEXT, 2, '0') || '-' || LPAD(counter::TEXT, 4, '0');

  RETURN invoice_number;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 9: Create trigger to enforce user cap on user creation
CREATE OR REPLACE FUNCTION check_subscription_user_cap_trigger()
RETURNS TRIGGER AS $$
DECLARE
  access_check RECORD;
BEGIN
  -- Only check for non-super_admin users
  IF NEW.role = 'super_admin' THEN
    RETURN NEW;
  END IF;

  -- Check subscription access and user cap
  SELECT * INTO access_check
  FROM check_subscription_access(NEW.project_id, NEW.role)
  LIMIT 1;

  -- If access not allowed due to user cap, raise exception
  IF NOT access_check.access_allowed AND access_check.reason = 'User cap limit reached' THEN
    RAISE EXCEPTION 'Cannot create user: Subscription user cap limit (%) reached for this project', access_check.user_cap;
  END IF;

  -- If access not allowed due to subscription status, raise exception
  IF NOT access_check.access_allowed THEN
    RAISE EXCEPTION 'Cannot create user: %', access_check.reason;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger on users table to enforce subscription user cap
DROP TRIGGER IF EXISTS subscription_user_cap_check ON users;
CREATE TRIGGER subscription_user_cap_check
  BEFORE INSERT ON users
  FOR EACH ROW
  EXECUTE FUNCTION check_subscription_user_cap_trigger();

-- Step 10: Create default plan tiers
INSERT INTO plan_tiers (name, min_users, max_users, price_per_period_usd, price_per_period_inr, currency_default) VALUES
('Starter', 1, 10, 99.00, 8250.00, 'USD'),
('Professional', 11, 50, 299.00, 24900.00, 'USD'),
('Enterprise', 51, 200, 599.00, 49900.00, 'USD'),
('Custom', 201, 1000, 999.00, 83250.00, 'USD')
ON CONFLICT DO NOTHING;

-- Step 11: Add function comments
COMMENT ON FUNCTION check_subscription_access(UUID, TEXT) IS 'Checks subscription status and user cap enforcement for project access';
COMMENT ON FUNCTION get_subscription_dashboard_summary(VARCHAR) IS 'Returns subscription dashboard metrics with currency conversion';
COMMENT ON FUNCTION get_expiring_subscriptions(INTEGER) IS 'Returns subscriptions expiring within specified days for reminder processing';
COMMENT ON FUNCTION update_subscription_statuses() IS 'Updates subscription statuses based on expiry dates and payment status';
COMMENT ON FUNCTION generate_subscription_invoice_number() IS 'Generates sequential subscription invoice numbers (SUB-YYYY-MM-NNNN)';
COMMENT ON FUNCTION check_subscription_user_cap_trigger() IS 'Trigger function to enforce subscription user cap on user creation';

-- Step 12: Enable RLS on subscription tables
ALTER TABLE plan_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE reminder_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;

-- Step 13: Create RLS policies for Super Admin access
-- Super admins can access all subscription data
CREATE POLICY "Super admins can manage all plan tiers" ON plan_tiers
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users
      WHERE users.id = auth.uid()
      AND users.role = 'super_admin'
    )
  );

CREATE POLICY "Super admins can manage all subscriptions" ON subscriptions
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users
      WHERE users.id = auth.uid()
      AND users.role = 'super_admin'
    )
  );

CREATE POLICY "Super admins can manage all subscription invoices" ON subscription_invoices
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users
      WHERE users.id = auth.uid()
      AND users.role = 'super_admin'
    )
  );

CREATE POLICY "Super admins can view all reminder logs" ON reminder_logs
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM users
      WHERE users.id = auth.uid()
      AND users.role = 'super_admin'
    )
  );

CREATE POLICY "Super admins can view all audit events" ON audit_events
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM users
      WHERE users.id = auth.uid()
      AND users.role = 'super_admin'
    )
  );
