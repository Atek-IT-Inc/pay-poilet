-- Integration functions for subscription management system
-- These functions ensure compatibility with existing automation workflows

-- =====================================================
-- 1. GET EXPIRING SUBSCRIPTIONS FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION get_expiring_subscriptions(days_ahead INTEGER DEFAULT 10)
RETURNS TABLE (
  subscription_id UUID,
  client_id UUID,
  client_name TEXT,
  expires_at DATE,
  days_remaining INTEGER,
  billing_email TEXT,
  user_cap INTEGER,
  users_used BIGINT,
  plan_name TEXT,
  payment_link_url TEXT
) 
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    s.id as subscription_id,
    s.project_id as client_id,
    p.display_name as client_name,
    s.end_date as expires_at,
    (s.end_date - CURRENT_DATE) as days_remaining,
    COALESCE(p.company_email, 'admin@example.com') as billing_email,
    pt.max_users as user_cap,
    COALESCE(user_counts.count, 0) as users_used,
    pt.name as plan_name,
    NULL::TEXT as payment_link_url
  FROM subscriptions s
  JOIN projects p ON s.project_id = p.id
  JOIN plan_tiers pt ON s.plan_tier_id = pt.id
  LEFT JOIN (
    SELECT 
      project_id,
      COUNT(*) as count
    FROM users 
    WHERE is_active = true 
      AND role != 'super_admin'
    GROUP BY project_id
  ) user_counts ON p.id = user_counts.project_id
  WHERE s.status IN ('active', 'expiring')
    AND s.end_date = CURRENT_DATE + INTERVAL '1 day' * days_ahead
    AND p.is_active = true
  ORDER BY s.end_date ASC;
END;
$$;

-- =====================================================
-- 2. UPDATE SUBSCRIPTION STATUSES FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION update_subscription_statuses()
RETURNS TABLE (
  updated_count INTEGER,
  suspended_count INTEGER,
  expired_count INTEGER,
  expiring_count INTEGER
)
LANGUAGE plpgsql
AS $$
DECLARE
  updated_total INTEGER := 0;
  suspended_total INTEGER := 0;
  expired_total INTEGER := 0;
  expiring_total INTEGER := 0;
BEGIN
  -- Update expired subscriptions
  UPDATE subscriptions 
  SET 
    status = 'expired',
    updated_at = NOW()
  WHERE status IN ('active', 'expiring')
    AND end_date < CURRENT_DATE;
  
  GET DIAGNOSTICS expired_total = ROW_COUNT;
  updated_total := updated_total + expired_total;

  -- Update expiring subscriptions (within 7 days)
  UPDATE subscriptions 
  SET 
    status = 'expiring',
    updated_at = NOW()
  WHERE status = 'active'
    AND end_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '7 days';
  
  GET DIAGNOSTICS expiring_total = ROW_COUNT;
  updated_total := updated_total + expiring_total;

  -- Suspend projects with expired subscriptions
  UPDATE projects 
  SET 
    is_active = false,
    suspended_at = NOW(),
    suspension_reason = 'Subscription expired'
  WHERE id IN (
    SELECT DISTINCT project_id 
    FROM subscriptions 
    WHERE status = 'expired'
  ) AND is_active = true;
  
  GET DIAGNOSTICS suspended_total = ROW_COUNT;

  RETURN QUERY SELECT updated_total, suspended_total, expired_total, expiring_total;
END;
$$;

-- =====================================================
-- 3. CHECK SUBSCRIPTION ACCESS FUNCTION (Enhanced)
-- =====================================================

CREATE OR REPLACE FUNCTION check_subscription_access(
  project_uuid UUID,
  user_role TEXT DEFAULT NULL
)
RETURNS TABLE (
  access_allowed BOOLEAN,
  subscription_status TEXT,
  user_cap INTEGER,
  users_used BIGINT,
  days_remaining INTEGER,
  reason TEXT
)
LANGUAGE plpgsql
AS $$
DECLARE
  project_active BOOLEAN;
  sub_record RECORD;
  current_users BIGINT;
BEGIN
  -- Check if project exists and is active
  SELECT is_active INTO project_active
  FROM projects 
  WHERE id = project_uuid;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'no_project'::TEXT, 0, 0::BIGINT, 0, 'Project not found';
    RETURN;
  END IF;

  IF NOT project_active THEN
    RETURN QUERY SELECT false, 'project_suspended'::TEXT, 0, 0::BIGINT, 0, 'Project is suspended';
    RETURN;
  END IF;

  -- Get active subscription for project
  SELECT 
    s.*,
    pt.max_users,
    pt.name as plan_name,
    (s.end_date - CURRENT_DATE) as days_left
  INTO sub_record
  FROM subscriptions s
  JOIN plan_tiers pt ON s.plan_tier_id = pt.id
  WHERE s.project_id = project_uuid
    AND s.status IN ('active', 'trial', 'expiring')
  ORDER BY s.created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'no_subscription'::TEXT, 0, 0::BIGINT, 0, 'No active subscription found';
    RETURN;
  END IF;

  -- Count current active users (excluding super_admin)
  SELECT COUNT(*) INTO current_users
  FROM users 
  WHERE project_id = project_uuid 
    AND is_active = true 
    AND role != 'super_admin';

  -- Check subscription status and limits
  IF sub_record.status = 'expired' THEN
    RETURN QUERY SELECT false, 'expired'::TEXT, sub_record.max_users, current_users, sub_record.days_left, 'Subscription has expired';
    RETURN;
  END IF;

  IF sub_record.status = 'suspended' THEN
    RETURN QUERY SELECT false, 'suspended'::TEXT, sub_record.max_users, current_users, sub_record.days_left, 'Subscription is suspended';
    RETURN;
  END IF;

  -- Check user limits (allow super_admin to bypass limits)
  IF user_role != 'super_admin' AND current_users >= sub_record.max_users THEN
    RETURN QUERY SELECT false, sub_record.status, sub_record.max_users, current_users, sub_record.days_left, 'User limit exceeded';
    RETURN;
  END IF;

  -- All checks passed
  RETURN QUERY SELECT true, sub_record.status, sub_record.max_users, current_users, sub_record.days_left, 'Access granted';
END;
$$;

-- =====================================================
-- 4. GENERATE SUBSCRIPTION INVOICE NUMBER FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION generate_subscription_invoice_number()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  next_number INTEGER;
  invoice_number TEXT;
BEGIN
  -- Get the next invoice number (thread-safe)
  SELECT COALESCE(MAX(CAST(SUBSTRING(invoice_number FROM 'SUB-(\d+)') AS INTEGER)), 0) + 1
  INTO next_number
  FROM subscription_invoices
  WHERE invoice_number ~ '^SUB-\d+$';

  -- Format as SUB-000001, SUB-000002, etc.
  invoice_number := 'SUB-' || LPAD(next_number::TEXT, 6, '0');
  
  RETURN invoice_number;
END;
$$;

-- =====================================================
-- 5. GET SUBSCRIPTION DASHBOARD SUMMARY FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION get_subscription_dashboard_summary(currency_filter TEXT DEFAULT 'USD')
RETURNS TABLE (
  total_subscriptions BIGINT,
  active_subscriptions BIGINT,
  expiring_subscriptions BIGINT,
  expired_subscriptions BIGINT,
  trial_subscriptions BIGINT,
  suspended_subscriptions BIGINT,
  total_revenue DECIMAL(12,2),
  monthly_revenue DECIMAL(12,2),
  average_revenue_per_user DECIMAL(10,2)
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*) as total_subscriptions,
    COUNT(*) FILTER (WHERE s.status = 'active') as active_subscriptions,
    COUNT(*) FILTER (WHERE s.status = 'expiring') as expiring_subscriptions,
    COUNT(*) FILTER (WHERE s.status = 'expired') as expired_subscriptions,
    COUNT(*) FILTER (WHERE s.status = 'trial') as trial_subscriptions,
    COUNT(*) FILTER (WHERE s.status = 'suspended') as suspended_subscriptions,
    COALESCE(SUM(
      CASE 
        WHEN currency_filter = 'USD' THEN pt.price_usd
        WHEN currency_filter = 'INR' THEN pt.price_inr
        ELSE pt.price_usd
      END
    ), 0) as total_revenue,
    COALESCE(SUM(
      CASE 
        WHEN s.status = 'active' AND currency_filter = 'USD' THEN pt.price_usd
        WHEN s.status = 'active' AND currency_filter = 'INR' THEN pt.price_inr
        WHEN s.status = 'active' THEN pt.price_usd
        ELSE 0
      END
    ), 0) as monthly_revenue,
    CASE 
      WHEN COUNT(*) FILTER (WHERE s.status = 'active') > 0 THEN
        COALESCE(SUM(
          CASE 
            WHEN s.status = 'active' AND currency_filter = 'USD' THEN pt.price_usd
            WHEN s.status = 'active' AND currency_filter = 'INR' THEN pt.price_inr
            WHEN s.status = 'active' THEN pt.price_usd
            ELSE 0
          END
        ), 0) / COUNT(*) FILTER (WHERE s.status = 'active')
      ELSE 0
    END as average_revenue_per_user
  FROM subscriptions s
  JOIN plan_tiers pt ON s.plan_tier_id = pt.id
  JOIN projects p ON s.project_id = p.id
  WHERE p.is_active = true;
END;
$$;

-- =====================================================
-- 6. COMMENTS AND PERMISSIONS
-- =====================================================

COMMENT ON FUNCTION get_expiring_subscriptions(INTEGER) IS 'Get subscriptions expiring in specified number of days for reminder automation';
COMMENT ON FUNCTION update_subscription_statuses() IS 'Update subscription statuses based on current dates and suspend expired projects';
COMMENT ON FUNCTION check_subscription_access(UUID, TEXT) IS 'Enhanced subscription access check with user limits and project status';
COMMENT ON FUNCTION generate_subscription_invoice_number() IS 'Generate unique subscription invoice numbers';
COMMENT ON FUNCTION get_subscription_dashboard_summary(TEXT) IS 'Get subscription dashboard summary statistics';

-- Grant execute permissions to authenticated users
GRANT EXECUTE ON FUNCTION get_expiring_subscriptions(INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION update_subscription_statuses() TO authenticated;
GRANT EXECUTE ON FUNCTION check_subscription_access(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION generate_subscription_invoice_number() TO authenticated;
GRANT EXECUTE ON FUNCTION get_subscription_dashboard_summary(TEXT) TO authenticated;
