-- =====================================================
-- PROJECT SUSPENSION SYSTEM - DATABASE FUNCTIONS
-- =====================================================
-- Run this script in your Supabase SQL Editor to create
-- all necessary functions for the project suspension system
-- =====================================================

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
-- VERIFICATION QUERIES
-- =====================================================
-- Run these queries to test the functions after creation:

-- Test 1: Check if functions exist
-- SELECT routine_name, routine_type 
-- FROM information_schema.routines 
-- WHERE routine_schema = 'public' 
-- AND routine_name IN ('suspend_project', 'activate_project', 'is_user_project_active', 'get_project_suspension_info');

-- Test 2: Test user project status for specific users
-- SELECT 
--   u.email, 
--   u.role, 
--   u.project_id, 
--   p.name as project_name,
--   p.is_active as project_active,
--   is_user_project_active(u.id) as can_login
-- FROM users u 
-- LEFT JOIN projects p ON u.project_id = p.id 
-- WHERE u.email IN ('paul@gmail.com', 'dev.emildasolutions@gmail.com')
-- ORDER BY u.email;

-- Test 3: List all projects with their status
-- SELECT 
--   id,
--   name,
--   display_name,
--   is_active,
--   suspended_at,
--   suspension_reason
-- FROM projects
-- ORDER BY is_active DESC, name;

-- =====================================================
-- SETUP COMPLETE
-- =====================================================
-- All functions have been created successfully.
-- You can now use the project suspension system in your application.
-- =====================================================
