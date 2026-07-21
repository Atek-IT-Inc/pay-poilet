-- Update consultant status constraint to change 'Hold' to 'On Hold'
-- Migration: Update consultant status values

-- First, update any existing records with 'Hold' status to 'On Hold'
UPDATE consultants 
SET status = 'On Hold' 
WHERE status = 'Hold';

-- Drop the existing status check constraint
ALTER TABLE consultants 
DROP CONSTRAINT IF EXISTS consultants_status_check;

-- Add the new status check constraint with 'On Hold' instead of 'Hold'
ALTER TABLE consultants 
ADD CONSTRAINT consultants_status_check 
CHECK (status::text = ANY (ARRAY[
  'Active'::character varying::text, 
  'Inactive'::character varying::text, 
  'Not Started'::character varying::text, 
  'Waiting for Payment'::character varying::text, 
  'Contract End'::character varying::text, 
  'On Hold'::character varying::text
]));

-- Add a comment to document the change
COMMENT ON CONSTRAINT consultants_status_check ON consultants IS 'Ensures consultant status is one of the valid values including On Hold (updated from Hold)';
