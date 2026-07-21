-- Multi-Tenant Schema Migration for PayPilot
-- This migration transforms the ATEK application into a multi-tenant system

-- Step 1: Create projects table
CREATE TABLE IF NOT EXISTS projects (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  display_name VARCHAR(255) NOT NULL,
  description TEXT,
  invoice_prefix VARCHAR(10) NOT NULL DEFAULT 'ATEK',
  logo_url TEXT,
  company_address TEXT,
  company_email VARCHAR(255),
  company_phone VARCHAR(50),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure unique invoice prefixes
  CONSTRAINT unique_invoice_prefix UNIQUE (invoice_prefix)
);

-- Create index for better performance
CREATE INDEX IF NOT EXISTS idx_projects_active ON projects(is_active);
CREATE INDEX IF NOT EXISTS idx_projects_name ON projects(name);

-- Step 2: Add super_admin role and project_id to users table
-- First, drop existing role constraint
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;

-- Add project_id column to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS project_id UUID;

-- Add foreign key constraint to projects table
ALTER TABLE users ADD CONSTRAINT fk_users_project
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL;

-- Add new role constraint with super_admin included
ALTER TABLE users 
ADD CONSTRAINT users_role_check 
CHECK (role IN ('super_admin', 'admin', 'hr', 'accountant', 'immigration_manager'));

-- Create index for better performance
CREATE INDEX IF NOT EXISTS idx_users_project_id ON users(project_id);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- Step 3: Add project_id to all operational tables for data isolation
-- Consultants table
ALTER TABLE consultants ADD COLUMN IF NOT EXISTS project_id UUID;
ALTER TABLE consultants ADD CONSTRAINT fk_consultants_project
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_consultants_project_id ON consultants(project_id);

-- Timesheets table
ALTER TABLE timesheets ADD COLUMN IF NOT EXISTS project_id UUID;
ALTER TABLE timesheets ADD CONSTRAINT fk_timesheets_project
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_timesheets_project_id ON timesheets(project_id);

-- Invoices table
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS project_id UUID;
ALTER TABLE invoices ADD CONSTRAINT fk_invoices_project
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_invoices_project_id ON invoices(project_id);

-- Companies table
ALTER TABLE companies ADD COLUMN IF NOT EXISTS project_id UUID;
ALTER TABLE companies ADD CONSTRAINT fk_companies_project
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_companies_project_id ON companies(project_id);

-- Company contacts table
ALTER TABLE company_contacts ADD COLUMN IF NOT EXISTS project_id UUID;
ALTER TABLE company_contacts ADD CONSTRAINT fk_company_contacts_project
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_company_contacts_project_id ON company_contacts(project_id);

-- Employees table
ALTER TABLE employees ADD COLUMN IF NOT EXISTS project_id UUID;
ALTER TABLE employees ADD CONSTRAINT fk_employees_project
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_employees_project_id ON employees(project_id);

-- Employee salaries table
ALTER TABLE employee_salaries ADD COLUMN IF NOT EXISTS project_id UUID;
ALTER TABLE employee_salaries ADD CONSTRAINT fk_employee_salaries_project
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_employee_salaries_project_id ON employee_salaries(project_id);

-- Consultant payments table
ALTER TABLE consultant_payments ADD COLUMN IF NOT EXISTS project_id UUID;
ALTER TABLE consultant_payments ADD CONSTRAINT fk_consultant_payments_project
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_consultant_payments_project_id ON consultant_payments(project_id);

-- Advances table
ALTER TABLE advances ADD COLUMN IF NOT EXISTS project_id UUID;
ALTER TABLE advances ADD CONSTRAINT fk_advances_project
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_advances_project_id ON advances(project_id);

-- Green card tracking table
ALTER TABLE green_card_tracking ADD COLUMN IF NOT EXISTS project_id UUID;
ALTER TABLE green_card_tracking ADD CONSTRAINT fk_green_card_tracking_project
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_green_card_tracking_project_id ON green_card_tracking(project_id);

-- H1B tracking table
ALTER TABLE h1b_tracking ADD COLUMN IF NOT EXISTS project_id UUID;
ALTER TABLE h1b_tracking ADD CONSTRAINT fk_h1b_tracking_project
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_h1b_tracking_project_id ON h1b_tracking(project_id);

-- File attachments table
ALTER TABLE file_attachments ADD COLUMN IF NOT EXISTS project_id UUID;
ALTER TABLE file_attachments ADD CONSTRAINT fk_file_attachments_project
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_file_attachments_project_id ON file_attachments(project_id);

-- Comments table
ALTER TABLE comments ADD COLUMN IF NOT EXISTS project_id UUID;
ALTER TABLE comments ADD CONSTRAINT fk_comments_project
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_comments_project_id ON comments(project_id);

-- Audit logs table
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS project_id UUID;
ALTER TABLE audit_logs ADD CONSTRAINT fk_audit_logs_project
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_audit_logs_project_id ON audit_logs(project_id);

-- Step 4: Update invoice counter system for multi-tenancy
-- Add project_id to invoice_counters table
ALTER TABLE invoice_counters ADD COLUMN IF NOT EXISTS project_id UUID;
ALTER TABLE invoice_counters ADD CONSTRAINT fk_invoice_counters_project
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_invoice_counters_project_id ON invoice_counters(project_id);

-- Update unique constraint to include project_id
ALTER TABLE invoice_counters DROP CONSTRAINT IF EXISTS invoice_counters_year_month_key;
ALTER TABLE invoice_counters ADD CONSTRAINT invoice_counters_project_year_month_key
  UNIQUE (project_id, year, month);

-- Step 5: Create project-specific settings table
CREATE TABLE IF NOT EXISTS project_settings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL,
  key VARCHAR(255) NOT NULL,
  value TEXT,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Foreign key constraint
  CONSTRAINT fk_project_settings_project
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,

  -- Ensure unique keys per project
  CONSTRAINT unique_project_setting_key UNIQUE (project_id, key)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_project_settings_project_id ON project_settings(project_id);
CREATE INDEX IF NOT EXISTS idx_project_settings_key ON project_settings(key);

-- Step 6: Enable Row Level Security (RLS) for multi-tenant data isolation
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

-- Create RLS policies for project-based data isolation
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

-- Step 7: Add comments to document the schema changes
COMMENT ON TABLE projects IS 'Multi-tenant projects table - each project represents a separate company/organization';
COMMENT ON COLUMN users.project_id IS 'Project association for users (NULL for super_admin)';
COMMENT ON CONSTRAINT users_role_check ON users IS 'User roles: super_admin (system-wide), admin (project-wide), hr, accountant, immigration_manager';
COMMENT ON TABLE project_settings IS 'Project-specific configuration settings';
COMMENT ON FUNCTION get_current_user_project_id() IS 'Returns the project_id for the current authenticated user';
COMMENT ON FUNCTION is_current_user_super_admin() IS 'Returns true if the current user is a super_admin';

-- Step 7: Create functions for project-aware invoice numbering
-- Drop existing functions if they exist
DROP FUNCTION IF EXISTS get_next_invoice_number_for_date(DATE);
DROP FUNCTION IF EXISTS get_next_invoice_number_preview_for_date(DATE);

-- Create new project-aware invoice number generation function (database query approach)
CREATE OR REPLACE FUNCTION get_next_invoice_number_for_project_date(
  project_uuid UUID,
  invoice_date DATE
) RETURNS TEXT AS $$
DECLARE
  invoice_year INTEGER;
  invoice_month INTEGER;
  next_counter INTEGER;
  formatted_counter TEXT;
  project_prefix TEXT;
  max_existing_number INTEGER;
BEGIN
  -- Extract year and month from the invoice date
  invoice_year := EXTRACT(YEAR FROM invoice_date);
  invoice_month := EXTRACT(MONTH FROM invoice_date);

  -- Get project invoice prefix
  SELECT invoice_prefix INTO project_prefix
  FROM projects
  WHERE id = project_uuid AND is_active = true;

  -- If project not found or inactive, use default
  IF project_prefix IS NULL THEN
    project_prefix := 'ATEK';
  END IF;

  -- Query the actual invoice records to find the highest existing number for this month
  -- Extract the numeric part from invoice numbers like 'ATEK-INV-202501-000123'
  SELECT COALESCE(MAX(
    CAST(
      SUBSTRING(
        invoice_number FROM
        LENGTH(project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-') + 1
      ) AS INTEGER
    )
  ), 0) INTO max_existing_number
  FROM invoices
  WHERE project_id = project_uuid
    AND invoice_number LIKE project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-%'
    AND LENGTH(invoice_number) = LENGTH(project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-000000');

  -- Next counter is the max existing number + 1
  next_counter := max_existing_number + 1;

  -- Format the counter as 6-digit string with leading zeros
  formatted_counter := LPAD(next_counter::TEXT, 6, '0');

  -- Return the formatted invoice number
  RETURN project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-' || formatted_counter;
END;
$$ LANGUAGE plpgsql;

-- Create preview function that doesn't increment counter (database query approach)
CREATE OR REPLACE FUNCTION get_next_invoice_number_preview_for_project_date(
  project_uuid UUID,
  invoice_date DATE
) RETURNS TEXT AS $$
DECLARE
  invoice_year INTEGER;
  invoice_month INTEGER;
  next_counter INTEGER;
  formatted_counter TEXT;
  project_prefix TEXT;
  max_existing_number INTEGER;
BEGIN
  -- Extract year and month from the invoice date
  invoice_year := EXTRACT(YEAR FROM invoice_date);
  invoice_month := EXTRACT(MONTH FROM invoice_date);

  -- Get project invoice prefix
  SELECT invoice_prefix INTO project_prefix
  FROM projects
  WHERE id = project_uuid AND is_active = true;

  -- If project not found or inactive, use default
  IF project_prefix IS NULL THEN
    project_prefix := 'ATEK';
  END IF;

  -- Query the actual invoice records to find the highest existing number for this month
  -- Extract the numeric part from invoice numbers like 'ATEK-INV-202501-000123'
  SELECT COALESCE(MAX(
    CAST(
      SUBSTRING(
        invoice_number FROM
        LENGTH(project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-') + 1
      ) AS INTEGER
    )
  ), 0) INTO max_existing_number
  FROM invoices
  WHERE project_id = project_uuid
    AND invoice_number LIKE project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-%'
    AND LENGTH(invoice_number) = LENGTH(project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-000000');

  -- Next counter is the max existing number + 1
  next_counter := max_existing_number + 1;

  -- Format the counter as 6-digit string with leading zeros
  formatted_counter := LPAD(next_counter::TEXT, 6, '0');

  -- Return the formatted invoice number
  RETURN project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-' || formatted_counter;
END;
$$ LANGUAGE plpgsql;

-- Add comments to document the new functions
COMMENT ON FUNCTION get_next_invoice_number_for_project_date(UUID, DATE) IS 'Generates the next sequential invoice number for a specific project and date (queries actual invoice records)';
COMMENT ON FUNCTION get_next_invoice_number_preview_for_project_date(UUID, DATE) IS 'Previews the next sequential invoice number for a specific project and date (queries actual invoice records)';
