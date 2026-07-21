-- Create Green Card Tracking table
-- Migration: Add green card tracking functionality

-- Create green_card_tracking table
CREATE TABLE IF NOT EXISTS green_card_tracking (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  consultant_id UUID NOT NULL,
  gc_category VARCHAR(20) NOT NULL CHECK (gc_category IN ('EB1', 'EB2', 'EB2-NIW', 'EB3')),
  priority_date DATE,
  perm_filed_date DATE,
  i140_status VARCHAR(20) NOT NULL DEFAULT 'Not Filed' CHECK (i140_status IN ('Not Filed', 'Filed', 'Pending', 'Approved', 'Denied')),
  i485_status VARCHAR(20) NOT NULL DEFAULT 'Not Filed' CHECK (i485_status IN ('Not Filed', 'Filed', 'Pending', 'Approved', 'Denied')),
  country_of_chargeability VARCHAR(50) NOT NULL DEFAULT 'India',
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Foreign key constraint to consultants table
  CONSTRAINT fk_green_card_consultant 
    FOREIGN KEY (consultant_id) 
    REFERENCES consultants(id) 
    ON DELETE CASCADE
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_green_card_consultant_id ON green_card_tracking(consultant_id);
CREATE INDEX IF NOT EXISTS idx_green_card_status ON green_card_tracking(i140_status, i485_status);
CREATE INDEX IF NOT EXISTS idx_green_card_category ON green_card_tracking(gc_category);

-- Add comments to document the table and columns
COMMENT ON TABLE green_card_tracking IS 'Tracks green card application process for consultants';
COMMENT ON COLUMN green_card_tracking.consultant_id IS 'Reference to consultant in consultants table';
COMMENT ON COLUMN green_card_tracking.gc_category IS 'Green card category (EB1, EB2, EB2-NIW, EB3)';
COMMENT ON COLUMN green_card_tracking.priority_date IS 'Priority date for the green card application';
COMMENT ON COLUMN green_card_tracking.perm_filed_date IS 'Date when PERM labor certification was filed';
COMMENT ON COLUMN green_card_tracking.i140_status IS 'Status of I-140 petition';
COMMENT ON COLUMN green_card_tracking.i485_status IS 'Status of I-485 adjustment of status application';
COMMENT ON COLUMN green_card_tracking.country_of_chargeability IS 'Country of chargeability for the applicant';
COMMENT ON COLUMN green_card_tracking.notes IS 'Additional notes and comments about the application';

-- Create trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_green_card_tracking_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_green_card_tracking_updated_at
  BEFORE UPDATE ON green_card_tracking
  FOR EACH ROW
  EXECUTE FUNCTION update_green_card_tracking_updated_at();
