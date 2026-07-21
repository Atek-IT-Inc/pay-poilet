-- Fix Missing Invoice Number Functions
-- This script creates the missing database functions for invoice number generation
-- Copy and paste this into Supabase SQL Editor to fix the 404 errors

-- Create a function to get the next invoice number for a specific date
CREATE OR REPLACE FUNCTION get_next_invoice_number_for_date(invoice_date DATE)
RETURNS TEXT AS $$
DECLARE
  invoice_year INTEGER;
  invoice_month INTEGER;
  next_counter INTEGER;
  formatted_counter TEXT;
BEGIN
  -- Extract year and month from the provided date
  invoice_year := EXTRACT(YEAR FROM invoice_date);
  invoice_month := EXTRACT(MONTH FROM invoice_date);
  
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

-- Create a function to preview the next invoice number for a specific date without incrementing
CREATE OR REPLACE FUNCTION get_next_invoice_number_preview_for_date(invoice_date DATE)
RETURNS TEXT AS $$
DECLARE
  invoice_year INTEGER;
  invoice_month INTEGER;
  next_counter INTEGER;
  formatted_counter TEXT;
BEGIN
  -- Extract year and month from the provided date
  invoice_year := EXTRACT(YEAR FROM invoice_date);
  invoice_month := EXTRACT(MONTH FROM invoice_date);
  
  -- Get the current counter for the given year/month (without incrementing)
  SELECT COALESCE(counter, 0) + 1 INTO next_counter
  FROM invoice_counters 
  WHERE year = invoice_year AND month = invoice_month;
  
  -- If no record exists, start with 1
  IF next_counter IS NULL THEN
    next_counter := 1;
  END IF;
  
  -- Format the counter as 6-digit string with leading zeros
  formatted_counter := LPAD(next_counter::TEXT, 6, '0');
  
  -- Return the formatted invoice number
  RETURN 'ATEK-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-' || formatted_counter;
END;
$$ LANGUAGE plpgsql;

-- Add comments to document the functions
COMMENT ON FUNCTION get_next_invoice_number_for_date(DATE) IS 'Generates the next sequential invoice number for a specific date (increments counter)';
COMMENT ON FUNCTION get_next_invoice_number_preview_for_date(DATE) IS 'Previews the next sequential invoice number for a specific date (does not increment counter)';

-- Test the functions
SELECT 'Testing invoice number functions:' as test_status;
SELECT get_next_invoice_number_preview_for_date(CURRENT_DATE) as preview_number;

-- Verify functions exist
SELECT 'Functions created successfully!' as result;
