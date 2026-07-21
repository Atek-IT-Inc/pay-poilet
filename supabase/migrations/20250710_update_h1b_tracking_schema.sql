-- Migration to update H1B tracking table schema
-- Date: 2025-07-10

-- First, drop existing constraints
ALTER TABLE h1b_tracking DROP CONSTRAINT IF EXISTS h1b_tracking_petition_type_check;
ALTER TABLE h1b_tracking DROP CONSTRAINT IF EXISTS h1b_tracking_status_check;

-- Add new columns
ALTER TABLE h1b_tracking ADD COLUMN IF NOT EXISTS consultant_email VARCHAR(255);
ALTER TABLE h1b_tracking ADD COLUMN IF NOT EXISTS designation_of_applicant VARCHAR(255);
ALTER TABLE h1b_tracking ADD COLUMN IF NOT EXISTS client_address TEXT;
ALTER TABLE h1b_tracking ADD COLUMN IF NOT EXISTS home_address TEXT;
ALTER TABLE h1b_tracking ADD COLUMN IF NOT EXISTS wages DECIMAL(12,2);
ALTER TABLE h1b_tracking ADD COLUMN IF NOT EXISTS consultant_status VARCHAR(20) DEFAULT 'Active';
ALTER TABLE h1b_tracking ADD COLUMN IF NOT EXISTS location VARCHAR(10);
ALTER TABLE h1b_tracking ADD COLUMN IF NOT EXISTS withdrawal_status VARCHAR(20) DEFAULT 'Pending';

-- Rename existing columns
ALTER TABLE h1b_tracking RENAME COLUMN date_of_application TO date_of_filing;

-- Drop the employer column (if it exists)
ALTER TABLE h1b_tracking DROP COLUMN IF EXISTS employer;

-- Make designation_of_applicant required for new records
ALTER TABLE h1b_tracking ALTER COLUMN designation_of_applicant SET NOT NULL;

-- Add new constraints
ALTER TABLE h1b_tracking ADD CONSTRAINT h1b_tracking_petition_type_check 
  CHECK (petition_type IN ('New', 'Amendment/Extension', 'Transfer'));

ALTER TABLE h1b_tracking ADD CONSTRAINT h1b_tracking_consultant_status_check 
  CHECK (consultant_status IN ('Active', 'Inactive'));

ALTER TABLE h1b_tracking ADD CONSTRAINT h1b_tracking_location_check 
  CHECK (location IN ('India', 'USA'));

ALTER TABLE h1b_tracking ADD CONSTRAINT h1b_tracking_withdrawal_status_check 
  CHECK (withdrawal_status IN ('Done', 'Pending'));

-- Keep the existing status constraint
ALTER TABLE h1b_tracking ADD CONSTRAINT h1b_tracking_status_check 
  CHECK (status IN ('Filed', 'Approved', 'RFE', 'Denied', 'Withdrawn'));

-- Update comments
COMMENT ON COLUMN h1b_tracking.consultant_email IS 'Email address of the consultant';
COMMENT ON COLUMN h1b_tracking.date_of_filing IS 'Date when the H1B application was filed';
COMMENT ON COLUMN h1b_tracking.petition_type IS 'Type of H1B petition (New, Amendment/Extension, Transfer)';
COMMENT ON COLUMN h1b_tracking.designation_of_applicant IS 'Job designation/title of the applicant';
COMMENT ON COLUMN h1b_tracking.client_address IS 'Address of the client/worksite';
COMMENT ON COLUMN h1b_tracking.home_address IS 'Home address of the consultant';
COMMENT ON COLUMN h1b_tracking.wages IS 'Wage amount for the position';
COMMENT ON COLUMN h1b_tracking.consultant_status IS 'Current status of the consultant (Active/Inactive)';
COMMENT ON COLUMN h1b_tracking.location IS 'Location of the consultant (India/USA)';
COMMENT ON COLUMN h1b_tracking.withdrawal_status IS 'Status of withdrawal process (Done/Pending)';
