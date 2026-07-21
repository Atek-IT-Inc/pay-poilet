-- Verify and fix location data migration
-- Migration: Ensure location fields are properly populated

-- First, let's check the current state of location data
-- This will help us understand if the migration worked correctly

-- Check consultants without location data
DO $$
DECLARE
    consultant_count INTEGER;
    consultant_with_location_count INTEGER;
    employee_count INTEGER;
    employee_with_location_count INTEGER;
BEGIN
    -- Count consultants
    SELECT COUNT(*) INTO consultant_count FROM consultants;
    SELECT COUNT(*) INTO consultant_with_location_count FROM consultants WHERE location IS NOT NULL;
    
    -- Count employees  
    SELECT COUNT(*) INTO employee_count FROM employees;
    SELECT COUNT(*) INTO employee_with_location_count FROM employees WHERE location IS NOT NULL;
    
    RAISE NOTICE 'Consultants: % total, % with location', consultant_count, consultant_with_location_count;
    RAISE NOTICE 'Employees: % total, % with location', employee_count, employee_with_location_count;
END $$;

-- Fix any consultants that still don't have location data
-- Update based on most recent consultant payment location
UPDATE consultants 
SET location = (
  SELECT CASE 
    WHEN cp.pay_location = 'USA' THEN 'USA'
    ELSE 'India'
  END
  FROM consultant_payments cp 
  WHERE cp.consultant_id = consultants.id 
  ORDER BY cp.created_at DESC 
  LIMIT 1
)
WHERE location IS NULL 
AND EXISTS (
  SELECT 1 FROM consultant_payments cp 
  WHERE cp.consultant_id = consultants.id
);

-- For consultants without any payment records, set default to India
UPDATE consultants 
SET location = 'India'
WHERE location IS NULL;

-- Fix any employees that still don't have location data
-- Update based on most recent employee salary location
UPDATE employees 
SET location = (
  SELECT es.place
  FROM employee_salaries es 
  WHERE es.employee_name = employees.name 
  ORDER BY es.created_at DESC 
  LIMIT 1
)
WHERE location IS NULL 
AND EXISTS (
  SELECT 1 FROM employee_salaries es 
  WHERE es.employee_name = employees.name
);

-- For employees without any salary records, set default to India
UPDATE employees 
SET location = 'India'
WHERE location IS NULL;

-- Verify the fix worked
DO $$
DECLARE
    consultant_count INTEGER;
    consultant_with_location_count INTEGER;
    employee_count INTEGER;
    employee_with_location_count INTEGER;
BEGIN
    -- Count consultants
    SELECT COUNT(*) INTO consultant_count FROM consultants;
    SELECT COUNT(*) INTO consultant_with_location_count FROM consultants WHERE location IS NOT NULL;
    
    -- Count employees  
    SELECT COUNT(*) INTO employee_count FROM employees;
    SELECT COUNT(*) INTO employee_with_location_count FROM employees WHERE location IS NOT NULL;
    
    RAISE NOTICE 'After fix - Consultants: % total, % with location', consultant_count, consultant_with_location_count;
    RAISE NOTICE 'After fix - Employees: % total, % with location', employee_count, employee_with_location_count;
END $$;

-- Show sample data for verification
SELECT 'Consultants Sample' as table_name, first_name, last_name, location FROM consultants LIMIT 5;
SELECT 'Employees Sample' as table_name, name, location FROM employees LIMIT 5;
