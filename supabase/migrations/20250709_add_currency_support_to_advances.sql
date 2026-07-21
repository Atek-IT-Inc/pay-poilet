-- Add currency support to advances table
-- Migration: Add currency type and separate amount fields for USD and INR

-- Add currency_type column to advances table
ALTER TABLE advances 
ADD COLUMN IF NOT EXISTS currency_type VARCHAR(3) NOT NULL DEFAULT 'USD' 
CHECK (currency_type IN ('USD', 'INR'));

-- Add separate amount fields for USD and INR
ALTER TABLE advances 
ADD COLUMN IF NOT EXISTS amount_usd DECIMAL(10,2),
ADD COLUMN IF NOT EXISTS amount_inr DECIMAL(12,2);

-- Update existing records to use USD currency and move amount to amount_usd
UPDATE advances 
SET currency_type = 'USD', 
    amount_usd = amount 
WHERE currency_type = 'USD' AND amount_usd IS NULL;

-- Add constraint to ensure only one currency amount is set
ALTER TABLE advances 
ADD CONSTRAINT check_single_currency_amount 
CHECK (
  (currency_type = 'USD' AND amount_usd IS NOT NULL AND amount_inr IS NULL) OR
  (currency_type = 'INR' AND amount_inr IS NOT NULL AND amount_usd IS NULL)
);

-- Add comments to document the new columns
COMMENT ON COLUMN advances.currency_type IS 'Currency type for the advance amount (USD or INR)';
COMMENT ON COLUMN advances.amount_usd IS 'Advance amount in US Dollars (only set when currency_type is USD)';
COMMENT ON COLUMN advances.amount_inr IS 'Advance amount in Indian Rupees (only set when currency_type is INR)';

-- Create indexes for currency filtering
CREATE INDEX IF NOT EXISTS idx_advances_currency_type ON advances(currency_type);

-- Create a view for easier querying that includes a computed amount field
CREATE OR REPLACE VIEW advances_with_computed_amount AS
SELECT 
  *,
  CASE 
    WHEN currency_type = 'USD' THEN amount_usd
    WHEN currency_type = 'INR' THEN amount_inr
    ELSE amount -- fallback to original amount column for backward compatibility
  END as computed_amount
FROM advances;

-- Add comment to document the view
COMMENT ON VIEW advances_with_computed_amount IS 'View that includes a computed amount field based on currency type for easier querying';
