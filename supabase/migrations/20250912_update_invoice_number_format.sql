-- Update invoice number format from 6-digit (000001) to 4-digit (1500) starting serial
-- Migration: Change invoice numbering to start from 1500 with 4-digit format

-- Update the preview function to use 4-digit format starting from 1500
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

  -- Find the highest existing invoice number for this project, year, and month
  -- Extract the numeric part from invoice numbers with the expected format
  SELECT COALESCE(MAX(
    CASE 
      WHEN invoice_number ~ ('^' || project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-[0-9]+$')
      THEN CAST(SUBSTRING(invoice_number FROM '[0-9]+$') AS INTEGER)
      ELSE NULL
    END
  ), 0) INTO max_existing_number
  FROM invoices
  WHERE project_id = project_uuid
    AND EXTRACT(YEAR FROM invoice_date) = invoice_year
    AND EXTRACT(MONTH FROM invoice_date) = invoice_month;

  -- If no existing invoices, start from 1500, otherwise increment
  IF max_existing_number = 0 THEN
    next_counter := 1500;
  ELSE
    next_counter := max_existing_number + 1;
  END IF;

  -- Format the counter as 4-digit string with leading zeros (minimum 1500)
  formatted_counter := LPAD(next_counter::TEXT, 4, '0');

  -- Return the formatted invoice number
  RETURN project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-' || formatted_counter;
END;
$$ LANGUAGE plpgsql;

-- Update the actual generation function to use 4-digit format starting from 1500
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

  -- Find the highest existing invoice number for this project, year, and month
  -- Extract the numeric part from invoice numbers with the expected format
  SELECT COALESCE(MAX(
    CASE 
      WHEN invoice_number ~ ('^' || project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-[0-9]+$')
      THEN CAST(SUBSTRING(invoice_number FROM '[0-9]+$') AS INTEGER)
      ELSE NULL
    END
  ), 0) INTO max_existing_number
  FROM invoices
  WHERE project_id = project_uuid
    AND EXTRACT(YEAR FROM invoice_date) = invoice_year
    AND EXTRACT(MONTH FROM invoice_date) = invoice_month;

  -- If no existing invoices, start from 1500, otherwise increment
  IF max_existing_number = 0 THEN
    next_counter := 1500;
  ELSE
    next_counter := max_existing_number + 1;
  END IF;

  -- Format the counter as 4-digit string with leading zeros (minimum 1500)
  formatted_counter := LPAD(next_counter::TEXT, 4, '0');

  -- Return the formatted invoice number
  RETURN project_prefix || '-INV-' || invoice_year || LPAD(invoice_month::TEXT, 2, '0') || '-' || formatted_counter;
END;
$$ LANGUAGE plpgsql;

-- Update function comments
COMMENT ON FUNCTION get_next_invoice_number_for_project_date(UUID, DATE) IS 'Generates the next sequential invoice number for a specific project and date (4-digit format starting from 1500)';
COMMENT ON FUNCTION get_next_invoice_number_preview_for_project_date(UUID, DATE) IS 'Previews the next sequential invoice number for a specific project and date (4-digit format starting from 1500)';
