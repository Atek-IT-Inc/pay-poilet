-- Add accountant_status column to invoices table
-- Migration: Add accountant status tracking for invoices

-- Drop existing constraint if it exists
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_accountant_status_check;

-- Add the accountant_status column to the invoices table with updated options
ALTER TABLE invoices
ADD COLUMN IF NOT EXISTS accountant_status VARCHAR(20) NOT NULL DEFAULT 'Active'
CHECK (accountant_status IN ('Received', 'Active', 'Not Settled'));

-- Add a comment to document the column
COMMENT ON COLUMN invoices.accountant_status IS 'Accountant status for invoice processing and tracking - Received, Active, or Not Settled';

-- Create an index for accountant_status for better query performance
CREATE INDEX IF NOT EXISTS idx_invoices_accountant_status ON invoices(accountant_status);

-- Update any existing invoices to have a default accountant_status
UPDATE invoices 
SET accountant_status = 'Active' 
WHERE accountant_status IS NULL;
