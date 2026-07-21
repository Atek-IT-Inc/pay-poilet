-- Migration: Create safe project deletion function with audit logging
-- Date: 2025-01-31
-- Description: Implements a secure project deletion function that handles cascade deletion
--              and creates audit logs for compliance and tracking purposes

-- Step 1: Create audit log table for project deletions (if not exists)
CREATE TABLE IF NOT EXISTS project_deletion_audit (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL,
  project_name VARCHAR(255) NOT NULL,
  project_invoice_prefix VARCHAR(10),
  deleted_by UUID REFERENCES users(id),
  deleted_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  deletion_reason TEXT,
  
  -- Statistics at time of deletion
  users_count INTEGER DEFAULT 0,
  consultants_count INTEGER DEFAULT 0,
  employees_count INTEGER DEFAULT 0,
  timesheets_count INTEGER DEFAULT 0,
  invoices_count INTEGER DEFAULT 0,
  subscriptions_count INTEGER DEFAULT 0,
  
  -- Additional metadata
  project_data JSONB,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create index for better performance
CREATE INDEX IF NOT EXISTS idx_project_deletion_audit_deleted_at ON project_deletion_audit(deleted_at);
CREATE INDEX IF NOT EXISTS idx_project_deletion_audit_deleted_by ON project_deletion_audit(deleted_by);

-- Step 2: Create function to safely delete a project with audit logging
CREATE OR REPLACE FUNCTION delete_project_with_audit(
  project_uuid UUID,
  deleted_by_user UUID DEFAULT NULL,
  deletion_reason TEXT DEFAULT 'Deleted by Super Admin'
)
RETURNS JSONB AS $$
DECLARE
  v_project_record RECORD;
  v_users_count INTEGER;
  v_consultants_count INTEGER;
  v_employees_count INTEGER;
  v_timesheets_count INTEGER;
  v_invoices_count INTEGER;
  v_subscriptions_count INTEGER;
  v_audit_id UUID;
  v_result JSONB;
BEGIN
  -- Step 1: Verify project exists
  SELECT * INTO v_project_record
  FROM projects
  WHERE id = project_uuid;
  
  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Project not found'
    );
  END IF;
  
  -- Step 2: Count related records before deletion
  SELECT COUNT(*) INTO v_users_count
  FROM users
  WHERE project_id = project_uuid;
  
  SELECT COUNT(*) INTO v_consultants_count
  FROM consultants
  WHERE project_id = project_uuid;
  
  SELECT COUNT(*) INTO v_employees_count
  FROM employees
  WHERE project_id = project_uuid;
  
  SELECT COUNT(*) INTO v_timesheets_count
  FROM timesheets
  WHERE project_id = project_uuid;
  
  SELECT COUNT(*) INTO v_invoices_count
  FROM invoices
  WHERE project_id = project_uuid;
  
  SELECT COUNT(*) INTO v_subscriptions_count
  FROM subscriptions
  WHERE project_id = project_uuid;
  
  -- Step 3: Create audit log entry BEFORE deletion
  INSERT INTO project_deletion_audit (
    project_id,
    project_name,
    project_invoice_prefix,
    deleted_by,
    deletion_reason,
    users_count,
    consultants_count,
    employees_count,
    timesheets_count,
    invoices_count,
    subscriptions_count,
    project_data
  ) VALUES (
    project_uuid,
    v_project_record.name,
    v_project_record.invoice_prefix,
    deleted_by_user,
    deletion_reason,
    v_users_count,
    v_consultants_count,
    v_employees_count,
    v_timesheets_count,
    v_invoices_count,
    v_subscriptions_count,
    row_to_json(v_project_record)::jsonb
  ) RETURNING id INTO v_audit_id;
  
  -- Step 4: Delete the project (CASCADE will handle related records)
  -- The foreign key constraints with ON DELETE CASCADE will automatically delete:
  -- - users (ON DELETE SET NULL, but we'll handle this separately)
  -- - consultants
  -- - timesheets
  -- - invoices
  -- - companies
  -- - company_contacts
  -- - employees
  -- - employee_salaries
  -- - consultant_payments
  -- - advances
  -- - green_card_tracking (via consultants)
  -- - h1b_tracking (via consultants)
  -- - file_attachments
  -- - comments
  -- - audit_logs
  -- - invoice_counters
  -- - project_settings
  -- - subscriptions
  
  -- First, delete users associated with this project (SET NULL constraint)
  DELETE FROM users WHERE project_id = project_uuid;
  
  -- Then delete the project itself
  DELETE FROM projects WHERE id = project_uuid;
  
  -- Step 5: Return success with statistics
  v_result := jsonb_build_object(
    'success', true,
    'audit_id', v_audit_id,
    'project_name', v_project_record.name,
    'deleted_counts', jsonb_build_object(
      'users', v_users_count,
      'consultants', v_consultants_count,
      'employees', v_employees_count,
      'timesheets', v_timesheets_count,
      'invoices', v_invoices_count,
      'subscriptions', v_subscriptions_count
    )
  );
  
  RETURN v_result;
  
EXCEPTION
  WHEN OTHERS THEN
    -- Return error information
    RETURN jsonb_build_object(
      'success', false,
      'error', SQLERRM,
      'error_detail', SQLSTATE
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 3: Add comments to document the function
COMMENT ON FUNCTION delete_project_with_audit(UUID, UUID, TEXT) IS 
  'Safely deletes a project with all related data and creates an audit log entry. ' ||
  'Returns JSON with success status and deletion statistics.';

COMMENT ON TABLE project_deletion_audit IS 
  'Audit log for project deletions, tracking who deleted what and when, ' ||
  'along with statistics of deleted records for compliance and recovery purposes.';

-- Step 4: Grant execute permission to authenticated users (Super Admin only in practice)
-- Note: In production, you should restrict this to super_admin role only
-- This is handled by the application layer (SuperAdminRoute component)

-- Step 5: Create a view for easy audit log querying
CREATE OR REPLACE VIEW project_deletion_audit_view AS
SELECT 
  pda.id,
  pda.project_id,
  pda.project_name,
  pda.project_invoice_prefix,
  pda.deleted_at,
  pda.deletion_reason,
  u.full_name as deleted_by_name,
  u.email as deleted_by_email,
  pda.users_count,
  pda.consultants_count,
  pda.employees_count,
  pda.timesheets_count,
  pda.invoices_count,
  pda.subscriptions_count,
  pda.users_count + pda.consultants_count + pda.employees_count + 
    pda.timesheets_count + pda.invoices_count + pda.subscriptions_count as total_records_deleted
FROM project_deletion_audit pda
LEFT JOIN users u ON pda.deleted_by = u.id
ORDER BY pda.deleted_at DESC;

COMMENT ON VIEW project_deletion_audit_view IS 
  'Human-readable view of project deletion audit logs with user information and total counts.';

