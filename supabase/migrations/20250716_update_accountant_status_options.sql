-- Update accountant status options from 'Active' to 'Pending'
-- Migration: Change accountant_status options to 'Pending', 'Received', 'Overdue'

-- First, update existing records that have 'Active' status to 'Pending'
UPDATE invoices 
SET accountant_status = 'Pending' 
WHERE accountant_status = 'Active';

-- Drop existing constraint
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_accountant_status_check;

-- Add updated constraint with 'Pending' instead of 'Active'
ALTER TABLE invoices 
ADD CONSTRAINT invoices_accountant_status_check 
CHECK (accountant_status IN ('Pending', 'Received', 'Overdue'));

-- Add comment to document the changes
COMMENT ON CONSTRAINT invoices_accountant_status_check ON invoices IS 'Ensures accountant status is one of: Pending, Received, Overdue (updated from Active to Pending)';

-- Update the default value for new records
ALTER TABLE invoices 
ALTER COLUMN accountant_status SET DEFAULT 'Pending';

-- Add comment to document the column update
COMMENT ON COLUMN invoices.accountant_status IS 'Accountant status for invoice processing and tracking - Pending (default), Received, or Overdue';
