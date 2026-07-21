-- Update Green Card Tracking table schema
-- Migration: Remove country_of_chargeability, replace perm_filed_date with perm_status, add case_number and job_title

-- Add new fields first
ALTER TABLE green_card_tracking 
ADD COLUMN IF NOT EXISTS case_number VARCHAR(50),
ADD COLUMN IF NOT EXISTS job_title VARCHAR(255);

-- Add perm_status column with check constraint
ALTER TABLE green_card_tracking 
ADD COLUMN IF NOT EXISTS perm_status VARCHAR(20) NOT NULL DEFAULT 'Not Filed' 
CHECK (perm_status IN ('Not Filed', 'Filed', 'Approved', 'Denied'));

-- Migrate existing perm_filed_date data to perm_status
-- If perm_filed_date exists, set status to 'Filed', otherwise 'Not Filed'
UPDATE green_card_tracking 
SET perm_status = CASE 
  WHEN perm_filed_date IS NOT NULL THEN 'Filed'
  ELSE 'Not Filed'
END
WHERE perm_status = 'Not Filed';

-- Drop the old columns
ALTER TABLE green_card_tracking 
DROP COLUMN IF EXISTS country_of_chargeability,
DROP COLUMN IF EXISTS perm_filed_date;

-- Add comments to document the new columns
COMMENT ON COLUMN green_card_tracking.case_number IS 'Case number for the green card application (format: G-100-24347-538020)';
COMMENT ON COLUMN green_card_tracking.job_title IS 'Job title for the green card application';
COMMENT ON COLUMN green_card_tracking.perm_status IS 'Status of PERM labor certification (Not Filed, Filed, Approved, Denied)';

-- Update the table comment
COMMENT ON TABLE green_card_tracking IS 'Tracks green card application process for consultants with case numbers and job titles';

-- Create index for case_number for better search performance
CREATE INDEX IF NOT EXISTS idx_green_card_case_number ON green_card_tracking(case_number);
CREATE INDEX IF NOT EXISTS idx_green_card_perm_status ON green_card_tracking(perm_status);
