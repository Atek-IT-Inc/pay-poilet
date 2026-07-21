-- Fix Invoice Counters Script
-- This script resets all invoice counters to match the actual number of invoices
-- Fixes the issue where counters are higher than actual invoice count

-- Function to reset all invoice counters to match actual invoice counts
CREATE OR REPLACE FUNCTION reset_invoice_counters_to_actual()
RETURNS TEXT AS $$
DECLARE
  project_record RECORD;
  counter_record RECORD;
  actual_count INTEGER;
  result_text TEXT := '';
BEGIN
  result_text := 'Invoice Counter Reset Results:' || E'\n';
  result_text := result_text || '================================' || E'\n';
  
  -- Loop through all projects
  FOR project_record IN 
    SELECT id, name, invoice_prefix FROM projects WHERE is_active = true
  LOOP
    result_text := result_text || E'\nProject: ' || project_record.name || ' (' || project_record.invoice_prefix || ')' || E'\n';
    
    -- Loop through all existing counters for this project
    FOR counter_record IN
      SELECT year, month, counter 
      FROM invoice_counters 
      WHERE project_id = project_record.id
      ORDER BY year, month
    LOOP
      -- Count actual invoices for this project, year, month
      SELECT COUNT(*) INTO actual_count
      FROM invoices 
      WHERE project_id = project_record.id
        AND EXTRACT(YEAR FROM invoice_date) = counter_record.year
        AND EXTRACT(MONTH FROM invoice_date) = counter_record.month;
      
      -- Update counter to match actual count
      UPDATE invoice_counters 
      SET counter = actual_count, updated_at = NOW()
      WHERE project_id = project_record.id 
        AND year = counter_record.year 
        AND month = counter_record.month;
      
      result_text := result_text || '  ' || counter_record.year || '-' || 
                    LPAD(counter_record.month::TEXT, 2, '0') || ': ' ||
                    counter_record.counter || ' → ' || actual_count || 
                    ' (actual invoices: ' || actual_count || ')' || E'\n';
    END LOOP;
  END LOOP;
  
  result_text := result_text || E'\n✅ All invoice counters have been reset to match actual invoice counts.';
  
  RETURN result_text;
END;
$$ LANGUAGE plpgsql;

-- Execute the counter reset function
SELECT reset_invoice_counters_to_actual();

-- Verify the results by showing current state
SELECT 
  p.name as project_name,
  p.invoice_prefix,
  ic.year,
  ic.month,
  ic.counter as counter_value,
  (
    SELECT COUNT(*) 
    FROM invoices i 
    WHERE i.project_id = p.id 
      AND EXTRACT(YEAR FROM i.invoice_date) = ic.year 
      AND EXTRACT(MONTH FROM i.invoice_date) = ic.month
  ) as actual_invoices,
  ic.updated_at
FROM projects p
JOIN invoice_counters ic ON p.id = ic.project_id
WHERE p.is_active = true
ORDER BY p.name, ic.year DESC, ic.month DESC;

-- Test preview functions for current month
SELECT 
  p.name as project_name,
  p.invoice_prefix,
  get_next_invoice_number_preview_for_project_date(p.id, CURRENT_DATE) as next_preview_number
FROM projects p 
WHERE p.is_active = true
ORDER BY p.name;
