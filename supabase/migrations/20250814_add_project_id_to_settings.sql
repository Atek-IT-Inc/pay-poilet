-- Add project_id to settings table for multi-tenant support
-- Migration: Add project_id column to settings table and migrate existing data to ATEK project

-- Step 1: Add project_id column to settings table
ALTER TABLE settings ADD COLUMN IF NOT EXISTS project_id UUID;

-- Step 2: Add foreign key constraint to projects table
ALTER TABLE settings ADD CONSTRAINT fk_settings_project
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;

-- Step 3: Create index for better performance
CREATE INDEX IF NOT EXISTS idx_settings_project_id ON settings(project_id);

-- Step 4: Migrate existing settings data to ATEK project
-- Get the ATEK project ID and update all existing settings
UPDATE settings 
SET project_id = (
  SELECT id FROM projects 
  WHERE name = 'atek-it-inc' 
  LIMIT 1
)
WHERE project_id IS NULL;

-- Step 5: Make project_id NOT NULL after migration
ALTER TABLE settings ALTER COLUMN project_id SET NOT NULL;

-- Step 6: Drop old unique constraint on key only and add new constraint for project_id + key combination
ALTER TABLE settings DROP CONSTRAINT IF EXISTS settings_key_key;
ALTER TABLE settings ADD CONSTRAINT unique_settings_project_key UNIQUE (project_id, key);

-- Step 7: Row Level Security for settings table
-- Note: RLS is temporarily disabled to avoid authentication issues with client operations
-- The settingsService handles project-based filtering at the application level
-- RLS can be enabled later when proper authentication context is established
-- ALTER TABLE settings ENABLE ROW LEVEL SECURITY;

-- Step 9: Add comments to document the changes
COMMENT ON COLUMN settings.project_id IS 'Project association for settings - enables multi-tenant support';
COMMENT ON CONSTRAINT unique_settings_project_key ON settings IS 'Ensures unique setting keys per project';
