-- Migration: Remove CHECK constraints from Green Card tracking status fields for USCIS API integration
-- Date: 2025-07-17
-- Description: Remove enum constraints from i140_status and i485_status fields to allow storing actual USCIS API response text

-- Drop existing CHECK constraints on status fields
ALTER TABLE green_card_tracking 
DROP CONSTRAINT IF EXISTS green_card_tracking_i140_status_check;

ALTER TABLE green_card_tracking 
DROP CONSTRAINT IF EXISTS green_card_tracking_i485_status_check;

-- Increase field length to accommodate longer API response text
ALTER TABLE green_card_tracking 
ALTER COLUMN i140_status TYPE VARCHAR(255);

ALTER TABLE green_card_tracking 
ALTER COLUMN i485_status TYPE VARCHAR(255);

-- Update comments to reflect the new purpose of these fields
COMMENT ON COLUMN green_card_tracking.i140_status IS 'I-140 status text from USCIS API or manual entry (e.g., "Case Was Approved", "Case Was Received")';
COMMENT ON COLUMN green_card_tracking.i485_status IS 'I-485 status text from USCIS API or manual entry (e.g., "Case Was Approved", "Case Was Received")';

-- Update the table comment
COMMENT ON TABLE green_card_tracking IS 'Tracks green card application process for consultants with USCIS API integration for real-time status updates';
