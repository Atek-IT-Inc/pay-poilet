-- Create invoice_counters table for sequential invoice numbering
-- Migration: Add invoice counter tracking for sequential numbering

-- Create invoice_counters table
CREATE TABLE IF NOT EXISTS invoice_counters (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  year INTEGER NOT NULL,
  month INTEGER NOT NULL,
  counter INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Ensure unique constraint on year/month combination
  UNIQUE(year, month)
);

-- Function to renumber existing invoices sequentially
CREATE OR REPLACE FUNCTION renumber_existing_invoices()
RETURNS TEXT AS $$
DECLARE
  invoice_record RECORD;
  counter_val INTEGER;
  new_invoice_number TEXT;
  year_month TEXT;
  current_year INTEGER;
  current_month INTEGER;
BEGIN
  -- Initialize counters for each year-month combination
  FOR invoice_record IN
    SELECT DISTINCT
      EXTRACT(YEAR FROM invoice_date)::INTEGER as year,
      EXTRACT(MONTH FROM invoice_date)::INTEGER as month
    FROM invoices
    WHERE invoice_number LIKE 'ATEK-INV-%'
    ORDER BY year, month
  LOOP
    -- Reset counter for each year-month
    INSERT INTO invoice_counters (year, month, counter)
    VALUES (invoice_record.year, invoice_record.month, 0)
    ON CONFLICT (year, month) DO UPDATE SET counter = 0;
  END LOOP;

  -- Renumber all invoices sequentially by creation date within each month
  FOR invoice_record IN
    SELECT id, invoice_date, created_at,
           EXTRACT(YEAR FROM invoice_date)::INTEGER as year,
           EXTRACT(MONTH FROM invoice_date)::INTEGER as month
    FROM invoices
    WHERE invoice_number LIKE 'ATEK-INV-%'
    ORDER BY EXTRACT(YEAR FROM invoice_date), EXTRACT(MONTH FROM invoice_date), created_at
  LOOP
    -- Get and increment counter for this year-month
    UPDATE invoice_counters
    SET counter = counter + 1, updated_at = NOW()
    WHERE year = invoice_record.year AND month = invoice_record.month
    RETURNING counter INTO counter_val;

    -- Generate new sequential invoice number
    year_month := invoice_record.year || LPAD(invoice_record.month::TEXT, 2, '0');
    new_invoice_number := 'ATEK-INV-' || year_month || '-' || LPAD(counter_val::TEXT, 6, '0');

    -- Update the invoice with new sequential number
    UPDATE invoices
    SET invoice_number = new_invoice_number
    WHERE id = invoice_record.id;

    RAISE NOTICE 'Updated invoice % to %', invoice_record.id, new_invoice_number;
  END LOOP;

  RETURN 'Successfully renumbered all existing invoices sequentially';
END;
$$ LANGUAGE plpgsql;

-- Add a comment to document the table
COMMENT ON TABLE invoice_counters IS 'Tracks sequential invoice numbering by year and month';

-- Create an index for year/month lookups
CREATE INDEX IF NOT EXISTS idx_invoice_counters_year_month ON invoice_counters(year, month);

-- Create a function to get the next invoice number for a given year/month
CREATE OR REPLACE FUNCTION get_next_invoice_number(invoice_year INTEGER, invoice_month INTEGER)
RETURNS TEXT AS $$
DECLARE
  next_counter INTEGER;
  formatted_counter TEXT;
BEGIN
  -- Insert or update the counter for the given year/month
  INSERT INTO invoice_counters (year, month, counter)
  VALUES (invoice_year, invoice_month, 1)
  ON CONFLICT (year, month)
  DO UPDATE SET 
    counter = invoice_counters.counter + 1,
    updated_at = NOW()
  RETURNING counter INTO next_counter;
  
  -- Format the counter as 6-digit string with leading zeros
  formatted_counter := LPAD(next_counter::TEXT, 6, '0');
  
  -- Return the formatted invoice number
  RETURN 'ATEK-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-' || formatted_counter;
END;
$$ LANGUAGE plpgsql;

-- Add a comment to document the function
COMMENT ON FUNCTION get_next_invoice_number(INTEGER, INTEGER) IS 'Generates the next sequential invoice number for a given year and month';

-- Execute the renumbering function to fix existing invoices
SELECT renumber_existing_invoices();

-- Add comment to document the renumbering function
COMMENT ON FUNCTION renumber_existing_invoices() IS 'One-time function to renumber existing invoices sequentially by creation date within each month';
