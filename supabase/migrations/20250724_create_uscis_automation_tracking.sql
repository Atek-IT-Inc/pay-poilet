-- Migration: Create USCIS automation tracking table
-- Date: 2025-07-24
-- Description: Add table to track automated USCIS case status update runs and results

-- Create table to track automation runs
CREATE TABLE IF NOT EXISTS uscis_automation_runs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  run_date DATE NOT NULL DEFAULT CURRENT_DATE,
  start_time TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  end_time TIMESTAMP WITH TIME ZONE,
  status VARCHAR(20) NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed', 'partial')),
  total_cases_processed INTEGER DEFAULT 0,
  h1b_cases_processed INTEGER DEFAULT 0,
  green_card_cases_processed INTEGER DEFAULT 0,
  successful_updates INTEGER DEFAULT 0,
  failed_updates INTEGER DEFAULT 0,
  api_calls_made INTEGER DEFAULT 0,
  errors_encountered INTEGER DEFAULT 0,
  execution_duration_seconds INTEGER,
  summary_log TEXT,
  error_details JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create table to track individual case update results
CREATE TABLE IF NOT EXISTS uscis_case_update_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  automation_run_id UUID NOT NULL REFERENCES uscis_automation_runs(id) ON DELETE CASCADE,
  case_type VARCHAR(20) NOT NULL CHECK (case_type IN ('h1b', 'green_card_i140', 'green_card_i485')),
  case_id UUID NOT NULL, -- References h1b_tracking.id or green_card_tracking.id
  receipt_number VARCHAR(50) NOT NULL,
  previous_status VARCHAR(255),
  new_status VARCHAR(255),
  previous_last_updated DATE,
  new_last_updated DATE,
  update_result VARCHAR(20) NOT NULL CHECK (update_result IN ('updated', 'no_change', 'api_error', 'validation_error', 'not_found')),
  api_response_time_ms INTEGER,
  error_message TEXT,
  api_response_data JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_uscis_automation_runs_date ON uscis_automation_runs(run_date);
CREATE INDEX IF NOT EXISTS idx_uscis_automation_runs_status ON uscis_automation_runs(status);
CREATE INDEX IF NOT EXISTS idx_uscis_case_update_logs_run_id ON uscis_case_update_logs(automation_run_id);
CREATE INDEX IF NOT EXISTS idx_uscis_case_update_logs_case_type ON uscis_case_update_logs(case_type);
CREATE INDEX IF NOT EXISTS idx_uscis_case_update_logs_receipt_number ON uscis_case_update_logs(receipt_number);
CREATE INDEX IF NOT EXISTS idx_uscis_case_update_logs_result ON uscis_case_update_logs(update_result);

-- Create trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_uscis_automation_runs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_uscis_automation_runs_updated_at
  BEFORE UPDATE ON uscis_automation_runs
  FOR EACH ROW
  EXECUTE FUNCTION update_uscis_automation_runs_updated_at();

-- Add comments to document the tables and columns
COMMENT ON TABLE uscis_automation_runs IS 'Tracks automated USCIS case status update runs with summary statistics';
COMMENT ON COLUMN uscis_automation_runs.run_date IS 'Date when the automation run was executed';
COMMENT ON COLUMN uscis_automation_runs.start_time IS 'Timestamp when the automation run started';
COMMENT ON COLUMN uscis_automation_runs.end_time IS 'Timestamp when the automation run completed';
COMMENT ON COLUMN uscis_automation_runs.status IS 'Overall status of the automation run';
COMMENT ON COLUMN uscis_automation_runs.total_cases_processed IS 'Total number of cases processed in this run';
COMMENT ON COLUMN uscis_automation_runs.h1b_cases_processed IS 'Number of H1B cases processed';
COMMENT ON COLUMN uscis_automation_runs.green_card_cases_processed IS 'Number of Green Card cases processed';
COMMENT ON COLUMN uscis_automation_runs.successful_updates IS 'Number of cases successfully updated';
COMMENT ON COLUMN uscis_automation_runs.failed_updates IS 'Number of cases that failed to update';
COMMENT ON COLUMN uscis_automation_runs.api_calls_made IS 'Total number of USCIS API calls made';
COMMENT ON COLUMN uscis_automation_runs.errors_encountered IS 'Number of errors encountered during the run';
COMMENT ON COLUMN uscis_automation_runs.execution_duration_seconds IS 'Total execution time in seconds';
COMMENT ON COLUMN uscis_automation_runs.summary_log IS 'Human-readable summary of the automation run';
COMMENT ON COLUMN uscis_automation_runs.error_details IS 'JSON object containing detailed error information';

COMMENT ON TABLE uscis_case_update_logs IS 'Detailed logs of individual case status updates during automation runs';
COMMENT ON COLUMN uscis_case_update_logs.automation_run_id IS 'Reference to the automation run that processed this case';
COMMENT ON COLUMN uscis_case_update_logs.case_type IS 'Type of case (h1b, green_card_i140, green_card_i485)';
COMMENT ON COLUMN uscis_case_update_logs.case_id IS 'ID of the case record in the respective tracking table';
COMMENT ON COLUMN uscis_case_update_logs.receipt_number IS 'USCIS receipt number for the case';
COMMENT ON COLUMN uscis_case_update_logs.previous_status IS 'Case status before the update';
COMMENT ON COLUMN uscis_case_update_logs.new_status IS 'Case status after the update';
COMMENT ON COLUMN uscis_case_update_logs.previous_last_updated IS 'Last updated date before the update';
COMMENT ON COLUMN uscis_case_update_logs.new_last_updated IS 'Last updated date after the update';
COMMENT ON COLUMN uscis_case_update_logs.update_result IS 'Result of the update attempt';
COMMENT ON COLUMN uscis_case_update_logs.api_response_time_ms IS 'USCIS API response time in milliseconds';
COMMENT ON COLUMN uscis_case_update_logs.error_message IS 'Error message if the update failed';
COMMENT ON COLUMN uscis_case_update_logs.api_response_data IS 'Full API response data for debugging';
