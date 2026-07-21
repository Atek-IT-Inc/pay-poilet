-- Enable Row Level Security (RLS) for Multi-Tenant Data Isolation
-- This migration enables RLS and creates policies for project-based data isolation

-- Enable RLS on all tables that have project_id
ALTER TABLE consultants ENABLE ROW LEVEL SECURITY;
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE timesheets ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE advances ENABLE ROW LEVEL SECURITY;
ALTER TABLE consultant_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE green_card_tracking ENABLE ROW LEVEL SECURITY;
ALTER TABLE h1b_tracking ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_settings ENABLE ROW LEVEL SECURITY;

-- Drop existing helper functions if they exist
DROP FUNCTION IF EXISTS get_current_user_project_id();
DROP FUNCTION IF EXISTS is_current_user_super_admin();

-- Helper function to get current user's project_id
CREATE OR REPLACE FUNCTION get_current_user_project_id() RETURNS UUID AS $$
BEGIN
  -- For authenticated users, get project_id from users table
  -- Super admins (project_id = NULL) can access all projects
  RETURN (
    SELECT project_id 
    FROM users 
    WHERE email = current_setting('request.jwt.claims', true)::json->>'email'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Helper function to check if current user is super admin
CREATE OR REPLACE FUNCTION is_current_user_super_admin() RETURNS BOOLEAN AS $$
BEGIN
  RETURN (
    SELECT role = 'super_admin'
    FROM users 
    WHERE email = current_setting('request.jwt.claims', true)::json->>'email'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can only access consultants from their project" ON consultants;
DROP POLICY IF EXISTS "Users can only access companies from their project" ON companies;
DROP POLICY IF EXISTS "Users can only access timesheets from their project" ON timesheets;
DROP POLICY IF EXISTS "Users can only access invoices from their project" ON invoices;
DROP POLICY IF EXISTS "Users can only access employees from their project" ON employees;
DROP POLICY IF EXISTS "Users can only access employee transactions from their project" ON employee_transactions;
DROP POLICY IF EXISTS "Users can only access advances from their project" ON advances;
DROP POLICY IF EXISTS "Users can only access consultant payments from their project" ON consultant_payments;
DROP POLICY IF EXISTS "Users can only access green card tracking from their project" ON green_card_tracking;
DROP POLICY IF EXISTS "Users can only access h1b tracking from their project" ON h1b_tracking;
DROP POLICY IF EXISTS "Users can only access audit logs from their project" ON audit_logs;
DROP POLICY IF EXISTS "Users can only access invoice counters from their project" ON invoice_counters;
DROP POLICY IF EXISTS "Users can only access project settings from their project" ON project_settings;

-- Consultants table policies
CREATE POLICY "Users can only access consultants from their project" ON consultants
  FOR ALL USING (
    is_current_user_super_admin() OR 
    project_id = get_current_user_project_id()
  );

-- Companies table policies
CREATE POLICY "Users can only access companies from their project" ON companies
  FOR ALL USING (
    is_current_user_super_admin() OR 
    project_id = get_current_user_project_id()
  );

-- Timesheets table policies
CREATE POLICY "Users can only access timesheets from their project" ON timesheets
  FOR ALL USING (
    is_current_user_super_admin() OR 
    project_id = get_current_user_project_id()
  );

-- Invoices table policies
CREATE POLICY "Users can only access invoices from their project" ON invoices
  FOR ALL USING (
    is_current_user_super_admin() OR 
    project_id = get_current_user_project_id()
  );

-- Employees table policies
CREATE POLICY "Users can only access employees from their project" ON employees
  FOR ALL USING (
    is_current_user_super_admin() OR 
    project_id = get_current_user_project_id()
  );

-- Employee transactions table policies
CREATE POLICY "Users can only access employee transactions from their project" ON employee_transactions
  FOR ALL USING (
    is_current_user_super_admin() OR 
    project_id = get_current_user_project_id()
  );

-- Advances table policies
CREATE POLICY "Users can only access advances from their project" ON advances
  FOR ALL USING (
    is_current_user_super_admin() OR 
    project_id = get_current_user_project_id()
  );

-- Consultant payments table policies
CREATE POLICY "Users can only access consultant payments from their project" ON consultant_payments
  FOR ALL USING (
    is_current_user_super_admin() OR 
    project_id = get_current_user_project_id()
  );

-- Green card tracking table policies
CREATE POLICY "Users can only access green card tracking from their project" ON green_card_tracking
  FOR ALL USING (
    is_current_user_super_admin() OR 
    project_id = get_current_user_project_id()
  );

-- H1B tracking table policies
CREATE POLICY "Users can only access h1b tracking from their project" ON h1b_tracking
  FOR ALL USING (
    is_current_user_super_admin() OR 
    project_id = get_current_user_project_id()
  );

-- Audit logs table policies
CREATE POLICY "Users can only access audit logs from their project" ON audit_logs
  FOR ALL USING (
    is_current_user_super_admin() OR 
    project_id = get_current_user_project_id()
  );

-- Invoice counters table policies
CREATE POLICY "Users can only access invoice counters from their project" ON invoice_counters
  FOR ALL USING (
    is_current_user_super_admin() OR 
    project_id = get_current_user_project_id()
  );

-- Project settings table policies
CREATE POLICY "Users can only access project settings from their project" ON project_settings
  FOR ALL USING (
    is_current_user_super_admin() OR 
    project_id = get_current_user_project_id()
  );

-- Add comments to document the functions
COMMENT ON FUNCTION get_current_user_project_id() IS 'Returns the project_id for the current authenticated user';
COMMENT ON FUNCTION is_current_user_super_admin() IS 'Returns true if the current user is a super_admin';
