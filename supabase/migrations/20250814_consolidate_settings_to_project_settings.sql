-- Consolidate Settings Migration
-- This migration consolidates all settings from the 'settings' table into 'project_settings' table
-- and ensures all settings are properly associated with project_id

-- Step 1: Migrate unique settings from 'settings' table to 'project_settings' table
-- Handle conflicts by keeping the most recent value (settings table takes precedence as it's more actively used)

INSERT INTO project_settings (project_id, key, value, description, created_at, updated_at)
SELECT 
  s.project_id,
  s.key,
  s.value,
  s.description,
  s.created_at,
  s.updated_at
FROM settings s
WHERE NOT EXISTS (
  SELECT 1 FROM project_settings ps 
  WHERE ps.project_id = s.project_id AND ps.key = s.key
)
ON CONFLICT (project_id, key) DO NOTHING;

-- Step 2: Update existing project_settings with values from settings table where settings table has more recent data
-- This handles cases where both tables have the same key but different values
UPDATE project_settings 
SET 
  value = s.value,
  description = s.description,
  updated_at = s.updated_at
FROM settings s
WHERE project_settings.project_id = s.project_id 
  AND project_settings.key = s.key
  AND s.updated_at > project_settings.updated_at;

-- Step 3: Handle specific conflicts by taking the most appropriate value
-- For consultant_tax_percentage, take the value from settings table (22%) as it's more recent
UPDATE project_settings 
SET 
  value = '22',
  description = 'Default tax percentage for consultants',
  updated_at = NOW()
WHERE key = 'consultant_tax_percentage' 
  AND project_id = '5648c90e-66e5-4d72-8204-69f3da13dc51';

-- Step 4: Ensure default_fx_rate uses the more recent value from settings table
UPDATE project_settings 
SET 
  value = '83.25',
  description = 'Default USD to INR exchange rate',
  updated_at = NOW()
WHERE key = 'default_fx_rate' 
  AND project_id = '5648c90e-66e5-4d72-8204-69f3da13dc51';

-- Step 5: Add any missing critical settings that should exist in project_settings
-- Insert invoice_email_template if it doesn't exist
INSERT INTO project_settings (project_id, key, value, description, created_at, updated_at)
SELECT 
  '5648c90e-66e5-4d72-8204-69f3da13dc51',
  'invoice_email_template',
  'Hi Teams,

Please find {{ConsultantName}}''s invoice for the week {{Period}} below. Kindly let me know if you need additional information.

📄 INVOICE PDF DOWNLOAD:
• Invoice PDF will be available for download

Note: The invoice PDF will be included when the email is sent.

Please acknowledge the email after you receive the timesheets and invoice for this month

Thank you,

Accounts | Atek IT Inc
M: +1 704.666.1681
Email: Accounts@atekit.com
www.ATEKIT.com
Address: 7460 Warren Pkwy,
Suite 100-148, Frisco, TX 75034.',
  'Custom email template for invoice emails',
  NOW(),
  NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM project_settings 
  WHERE project_id = '5648c90e-66e5-4d72-8204-69f3da13dc51' 
    AND key = 'invoice_email_template'
);

-- Step 6: Insert uscis_access_token if it doesn't exist
INSERT INTO project_settings (project_id, key, value, description, created_at, updated_at)
SELECT 
  '5648c90e-66e5-4d72-8204-69f3da13dc51',
  'uscis_access_token',
  '{"access_token":"HWABZQb3vHL3GZyVjAqYxn4GNjHW","expires_at":1752215018989}',
  'Cached USCIS API access token',
  NOW(),
  NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM project_settings 
  WHERE project_id = '5648c90e-66e5-4d72-8204-69f3da13dc51' 
    AND key = 'uscis_access_token'
);

-- Step 7: Verify the migration by showing final state
-- This is for verification purposes and will be shown in the migration output
DO $$
DECLARE
  settings_count INTEGER;
  project_settings_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO settings_count FROM settings;
  SELECT COUNT(*) INTO project_settings_count FROM project_settings;
  
  RAISE NOTICE 'Migration completed:';
  RAISE NOTICE 'Settings table records: %', settings_count;
  RAISE NOTICE 'Project_settings table records: %', project_settings_count;
END $$;

-- Step 8: Add comments to document the consolidation
COMMENT ON TABLE project_settings IS 'Consolidated project-specific settings table - all settings should use this table instead of the deprecated settings table';

-- Step 9: Create a view for backward compatibility (optional, can be removed later)
-- This allows existing code to continue working while we update the services
CREATE OR REPLACE VIEW settings_view AS
SELECT 
  ps.id,
  ps.key,
  ps.value,
  ps.description,
  ps.created_at,
  ps.updated_at,
  ps.project_id
FROM project_settings ps;

COMMENT ON VIEW settings_view IS 'Backward compatibility view - maps to project_settings table. This view should be removed after all code is updated to use project_settings directly.';
