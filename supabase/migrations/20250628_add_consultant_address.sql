-- Add address column to consultants table
-- Migration: Add consultant address field

-- Add the address column to the consultants table
ALTER TABLE consultants 
ADD COLUMN IF NOT EXISTS address TEXT;

-- Add a comment to document the column
COMMENT ON COLUMN consultants.address IS 'Consultant physical address for contact and documentation purposes';

-- Create an index for address searches (optional, for performance)
CREATE INDEX IF NOT EXISTS idx_consultants_address ON consultants USING gin(to_tsvector('english', address));

-- Update any existing consultants with empty address to NULL for consistency
UPDATE consultants 
SET address = NULL 
WHERE address = '';
