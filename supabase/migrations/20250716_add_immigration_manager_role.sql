-- Add immigration_manager role to users table
-- Migration: Add new immigration_manager role for Green Card and H1B tracking access

-- Drop existing role constraint if it exists
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;

-- Add the new role constraint with immigration_manager included
ALTER TABLE users 
ADD CONSTRAINT users_role_check 
CHECK (role IN ('admin', 'hr', 'accountant', 'immigration_manager'));

-- Add a comment to document the new role
COMMENT ON CONSTRAINT users_role_check ON users IS 'Ensures user role is one of: admin, hr, accountant, immigration_manager';

-- Add comment to the role column
COMMENT ON COLUMN users.role IS 'User role: admin (full access), hr (consultant management), accountant (financial operations), immigration_manager (tracking only)';
