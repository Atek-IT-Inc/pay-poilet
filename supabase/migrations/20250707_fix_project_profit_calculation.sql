-- Fix project profit calculation in timesheets table
-- Migration: Correct project profit formula

-- Drop the existing generated column
ALTER TABLE timesheets 
DROP COLUMN IF EXISTS project_profit;

-- Add the corrected project profit calculation
-- Formula: (hours_worked * pay_rate_snapshot) - (hours_worked * consultant_rate_snapshot) - adp_charges_snapshot
ALTER TABLE timesheets 
ADD COLUMN project_profit NUMERIC GENERATED ALWAYS AS (
  (hours_worked * pay_rate_snapshot) - (hours_worked * consultant_rate_snapshot) - adp_charges_snapshot
) STORED;

-- Add a comment to document the correct calculation
COMMENT ON COLUMN timesheets.project_profit IS 'Calculated as: Total Billed (hours × pay rate) - Consultant Cost (hours × consultant rate) - ADP Charges';
