-- Fix project suspension function
-- This script ensures the is_user_project_active function works correctly

-- Drop and recreate the function to ensure it's up to date
DROP FUNCTION IF EXISTS is_user_project_active(UUID);

-- Create the corrected function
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

-- Add comment
COMMENT ON FUNCTION is_user_project_active(UUID) IS 'Checks if a user belongs to an active project';

-- Test the function with some sample data
-- You can run these queries to test:
-- SELECT is_user_project_active('user-id-here');
-- SELECT u.email, u.role, u.project_id, p.name, p.is_active, is_user_project_active(u.id) as can_login
-- FROM users u 
-- LEFT JOIN projects p ON u.project_id = p.id 
-- WHERE u.email IN ('paul@gmail.com', 'dev.emildasolutions@gmail.com');
