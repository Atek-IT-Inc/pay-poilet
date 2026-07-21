-- Migration: Restore CHECK constraints for status fields after removing USCIS API integration
-- Date: 2025-08-11
-- Description: Restore enum constraints for i140_status, i485_status, and case_status fields to support dropdown options

-- Restore CHECK constraints for Green Card tracking status fields
ALTER TABLE green_card_tracking 
ADD CONSTRAINT green_card_tracking_i140_status_check 
CHECK (i140_status IN ('Not Filed', 'Filed', 'Pending', 'Approved', 'Denied'));

ALTER TABLE green_card_tracking 
ADD CONSTRAINT green_card_tracking_i485_status_check 
CHECK (i485_status IN ('Not Filed', 'Filed', 'Pending', 'Approved', 'Denied'));

-- Reduce field length back to reasonable size for dropdown values
ALTER TABLE green_card_tracking 
ALTER COLUMN i140_status TYPE VARCHAR(20);

ALTER TABLE green_card_tracking 
ALTER COLUMN i485_status TYPE VARCHAR(20);

-- Update comments to reflect manual entry purpose
COMMENT ON COLUMN green_card_tracking.i140_status IS 'I-140 status selected from dropdown options (Not Filed, Filed, Pending, Approved, Denied)';
COMMENT ON COLUMN green_card_tracking.i485_status IS 'I-485 status selected from dropdown options (Not Filed, Filed, Pending, Approved, Denied)';

-- Update the table comment
COMMENT ON TABLE green_card_tracking IS 'Tracks green card application process for consultants with manual status entry via dropdown selections';

-- Add CHECK constraint for H1B tracking case_status field
ALTER TABLE h1b_tracking 
ADD CONSTRAINT h1b_tracking_case_status_check 
CHECK (case_status IN ('Not Filed', 'Filed', 'Pending', 'Approved', 'Denied'));

-- Update comment for H1B case_status field
COMMENT ON COLUMN h1b_tracking.case_status IS 'Case status selected from dropdown options (Not Filed, Filed, Pending, Approved, Denied)';

-- Set default values for status fields to ensure consistency
UPDATE green_card_tracking SET i140_status = 'Not Filed' WHERE i140_status IS NULL OR i140_status = '';
UPDATE green_card_tracking SET i485_status = 'Not Filed' WHERE i485_status IS NULL OR i485_status = '';
UPDATE h1b_tracking SET case_status = 'Not Filed' WHERE case_status IS NULL OR case_status = '';

-- Make status fields NOT NULL with default values
ALTER TABLE green_card_tracking 
ALTER COLUMN i140_status SET NOT NULL,
ALTER COLUMN i140_status SET DEFAULT 'Not Filed';

ALTER TABLE green_card_tracking 
ALTER COLUMN i485_status SET NOT NULL,
ALTER COLUMN i485_status SET DEFAULT 'Not Filed';

ALTER TABLE h1b_tracking 
ALTER COLUMN case_status SET NOT NULL,
ALTER COLUMN case_status SET DEFAULT 'Not Filed';
