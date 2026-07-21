-- Add location fields to consultants and employees tables
-- Migration: Add location field for currency filtering functionality

-- Add location column to consultants table
ALTER TABLE consultants 
ADD COLUMN IF NOT EXISTS location VARCHAR(10) NOT NULL DEFAULT 'India' 
CHECK (location IN ('India', 'USA'));

-- Add location column to employees table  
ALTER TABLE employees 
ADD COLUMN IF NOT EXISTS location VARCHAR(10) NOT NULL DEFAULT 'India' 
CHECK (location IN ('India', 'USA'));

-- Add comments to document the columns
COMMENT ON COLUMN consultants.location IS 'Consultant location for currency filtering (India/USA)';
COMMENT ON COLUMN employees.location IS 'Employee location for currency filtering (India/USA)';

-- Create indexes for location filtering
CREATE INDEX IF NOT EXISTS idx_consultants_location ON consultants(location);
CREATE INDEX IF NOT EXISTS idx_employees_location ON employees(location);

-- Update existing consultants based on pay_location from consultant_payments if available
-- This is a best-effort migration - consultants without payment records will default to 'India'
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
WHERE EXISTS (
  SELECT 1 FROM consultant_payments cp 
  WHERE cp.consultant_id = consultants.id
);

-- Update existing employees based on place from employee_salaries if available
-- This is a best-effort migration - employees without salary records will default to 'India'
UPDATE employees 
SET location = (
  SELECT es.place
  FROM employee_salaries es 
  WHERE es.employee_name = employees.name 
  ORDER BY es.created_at DESC 
  LIMIT 1
)
WHERE EXISTS (
  SELECT 1 FROM employee_salaries es 
  WHERE es.employee_name = employees.name
);

-- Add constraints to ensure data consistency
ALTER TABLE consultants 
ADD CONSTRAINT consultants_location_check 
CHECK (location IN ('India', 'USA'));

ALTER TABLE employees 
ADD CONSTRAINT employees_location_check 
CHECK (location IN ('India', 'USA'));
