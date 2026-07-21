-- =====================================================
-- SUBSCRIPTION INVOICE NUMBER - PAYPILOT FORMAT
-- =====================================================
-- This migration creates functions to generate subscription
-- invoice numbers in the format: PAYPILOT-INV-YYYYMM-0001
-- =====================================================

-- Step 1: Create counter table for subscription invoice numbers (if not exists)
CREATE TABLE IF NOT EXISTS subscription_invoice_counters (
  year INTEGER NOT NULL,
  month INTEGER NOT NULL,
  counter INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  PRIMARY KEY (year, month)
);

-- Step 2: Create function to generate subscription invoice number
-- Format: PAYPILOT-INV-YYYYMM-0001
CREATE OR REPLACE FUNCTION generate_subscription_invoice_number(invoice_date DATE DEFAULT CURRENT_DATE)
RETURNS TEXT AS $$
DECLARE
  invoice_year INTEGER;
  invoice_month INTEGER;
  next_counter INTEGER;
  formatted_counter TEXT;
BEGIN
  -- Extract year and month from the invoice date
  invoice_year := EXTRACT(YEAR FROM invoice_date);
  invoice_month := EXTRACT(MONTH FROM invoice_date);

  -- Insert or update the counter for the given year/month
  INSERT INTO subscription_invoice_counters (year, month, counter)
  VALUES (invoice_year, invoice_month, 1)
  ON CONFLICT (year, month)
  DO UPDATE SET 
    counter = subscription_invoice_counters.counter + 1,
    updated_at = NOW()
  RETURNING counter INTO next_counter;

  -- Format the counter as 4-digit string with leading zeros
  formatted_counter := LPAD(next_counter::TEXT, 4, '0');

  -- Return the formatted invoice number
  RETURN 'PAYPILOT-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-' || formatted_counter;
END;
$$ LANGUAGE plpgsql;

-- Step 3: Create function to preview subscription invoice number (without incrementing)
CREATE OR REPLACE FUNCTION preview_subscription_invoice_number(invoice_date DATE DEFAULT CURRENT_DATE)
RETURNS TEXT AS $$
DECLARE
  invoice_year INTEGER;
  invoice_month INTEGER;
  next_counter INTEGER;
  formatted_counter TEXT;
BEGIN
  -- Extract year and month from the invoice date
  invoice_year := EXTRACT(YEAR FROM invoice_date);
  invoice_month := EXTRACT(MONTH FROM invoice_date);

  -- Get the current counter for the given year/month (without incrementing)
  SELECT COALESCE(counter, 0) + 1 INTO next_counter
  FROM subscription_invoice_counters
  WHERE year = invoice_year AND month = invoice_month;

  -- If no record exists, the next counter would be 1
  IF next_counter IS NULL THEN
    next_counter := 1;
  END IF;

  -- Format the counter as 4-digit string with leading zeros
  formatted_counter := LPAD(next_counter::TEXT, 4, '0');

  -- Return the formatted invoice number
  RETURN 'PAYPILOT-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-' || formatted_counter;
END;
$$ LANGUAGE plpgsql;

-- Step 4: Create trigger to update updated_at timestamp on counters
CREATE OR REPLACE FUNCTION update_subscription_invoice_counter_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_subscription_invoice_counter_updated_at ON subscription_invoice_counters;

CREATE TRIGGER trigger_update_subscription_invoice_counter_updated_at
  BEFORE UPDATE ON subscription_invoice_counters
  FOR EACH ROW
  EXECUTE FUNCTION update_subscription_invoice_counter_updated_at();

-- Step 5: Add comments for documentation
COMMENT ON TABLE subscription_invoice_counters IS 'Counter table for subscription invoice number generation (PAYPILOT-INV-YYYYMM-0001 format)';
COMMENT ON FUNCTION generate_subscription_invoice_number(DATE) IS 'Generates the next sequential subscription invoice number in format PAYPILOT-INV-YYYYMM-0001 (increments counter)';
COMMENT ON FUNCTION preview_subscription_invoice_number(DATE) IS 'Previews the next sequential subscription invoice number in format PAYPILOT-INV-YYYYMM-0001 (does not increment counter)';

-- Step 6: Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_subscription_invoice_counters_year_month ON subscription_invoice_counters(year, month);

-- Step 7: Test the function (optional - comment out in production)
-- SELECT preview_subscription_invoice_number(CURRENT_DATE);
-- Expected output: PAYPILOT-INV-202501-0001 (for January 2025)

