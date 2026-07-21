-- Fix Invoice Number Generation Logic
-- This script fixes the issue where invoice number preview starts with 000002 instead of 000001
-- when no invoices exist for a month.

-- Create corrected preview function that doesn't increment counter
CREATE OR REPLACE FUNCTION get_next_invoice_number_preview_for_project_date(
  project_uuid UUID,
  invoice_date DATE
) RETURNS TEXT AS $$
DECLARE
  invoice_year INTEGER;
  invoice_month INTEGER;
  next_counter INTEGER;
  formatted_counter TEXT;
  project_prefix TEXT;
BEGIN
  -- Extract year and month from the invoice date
  invoice_year := EXTRACT(YEAR FROM invoice_date);
  invoice_month := EXTRACT(MONTH FROM invoice_date);

  -- Get project invoice prefix
  SELECT invoice_prefix INTO project_prefix
  FROM projects
  WHERE id = project_uuid AND is_active = true;

  -- If project not found or inactive, use default
  IF project_prefix IS NULL THEN
    project_prefix := 'ATEK';
  END IF;

  -- Get the current counter for this project, year, and month
  SELECT counter INTO next_counter
  FROM invoice_counters
  WHERE project_id = project_uuid AND year = invoice_year AND month = invoice_month;

  -- If no record exists, the next counter would be 1
  -- If record exists, the next counter would be current + 1
  IF next_counter IS NULL THEN
    next_counter := 1;
  ELSE
    next_counter := next_counter + 1;
  END IF;

  -- Format the counter as 6-digit string with leading zeros
  formatted_counter := LPAD(next_counter::TEXT, 6, '0');

  -- Return the formatted invoice number
  RETURN project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-' || formatted_counter;
END;
$$ LANGUAGE plpgsql;

-- Add comment to document the fix
COMMENT ON FUNCTION get_next_invoice_number_preview_for_project_date(UUID, DATE) IS 'Previews the next sequential invoice number for a specific project and date (does not increment counter) - FIXED to start with 000001 for new months';

-- Test the fix with a sample project (replace with actual project UUID)
-- SELECT get_next_invoice_number_preview_for_project_date('your-project-uuid-here', CURRENT_DATE);
