-- Enhance Green Card Tracking table for USCIS API integration
-- Migration: Add separate I-140 and I-485 case number fields with USCIS API data

-- Add new fields for I-140 case tracking
ALTER TABLE green_card_tracking 
ADD COLUMN IF NOT EXISTS i140_case_number VARCHAR(50),
ADD COLUMN IF NOT EXISTS i140_case_status VARCHAR(255),
ADD COLUMN IF NOT EXISTS i140_date_of_filing DATE,
ADD COLUMN IF NOT EXISTS i140_last_modified_date DATE;

-- Add new fields for I-485 case tracking  
ALTER TABLE green_card_tracking 
ADD COLUMN IF NOT EXISTS i485_case_number VARCHAR(50),
ADD COLUMN IF NOT EXISTS i485_case_status VARCHAR(255),
ADD COLUMN IF NOT EXISTS i485_date_of_filing DATE,
ADD COLUMN IF NOT EXISTS i485_last_modified_date DATE;

-- Migrate existing case_number data to i140_case_number if it exists
-- This assumes existing case numbers are I-140 related
UPDATE green_card_tracking 
SET i140_case_number = case_number
WHERE case_number IS NOT NULL AND case_number != '';

-- Add indexes for better performance on case number lookups
CREATE INDEX IF NOT EXISTS idx_green_card_i140_case_number ON green_card_tracking(i140_case_number);
CREATE INDEX IF NOT EXISTS idx_green_card_i485_case_number ON green_card_tracking(i485_case_number);

-- Add comments to document the new columns
COMMENT ON COLUMN green_card_tracking.i140_case_number IS 'I-140 case receipt number (format: IOE0923724266)';
COMMENT ON COLUMN green_card_tracking.i140_case_status IS 'I-140 case status from USCIS API';
COMMENT ON COLUMN green_card_tracking.i140_date_of_filing IS 'I-140 date of filing from USCIS API (dateOfReceipt)';
COMMENT ON COLUMN green_card_tracking.i140_last_modified_date IS 'I-140 last modified date from USCIS API (lastUpdatedDate)';

COMMENT ON COLUMN green_card_tracking.i485_case_number IS 'I-485 case receipt number (format: IOE0923724266)';
COMMENT ON COLUMN green_card_tracking.i485_case_status IS 'I-485 case status from USCIS API';
COMMENT ON COLUMN green_card_tracking.i485_date_of_filing IS 'I-485 date of filing from USCIS API (dateOfReceipt)';
COMMENT ON COLUMN green_card_tracking.i485_last_modified_date IS 'I-485 last modified date from USCIS API (lastUpdatedDate)';

-- Update the table comment
COMMENT ON TABLE green_card_tracking IS 'Tracks green card application process for consultants with enhanced USCIS API integration for I-140 and I-485 cases';
