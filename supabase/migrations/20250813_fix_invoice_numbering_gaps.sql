-- Fix Invoice Number Generation to Eliminate Gaps
-- This migration replaces the counter-based system with a database query approach
-- to ensure no gaps in invoice numbering sequence

-- Create new project-aware invoice number generation function (database query approach)
CREATE OR REPLACE FUNCTION get_next_invoice_number_for_project_date(
  project_uuid UUID,
  invoice_date DATE
) RETURNS TEXT AS $$
DECLARE
  invoice_year INTEGER;
  invoice_month INTEGER;
  next_counter INTEGER;
  formatted_counter TEXT;
  project_prefix TEXT;
  max_existing_number INTEGER;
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

  -- Query the actual invoice records to find the highest existing number for this month
  -- Extract the numeric part from invoice numbers like 'ATEK-INV-202501-000123'
  SELECT COALESCE(MAX(
    CAST(
      SUBSTRING(
        invoice_number FROM 
        LENGTH(project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-') + 1
      ) AS INTEGER
    )
  ), 0) INTO max_existing_number
  FROM invoices
  WHERE project_id = project_uuid
    AND invoice_number LIKE project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-%'
    AND LENGTH(invoice_number) = LENGTH(project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-000000');

  -- Next counter is the max existing number + 1
  next_counter := max_existing_number + 1;

  -- Format the counter as 6-digit string with leading zeros
  formatted_counter := LPAD(next_counter::TEXT, 6, '0');

  -- Return the formatted invoice number
  RETURN project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-' || formatted_counter;
END;
$$ LANGUAGE plpgsql;

-- Create preview function that doesn't increment counter (database query approach)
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
  max_existing_number INTEGER;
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

  -- Query the actual invoice records to find the highest existing number for this month
  -- Extract the numeric part from invoice numbers like 'ATEK-INV-202501-000123'
  SELECT COALESCE(MAX(
    CAST(
      SUBSTRING(
        invoice_number FROM 
        LENGTH(project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-') + 1
      ) AS INTEGER
    )
  ), 0) INTO max_existing_number
  FROM invoices
  WHERE project_id = project_uuid
    AND invoice_number LIKE project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-%'
    AND LENGTH(invoice_number) = LENGTH(project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-000000');

  -- Next counter is the max existing number + 1
  next_counter := max_existing_number + 1;

  -- Format the counter as 6-digit string with leading zeros
  formatted_counter := LPAD(next_counter::TEXT, 6, '0');

  -- Return the formatted invoice number
  RETURN project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-' || formatted_counter;
END;
$$ LANGUAGE plpgsql;

-- Update function comments
COMMENT ON FUNCTION get_next_invoice_number_for_project_date(UUID, DATE) IS 'Generates the next sequential invoice number for a specific project and date (queries actual invoice records)';
COMMENT ON FUNCTION get_next_invoice_number_preview_for_project_date(UUID, DATE) IS 'Previews the next sequential invoice number for a specific project and date (queries actual invoice records)';

-- Note: The invoice_counters table is kept for backward compatibility but is no longer used
-- The new functions query the actual invoice records to ensure no gaps in numbering
