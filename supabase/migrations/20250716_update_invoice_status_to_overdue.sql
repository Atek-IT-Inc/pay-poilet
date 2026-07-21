-- Update invoice status options from 'Not Settled' to 'Overdue'
-- Migration: Change 'Not Settled' to 'Overdue' for both payment_status and accountant_status

-- First, update existing records that have 'Not Settled' status to 'Overdue'
UPDATE invoices 
SET payment_status = 'Overdue' 
WHERE payment_status = 'Not Settled';

UPDATE invoices 
SET accountant_status = 'Overdue' 
WHERE accountant_status = 'Not Settled';

-- Drop existing constraints
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_payment_status_check;
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_accountant_status_check;

-- Add updated constraints with 'Overdue' instead of 'Not Settled'
ALTER TABLE invoices 
ADD CONSTRAINT invoices_payment_status_check 
CHECK (payment_status IN ('Pending', 'Received', 'Overdue'));

ALTER TABLE invoices 
ADD CONSTRAINT invoices_accountant_status_check 
CHECK (accountant_status IN ('Received', 'Active', 'Overdue'));

-- Add comments to document the changes
COMMENT ON CONSTRAINT invoices_payment_status_check ON invoices IS 'Ensures payment status is one of: Pending, Received, Overdue (updated from Not Settled)';
COMMENT ON CONSTRAINT invoices_accountant_status_check ON invoices IS 'Ensures accountant status is one of: Received, Active, Overdue (updated from Not Settled)';

-- Create indexes for the new status values if they don't exist
CREATE INDEX IF NOT EXISTS idx_invoices_payment_status_overdue ON invoices(payment_status) WHERE payment_status = 'Overdue';
CREATE INDEX IF NOT EXISTS idx_invoices_accountant_status_overdue ON invoices(accountant_status) WHERE accountant_status = 'Overdue';
