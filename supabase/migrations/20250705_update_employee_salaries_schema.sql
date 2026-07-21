-- Update employee_salaries table to use employee_name instead of employee_id
-- Migration: Update employee salary schema for manual name input

-- First, add the employee_name column
ALTER TABLE employee_salaries 
ADD COLUMN IF NOT EXISTS employee_name TEXT;

-- Copy existing employee names from the employees table to the new column
UPDATE employee_salaries 
SET employee_name = employees.name 
FROM employees 
WHERE employee_salaries.employee_id = employees.id
AND employee_salaries.employee_name IS NULL;

-- Make employee_name NOT NULL after data migration
ALTER TABLE employee_salaries 
ALTER COLUMN employee_name SET NOT NULL;

-- Drop the foreign key constraint if it exists
ALTER TABLE employee_salaries 
DROP CONSTRAINT IF EXISTS employee_salaries_employee_id_fkey;

-- Drop the employee_id column
ALTER TABLE employee_salaries 
DROP COLUMN IF EXISTS employee_id;

-- Add comment to document the change
COMMENT ON COLUMN employee_salaries.employee_name IS 'Employee name entered manually instead of foreign key reference';

-- Update any existing records to ensure data consistency
UPDATE employee_salaries 
SET employee_name = TRIM(employee_name) 
WHERE employee_name IS NOT NULL;
