-- Migration: Add case_status field to h1b_tracking table
-- Date: 2025-07-11
-- Description: Add case_status field to store USCIS case status information

-- Add case_status column to h1b_tracking table
ALTER TABLE h1b_tracking 
ADD COLUMN case_status TEXT;

-- Add comment to document the field
COMMENT ON COLUMN h1b_tracking.case_status IS 'USCIS case status fetched from API (e.g., "Case Was Approved", "Case Was Received")';

-- Create index for case_status for better query performance
CREATE INDEX IF NOT EXISTS idx_h1b_case_status ON h1b_tracking(case_status);

-- Update the updated_at trigger to include the new column
-- (This ensures the updated_at timestamp is updated when case_status changes)
