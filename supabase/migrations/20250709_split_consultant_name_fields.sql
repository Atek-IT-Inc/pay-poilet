-- Split consultant name field into first_name and last_name
-- Migration: Add first_name and last_name columns to consultants table

-- Step 1: Add the new columns
ALTER TABLE consultants 
ADD COLUMN IF NOT EXISTS first_name VARCHAR(255),
ADD COLUMN IF NOT EXISTS last_name VARCHAR(255);

-- Step 2: Migrate existing data from name field to first_name and last_name
-- This assumes names are in "First Last" format, but handles edge cases
UPDATE consultants 
SET 
  first_name = CASE 
    WHEN POSITION(' ' IN name) > 0 THEN 
      TRIM(SUBSTRING(name FROM 1 FOR POSITION(' ' IN name) - 1))
    ELSE 
      TRIM(name)
  END,
  last_name = CASE 
    WHEN POSITION(' ' IN name) > 0 THEN 
      TRIM(SUBSTRING(name FROM POSITION(' ' IN name) + 1))
    ELSE 
      NULL
  END
WHERE first_name IS NULL AND last_name IS NULL;

-- Step 3: Make first_name required (NOT NULL)
-- First, ensure no NULL values exist in first_name after migration
UPDATE consultants 
SET first_name = COALESCE(TRIM(first_name), 'Unknown')
WHERE first_name IS NULL OR TRIM(first_name) = '';

-- Now add the NOT NULL constraint
ALTER TABLE consultants 
ALTER COLUMN first_name SET NOT NULL;

-- Step 4: Add comments to document the new columns
COMMENT ON COLUMN consultants.first_name IS 'Consultant first name (required)';
COMMENT ON COLUMN consultants.last_name IS 'Consultant last name (optional)';

-- Step 5: Create indexes for better search performance
CREATE INDEX IF NOT EXISTS idx_consultants_first_name ON consultants(first_name);
CREATE INDEX IF NOT EXISTS idx_consultants_last_name ON consultants(last_name);
CREATE INDEX IF NOT EXISTS idx_consultants_full_name ON consultants(first_name, last_name);

-- Step 6: Add a computed column for backward compatibility (optional)
-- This creates a virtual full_name that combines first_name and last_name
-- Note: We'll keep the original 'name' column for now to ensure backward compatibility
-- It will be updated via application logic until all references are migrated

-- Add a trigger to automatically update the 'name' field when first_name or last_name changes
CREATE OR REPLACE FUNCTION update_consultant_name()
RETURNS TRIGGER AS $$
BEGIN
  NEW.name = TRIM(CONCAT(NEW.first_name, ' ', COALESCE(NEW.last_name, '')));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for INSERT and UPDATE operations
DROP TRIGGER IF EXISTS trigger_update_consultant_name ON consultants;
CREATE TRIGGER trigger_update_consultant_name
  BEFORE INSERT OR UPDATE OF first_name, last_name ON consultants
  FOR EACH ROW
  EXECUTE FUNCTION update_consultant_name();

-- Step 7: Update existing records to ensure name field is synchronized
UPDATE consultants 
SET name = TRIM(CONCAT(first_name, ' ', COALESCE(last_name, '')))
WHERE name != TRIM(CONCAT(first_name, ' ', COALESCE(last_name, '')));
