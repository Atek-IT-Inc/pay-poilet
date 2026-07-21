-- =====================================================
-- CREATE TEST PROJECTS FOR RENEWAL REMINDER TESTING
-- =====================================================
-- Run this script in Supabase SQL Editor to create 3 test projects
-- with subscriptions expiring in 10, 5, and 3 days
-- =====================================================

-- First, get or create plan tiers for testing
-- We'll use existing plan tiers or create test ones

-- Get existing plan tier IDs (you may need to adjust these based on your actual plan tiers)
-- Run this first to see what plan tiers exist:
-- SELECT id, name, billing_period, price_usd FROM plan_tiers WHERE is_active = true;

-- For this script, we'll assume you have plan tiers with these billing periods
-- If not, uncomment and run the following to create test plan tiers:

/*
INSERT INTO plan_tiers (name, description, max_users, max_consultants, price_usd, price_inr, billing_period, is_active)
VALUES 
  ('Test Monthly Plan', 'Test plan for monthly billing', 10, 5, 99.00, 8000.00, 'monthly', true),
  ('Test Quarterly Plan', 'Test plan for quarterly billing', 20, 10, 270.00, 22000.00, 'quarterly', true),
  ('Test Yearly Plan', 'Test plan for yearly billing', 50, 25, 990.00, 80000.00, 'yearly', true)
ON CONFLICT DO NOTHING;
*/

-- =====================================================
-- CREATE TEST PROJECTS
-- =====================================================

-- 1. Monthly Test Project (expires in 10 days)
INSERT INTO projects (
  name,
  display_name,
  description,
  invoice_prefix,
  company_email,
  company_phone,
  company_address,
  is_active,
  max_consultants,
  max_employees
) VALUES (
  'monthly-test-project',
  'Monthly Test Project',
  'Test project for monthly billing - expires in 10 days',
  'MTP',
  'dev.emildasolutions@gmail.com',
  '+1-555-0001',
  '123 Test Street, Test City, TC 12345',
  true,
  10,
  5
) ON CONFLICT (invoice_prefix) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  company_email = EXCLUDED.company_email,
  is_active = true;

-- 2. Quarterly Test Project (expires in 5 days)
INSERT INTO projects (
  name,
  display_name,
  description,
  invoice_prefix,
  company_email,
  company_phone,
  company_address,
  is_active,
  max_consultants,
  max_employees
) VALUES (
  'quarterly-test-project',
  'Quarterly Test Project',
  'Test project for quarterly billing - expires in 5 days',
  'QTP',
  'sathish@emilda.co',
  '+1-555-0002',
  '456 Test Avenue, Test City, TC 12346',
  true,
  20,
  10
) ON CONFLICT (invoice_prefix) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  company_email = EXCLUDED.company_email,
  is_active = true;

-- 3. Yearly Test Project (expires in 3 days)
INSERT INTO projects (
  name,
  display_name,
  description,
  invoice_prefix,
  company_email,
  company_phone,
  company_address,
  is_active,
  max_consultants,
  max_employees
) VALUES (
  'yearly-test-project',
  'Yearly Test Project',
  'Test project for yearly billing - expires in 3 days',
  'YTP',
  'emlidahq@gmail.com',
  '+1-555-0003',
  '789 Test Boulevard, Test City, TC 12347',
  true,
  50,
  25
) ON CONFLICT (invoice_prefix) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  company_email = EXCLUDED.company_email,
  is_active = true;

-- =====================================================
-- CREATE SUBSCRIPTIONS FOR TEST PROJECTS
-- =====================================================

-- Get the project IDs we just created
DO $$
DECLARE
  monthly_project_id UUID;
  quarterly_project_id UUID;
  yearly_project_id UUID;
  monthly_tier_id UUID;
  quarterly_tier_id UUID;
  yearly_tier_id UUID;
BEGIN
  -- Get project IDs
  SELECT id INTO monthly_project_id FROM projects WHERE invoice_prefix = 'MTP';
  SELECT id INTO quarterly_project_id FROM projects WHERE invoice_prefix = 'QTP';
  SELECT id INTO yearly_project_id FROM projects WHERE invoice_prefix = 'YTP';
  
  -- Get plan tier IDs (adjust these queries based on your actual plan tier names)
  SELECT id INTO monthly_tier_id FROM plan_tiers WHERE billing_period = 'monthly' AND is_active = true LIMIT 1;
  SELECT id INTO quarterly_tier_id FROM plan_tiers WHERE billing_period = 'quarterly' AND is_active = true LIMIT 1;
  SELECT id INTO yearly_tier_id FROM plan_tiers WHERE billing_period = 'yearly' AND is_active = true LIMIT 1;
  
  -- Delete existing subscriptions for these projects (if any)
  DELETE FROM subscriptions WHERE project_id IN (monthly_project_id, quarterly_project_id, yearly_project_id);
  
  -- Create subscription for Monthly Test Project (expires in 10 days)
  INSERT INTO subscriptions (
    project_id,
    plan_tier_id,
    status,
    start_date,
    end_date,
    auto_renew,
    billing_cycle_day,
    discount_percentage,
    grace_period_days,
    payment_status
  ) VALUES (
    monthly_project_id,
    monthly_tier_id,
    'active',
    CURRENT_DATE - INTERVAL '20 days',  -- Started 20 days ago
    CURRENT_DATE + INTERVAL '10 days',  -- Expires in 10 days
    true,
    1,
    0,
    7,
    'unpaid'
  );
  
  -- Create subscription for Quarterly Test Project (expires in 5 days)
  INSERT INTO subscriptions (
    project_id,
    plan_tier_id,
    status,
    start_date,
    end_date,
    auto_renew,
    billing_cycle_day,
    discount_percentage,
    grace_period_days,
    payment_status
  ) VALUES (
    quarterly_project_id,
    quarterly_tier_id,
    'active',
    CURRENT_DATE - INTERVAL '85 days',  -- Started 85 days ago (3 months - 5 days)
    CURRENT_DATE + INTERVAL '5 days',   -- Expires in 5 days
    true,
    1,
    0,
    7,
    'unpaid'
  );
  
  -- Create subscription for Yearly Test Project (expires in 3 days)
  INSERT INTO subscriptions (
    project_id,
    plan_tier_id,
    status,
    start_date,
    end_date,
    auto_renew,
    billing_cycle_day,
    discount_percentage,
    grace_period_days,
    payment_status
  ) VALUES (
    yearly_project_id,
    yearly_tier_id,
    'active',
    CURRENT_DATE - INTERVAL '362 days',  -- Started 362 days ago (1 year - 3 days)
    CURRENT_DATE + INTERVAL '3 days',    -- Expires in 3 days
    true,
    1,
    0,
    7,
    'unpaid'
  );
  
  RAISE NOTICE 'Test projects and subscriptions created successfully!';
  RAISE NOTICE 'Monthly Project ID: %', monthly_project_id;
  RAISE NOTICE 'Quarterly Project ID: %', quarterly_project_id;
  RAISE NOTICE 'Yearly Project ID: %', yearly_project_id;
END $$;

-- =====================================================
-- VERIFICATION QUERIES
-- =====================================================

-- View the created test projects
SELECT 
  p.id,
  p.display_name,
  p.invoice_prefix,
  p.company_email,
  s.status,
  s.start_date,
  s.end_date,
  (s.end_date - CURRENT_DATE) as days_until_expiry,
  pt.name as plan_name,
  pt.billing_period,
  pt.price_usd
FROM projects p
LEFT JOIN subscriptions s ON p.id = s.project_id
LEFT JOIN plan_tiers pt ON s.plan_tier_id = pt.id
WHERE p.invoice_prefix IN ('MTP', 'QTP', 'YTP')
ORDER BY s.end_date;

-- =====================================================
-- CLEANUP (Run this to remove test projects later)
-- =====================================================

/*
-- Uncomment to delete test projects and their subscriptions
DELETE FROM subscriptions WHERE project_id IN (
  SELECT id FROM projects WHERE invoice_prefix IN ('MTP', 'QTP', 'YTP')
);

DELETE FROM projects WHERE invoice_prefix IN ('MTP', 'QTP', 'YTP');
*/

