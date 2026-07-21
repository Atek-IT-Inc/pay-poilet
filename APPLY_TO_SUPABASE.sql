-- =====================================================
-- PROJECT SUSPENSION SYSTEM - SUPABASE DATABASE SETUP
-- =====================================================
-- Copy and paste this ENTIRE script into your Supabase SQL Editor
-- and click RUN to create all necessary functions

-- Step 1: Add suspension tracking columns to projects table (if not exists)
ALTER TABLE projects ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS suspension_reason TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS suspended_by UUID REFERENCES users(id);

-- Add comments to document the new columns
COMMENT ON COLUMN projects.suspended_at IS 'Timestamp when the project was suspended';
COMMENT ON COLUMN projects.suspension_reason IS 'Reason provided for project suspension';
COMMENT ON COLUMN projects.suspended_by IS 'User ID of the super admin who suspended the project';

-- Step 2: Create function to suspend a project
CREATE OR REPLACE FUNCTION suspend_project(
  project_uuid UUID,
  reason TEXT DEFAULT 'Administrative action',
  suspended_by_user UUID DEFAULT NULL
)
RETURNS BOOLEAN AS $$
BEGIN
  UPDATE projects 
  SET 
    is_active = FALSE,
    suspended_at = NOW(),
    suspension_reason = reason,
    suspended_by = suspended_by_user,
    updated_at = NOW()
  WHERE id = project_uuid;
  
  RETURN FOUND;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 3: Create function to activate a project
CREATE OR REPLACE FUNCTION activate_project(
  project_uuid UUID
)
RETURNS BOOLEAN AS $$
BEGIN
  UPDATE projects 
  SET 
    is_active = TRUE,
    suspended_at = NULL,
    suspension_reason = NULL,
    suspended_by = NULL,
    updated_at = NOW()
  WHERE id = project_uuid;
  
  RETURN FOUND;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 4: Create function to check if a user's project is active
CREATE OR REPLACE FUNCTION is_user_project_active(user_uuid UUID)
RETURNS BOOLEAN AS $$
DECLARE
  user_role TEXT;
  user_project_id UUID;
  project_active BOOLEAN;
BEGIN
  -- Get user role and project_id
  SELECT role, project_id INTO user_role, user_project_id
  FROM users 
  WHERE id = user_uuid;
  
  -- If user not found, return false
  IF user_role IS NULL THEN
    RETURN FALSE;
  END IF;
  
  -- For super_admin users, always return true
  IF user_role = 'super_admin' THEN
    RETURN TRUE;
  END IF;
  
  -- If user has no project_id assigned
  IF user_project_id IS NULL THEN
    -- For admin users without project_id, check if there are any active projects
    -- This handles legacy admin users who might not have been assigned to a project
    IF user_role = 'admin' THEN
      SELECT EXISTS(SELECT 1 FROM projects WHERE is_active = TRUE) INTO project_active;
      RETURN project_active;
    END IF;
    
    -- For non-admin users without project_id, deny access
    RETURN FALSE;
  END IF;
  
  -- For users with project_id, check if their project is active
  SELECT p.is_active INTO project_active
  FROM projects p
  WHERE p.id = user_project_id;
  
  -- Return false if project not found or project is inactive
  RETURN COALESCE(project_active, FALSE);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 5: Create function to get project suspension details
CREATE OR REPLACE FUNCTION get_project_suspension_info(project_uuid UUID)
RETURNS TABLE(
  is_suspended BOOLEAN,
  suspended_at TIMESTAMP WITH TIME ZONE,
  suspension_reason TEXT,
  suspended_by_name TEXT,
  suspended_by_email TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    NOT p.is_active as is_suspended,
    p.suspended_at,
    p.suspension_reason,
    u.full_name as suspended_by_name,
    u.email as suspended_by_email
  FROM projects p
  LEFT JOIN users u ON p.suspended_by = u.id
  WHERE p.id = project_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 6: Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_projects_suspension ON projects(is_active, suspended_at);
CREATE INDEX IF NOT EXISTS idx_users_project_active ON users(project_id, is_active);

-- Step 7: Add comments to document the functions
COMMENT ON FUNCTION suspend_project(UUID, TEXT, UUID) IS 'Suspends a project with reason and tracking';
COMMENT ON FUNCTION activate_project(UUID) IS 'Activates a suspended project';
COMMENT ON FUNCTION is_user_project_active(UUID) IS 'Checks if a user belongs to an active project';
COMMENT ON FUNCTION get_project_suspension_info(UUID) IS 'Returns detailed suspension information for a project';

-- =====================================================
-- VERIFICATION - Run these queries after the above
-- =====================================================

-- Verify functions were created successfully
SELECT 
  routine_name, 
  routine_type,
  data_type as return_type
FROM information_schema.routines 
WHERE routine_schema = 'public' 
AND routine_name IN ('suspend_project', 'activate_project', 'is_user_project_active', 'get_project_suspension_info')
ORDER BY routine_name;

-- Check current projects and their status
SELECT 
  id,
  name,
  display_name,
  is_active,
  suspended_at,
  suspension_reason
FROM projects
ORDER BY is_active DESC, name;

-- Test the is_user_project_active function for key users
SELECT 
  u.email, 
  u.role, 
  u.project_id, 
  p.name as project_name,
  p.is_active as project_active,
  is_user_project_active(u.id) as can_login
FROM users u 
LEFT JOIN projects p ON u.project_id = p.id 
WHERE u.email IN ('paul@gmail.com', 'dev.emildasolutions@gmail.com')
ORDER BY u.email;

-- =====================================================
-- PROJECT DELETION SYSTEM WITH AUDIT LOGGING
-- =====================================================
-- This section creates the project deletion function with
-- comprehensive audit logging for compliance and tracking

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

-- Step 4: Create a view for easy audit log querying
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

-- =====================================================
-- SETUP COMPLETE
-- =====================================================
-- If you see results from the verification queries above,
-- the functions have been created successfully and the
-- project suspension and deletion systems should now work in your app.
-- =====================================================
