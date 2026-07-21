-- Create H1B Tracking table
-- Migration: Add H1B visa tracking functionality

-- Create h1b_tracking table
CREATE TABLE IF NOT EXISTS h1b_tracking (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  consultant_id UUID NOT NULL,
  consultant_email VARCHAR(255),
  date_of_filing DATE NOT NULL,
  petition_type VARCHAR(30) NOT NULL CHECK (petition_type IN ('New', 'Amendment/Extension', 'Transfer')),
  designation_of_applicant VARCHAR(255) NOT NULL,
  client_address TEXT,
  home_address TEXT,
  wages DECIMAL(12,2),
  consultant_status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (consultant_status IN ('Active', 'Inactive')),
  location VARCHAR(10) NOT NULL CHECK (location IN ('India', 'USA')),
  withdrawal_status VARCHAR(20) DEFAULT 'Pending' CHECK (withdrawal_status IN ('Done', 'Pending')),
  receipt_number VARCHAR(50),
  status VARCHAR(20) NOT NULL DEFAULT 'Filed' CHECK (status IN ('Filed', 'Approved', 'RFE', 'Denied', 'Withdrawn')),
  status_last_updated DATE,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Foreign key constraint to consultants table
  CONSTRAINT fk_h1b_consultant
    FOREIGN KEY (consultant_id)
    REFERENCES consultants(id)
    ON DELETE CASCADE
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_h1b_consultant_id ON h1b_tracking(consultant_id);
CREATE INDEX IF NOT EXISTS idx_h1b_status ON h1b_tracking(status);
CREATE INDEX IF NOT EXISTS idx_h1b_petition_type ON h1b_tracking(petition_type);
CREATE INDEX IF NOT EXISTS idx_h1b_receipt_number ON h1b_tracking(receipt_number);

-- Add comments to document the table and columns
COMMENT ON TABLE h1b_tracking IS 'Tracks H1B visa applications for consultants';
COMMENT ON COLUMN h1b_tracking.consultant_id IS 'Reference to consultant in consultants table';
COMMENT ON COLUMN h1b_tracking.consultant_email IS 'Email address of the consultant';
COMMENT ON COLUMN h1b_tracking.date_of_filing IS 'Date when the H1B application was filed';
COMMENT ON COLUMN h1b_tracking.petition_type IS 'Type of H1B petition (New, Amendment/Extension, Transfer)';
COMMENT ON COLUMN h1b_tracking.designation_of_applicant IS 'Job designation/title of the applicant';
COMMENT ON COLUMN h1b_tracking.client_address IS 'Address of the client/worksite';
COMMENT ON COLUMN h1b_tracking.home_address IS 'Home address of the consultant';
COMMENT ON COLUMN h1b_tracking.wages IS 'Wage amount for the position';
COMMENT ON COLUMN h1b_tracking.consultant_status IS 'Current status of the consultant (Active/Inactive)';
COMMENT ON COLUMN h1b_tracking.location IS 'Location of the consultant (India/USA)';
COMMENT ON COLUMN h1b_tracking.withdrawal_status IS 'Status of withdrawal process (Done/Pending)';
COMMENT ON COLUMN h1b_tracking.receipt_number IS 'USCIS receipt number for the petition';
COMMENT ON COLUMN h1b_tracking.status IS 'Current status of the H1B petition';
COMMENT ON COLUMN h1b_tracking.status_last_updated IS 'Date when the status was last updated';
COMMENT ON COLUMN h1b_tracking.notes IS 'Additional notes and comments about the application';

-- Create trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_h1b_tracking_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_h1b_tracking_updated_at
  BEFORE UPDATE ON h1b_tracking
  FOR EACH ROW
  EXECUTE FUNCTION update_h1b_tracking_updated_at();
