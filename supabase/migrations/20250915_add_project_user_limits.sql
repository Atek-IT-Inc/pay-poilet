-- Add user limits and admin management to projects
-- Migration: Add project-specific user limits and admin user management

-- Step 1: Add user limit columns to projects table
ALTER TABLE projects ADD COLUMN IF NOT EXISTS max_consultants INTEGER DEFAULT 20;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS max_employees INTEGER DEFAULT 5;

-- Add comments to document the new columns
COMMENT ON COLUMN projects.max_consultants IS 'Maximum number of consultants allowed for this project';
COMMENT ON COLUMN projects.max_employees IS 'Maximum number of employees allowed for this project';

-- Step 2: Create function to get current user counts for a project
CREATE OR REPLACE FUNCTION get_project_user_counts(project_uuid UUID)
RETURNS TABLE(
  consultant_count INTEGER,
  employee_count INTEGER,
  admin_count INTEGER,
  total_users INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    (SELECT COUNT(*)::INTEGER FROM consultants WHERE project_id = project_uuid),
    (SELECT COUNT(*)::INTEGER FROM employees WHERE project_id = project_uuid),
    (SELECT COUNT(*)::INTEGER FROM users WHERE project_id = project_uuid AND role = 'admin'),
    (SELECT COUNT(*)::INTEGER FROM users WHERE project_id = project_uuid AND role != 'super_admin')
  ;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 3: Create function to validate user limits before creation
CREATE OR REPLACE FUNCTION validate_project_user_limits(
  project_uuid UUID,
  user_type TEXT -- 'consultant' or 'employee'
)
RETURNS BOOLEAN AS $$
DECLARE
  current_consultants INTEGER;
  current_employees INTEGER;
  max_consultants INTEGER;
  max_employees INTEGER;
BEGIN
  -- Get current counts and limits
  SELECT 
    (SELECT COUNT(*) FROM consultants WHERE project_id = project_uuid),
    (SELECT COUNT(*) FROM employees WHERE project_id = project_uuid),
    p.max_consultants,
    p.max_employees
  INTO current_consultants, current_employees, max_consultants, max_employees
  FROM projects p
  WHERE p.id = project_uuid;

  -- Check limits based on user type
  IF user_type = 'consultant' THEN
    RETURN current_consultants < max_consultants;
  ELSIF user_type = 'employee' THEN
    RETURN current_employees < max_employees;
  ELSE
    -- For other user types (admin, hr, etc.), no limit
    RETURN TRUE;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 4: Create function to get project limits and usage
CREATE OR REPLACE FUNCTION get_project_limits_summary(project_uuid UUID)
RETURNS TABLE(
  project_id UUID,
  project_name TEXT,
  max_consultants INTEGER,
  max_employees INTEGER,
  current_consultants INTEGER,
  current_employees INTEGER,
  consultants_remaining INTEGER,
  employees_remaining INTEGER,
  consultants_usage_percent NUMERIC,
  employees_usage_percent NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    p.id,
    p.display_name,
    p.max_consultants,
    p.max_employees,
    (SELECT COUNT(*)::INTEGER FROM consultants WHERE project_id = p.id),
    (SELECT COUNT(*)::INTEGER FROM employees WHERE project_id = p.id),
    (p.max_consultants - (SELECT COUNT(*)::INTEGER FROM consultants WHERE project_id = p.id)),
    (p.max_employees - (SELECT COUNT(*)::INTEGER FROM employees WHERE project_id = p.id)),
    ROUND(
      (SELECT COUNT(*)::NUMERIC FROM consultants WHERE project_id = p.id) / 
      NULLIF(p.max_consultants, 0) * 100, 2
    ),
    ROUND(
      (SELECT COUNT(*)::NUMERIC FROM employees WHERE project_id = p.id) / 
      NULLIF(p.max_employees, 0) * 100, 2
    )
  FROM projects p
  WHERE p.id = project_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 5: Create trigger function to validate limits before insert
CREATE OR REPLACE FUNCTION check_user_limits_trigger()
RETURNS TRIGGER AS $$
BEGIN
  -- Only check for consultants and employees
  IF TG_TABLE_NAME = 'consultants' THEN
    IF NOT validate_project_user_limits(NEW.project_id, 'consultant') THEN
      RAISE EXCEPTION 'Cannot create consultant: Maximum limit reached for this project';
    END IF;
  ELSIF TG_TABLE_NAME = 'employees' THEN
    IF NOT validate_project_user_limits(NEW.project_id, 'employee') THEN
      RAISE EXCEPTION 'Cannot create employee: Maximum limit reached for this project';
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Step 6: Create triggers to enforce limits
DROP TRIGGER IF EXISTS consultants_limit_check ON consultants;
CREATE TRIGGER consultants_limit_check
  BEFORE INSERT ON consultants
  FOR EACH ROW
  EXECUTE FUNCTION check_user_limits_trigger();

DROP TRIGGER IF EXISTS employees_limit_check ON employees;
CREATE TRIGGER employees_limit_check
  BEFORE INSERT ON employees
  FOR EACH ROW
  EXECUTE FUNCTION check_user_limits_trigger();

-- Step 7: Update existing projects with default limits
UPDATE projects
SET
  max_consultants = 20,
  max_employees = 5,
  updated_at = NOW()
WHERE max_consultants IS NULL OR max_employees IS NULL;

-- Step 8: Add indexes for better performance
CREATE INDEX IF NOT EXISTS idx_projects_limits ON projects(max_consultants, max_employees);

-- Step 9: Add comments to document the functions
COMMENT ON FUNCTION get_project_user_counts(UUID) IS 'Returns current user counts for a specific project';
COMMENT ON FUNCTION validate_project_user_limits(UUID, TEXT) IS 'Validates if a new user can be created without exceeding project limits';
COMMENT ON FUNCTION get_project_limits_summary(UUID) IS 'Returns comprehensive project limits and usage summary';
COMMENT ON FUNCTION check_user_limits_trigger() IS 'Trigger function to enforce user limits before creation';
