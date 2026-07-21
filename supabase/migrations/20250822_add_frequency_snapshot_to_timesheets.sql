-- Add frequency snapshot to timesheets table
-- Migration: Add frequency_snapshot column to preserve consultant frequency at timesheet creation time
-- Date: 2025-08-22
-- Description: This prevents retroactive changes when consultant frequency is updated

-- Add frequency_snapshot column to timesheets table
ALTER TABLE timesheets 
ADD COLUMN IF NOT EXISTS frequency_snapshot VARCHAR(20) CHECK (frequency_snapshot IN ('Weekly', 'Bi-weekly', 'Monthly'));

-- Add comment to document the new column
COMMENT ON COLUMN timesheets.frequency_snapshot IS 'Snapshot of consultant frequency at the time of timesheet creation - prevents retroactive changes when consultant frequency is updated';

-- Update existing timesheets to populate frequency_snapshot from current consultant frequency
UPDATE timesheets 
SET frequency_snapshot = consultants.frequency
FROM consultants 
WHERE timesheets.consultant_id = consultants.id 
AND timesheets.frequency_snapshot IS NULL;

-- Make the column NOT NULL after populating existing data
ALTER TABLE timesheets 
ALTER COLUMN frequency_snapshot SET NOT NULL;
