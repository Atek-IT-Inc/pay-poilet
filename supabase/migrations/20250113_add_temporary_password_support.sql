-- Migration: Add temporary password support to projects table
-- Date: 2025-01-13
-- Description: Add fields to support secure temporary password system for project creation

-- Add temporary password fields to projects table
ALTER TABLE projects 
ADD COLUMN IF NOT EXISTS temp_password TEXT,
ADD COLUMN IF NOT EXISTS temp_password_expires_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS password_reset_required BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS first_login_completed BOOLEAN DEFAULT false;

-- Add currency field to plan_tiers table if it doesn't exist
ALTER TABLE plan_tiers 
ADD COLUMN IF NOT EXISTS currency VARCHAR(3) DEFAULT 'USD' CHECK (currency IN ('USD', 'INR'));

-- Update subscription payment status default
ALTER TABLE subscriptions 
ALTER COLUMN payment_status SET DEFAULT 'not_updated';

-- Create function to generate secure temporary password
CREATE OR REPLACE FUNCTION generate_temp_password()
RETURNS TEXT AS $$
DECLARE
    chars TEXT := 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
    result TEXT := '';
    i INTEGER;
BEGIN
    -- Generate 12 character password with mixed case, numbers, and special chars
    FOR i IN 1..12 LOOP
        result := result || substr(chars, floor(random() * length(chars) + 1)::integer, 1);
    END LOOP;
    
    -- Ensure at least one of each type
    result := 'A' || 'a' || '1' || '!' || substr(result, 5);
    
    RETURN result;
END;
$$ LANGUAGE plpgsql;

-- Create function to set temporary password for project
CREATE OR REPLACE FUNCTION set_project_temp_password(project_uuid UUID)
RETURNS TEXT AS $$
DECLARE
    temp_pass TEXT;
BEGIN
    -- Generate temporary password
    temp_pass := generate_temp_password();
    
    -- Update project with temporary password (expires in 30 days)
    UPDATE projects 
    SET 
        temp_password = temp_pass,
        temp_password_expires_at = NOW() + INTERVAL '30 days',
        password_reset_required = true,
        first_login_completed = false,
        updated_at = NOW()
    WHERE id = project_uuid;
    
    RETURN temp_pass;
END;
$$ LANGUAGE plpgsql;

-- Create function to validate password strength
CREATE OR REPLACE FUNCTION validate_password_strength(password TEXT)
RETURNS BOOLEAN AS $$
BEGIN
    -- Check minimum length
    IF length(password) < 8 THEN
        RETURN false;
    END IF;
    
    -- Check for uppercase letter
    IF password !~ '[A-Z]' THEN
        RETURN false;
    END IF;
    
    -- Check for lowercase letter
    IF password !~ '[a-z]' THEN
        RETURN false;
    END IF;
    
    -- Check for number
    IF password !~ '[0-9]' THEN
        RETURN false;
    END IF;
    
    -- Check for special character
    IF password !~ '[!@#$%^&*()_+\-=\[\]{};:"\\|,.<>\?]' THEN
        RETURN false;
    END IF;
    
    RETURN true;
END;
$$ LANGUAGE plpgsql;

-- Create function to complete first login and set permanent password
CREATE OR REPLACE FUNCTION complete_first_login(
    project_uuid UUID,
    new_password TEXT
)
RETURNS BOOLEAN AS $$
DECLARE
    project_record RECORD;
BEGIN
    -- Get project record
    SELECT * INTO project_record 
    FROM projects 
    WHERE id = project_uuid;
    
    -- Check if project exists
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Project not found';
    END IF;
    
    -- Check if temporary password is still valid
    IF project_record.temp_password_expires_at < NOW() THEN
        RAISE EXCEPTION 'Temporary password has expired';
    END IF;
    
    -- Validate new password strength
    IF NOT validate_password_strength(new_password) THEN
        RAISE EXCEPTION 'Password does not meet strength requirements';
    END IF;
    
    -- Update project with new password and clear temporary password
    UPDATE projects 
    SET 
        temp_password = NULL,
        temp_password_expires_at = NULL,
        password_reset_required = false,
        first_login_completed = true,
        updated_at = NOW()
    WHERE id = project_uuid;
    
    -- Here you would also update the auth.users table with the new password
    -- This depends on your authentication system implementation
    
    RETURN true;
END;
$$ LANGUAGE plpgsql;

-- Create function to auto-suspend unpaid projects
CREATE OR REPLACE FUNCTION auto_suspend_unpaid_projects()
RETURNS INTEGER AS $$
DECLARE
    suspended_count INTEGER := 0;
    sub_record RECORD;
BEGIN
    -- Find subscriptions that are past due and not paid
    FOR sub_record IN 
        SELECT s.*, p.id as project_id
        FROM subscriptions s
        JOIN projects p ON s.project_id = p.id
        WHERE s.end_date < CURRENT_DATE
        AND s.status = 'active'
        AND (s.payment_status IS NULL OR s.payment_status != 'paid')
    LOOP
        -- Suspend the project
        UPDATE projects 
        SET 
            is_active = false,
            suspended_at = NOW(),
            suspension_reason = 'Automatic suspension due to unpaid subscription',
            updated_at = NOW()
        WHERE id = sub_record.project_id;
        
        -- Update subscription status
        UPDATE subscriptions 
        SET 
            status = 'suspended',
            suspended_at = NOW(),
            suspension_reason = 'Automatic suspension due to unpaid subscription',
            updated_at = NOW()
        WHERE id = sub_record.id;
        
        suspended_count := suspended_count + 1;
    END LOOP;
    
    RETURN suspended_count;
END;
$$ LANGUAGE plpgsql;

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_projects_temp_password_expires 
ON projects(temp_password_expires_at) 
WHERE temp_password_expires_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_subscriptions_payment_status 
ON subscriptions(payment_status);

CREATE INDEX IF NOT EXISTS idx_subscriptions_end_date_status 
ON subscriptions(end_date, status);

-- Add comments
COMMENT ON COLUMN projects.temp_password IS 'Temporary password for first login';
COMMENT ON COLUMN projects.temp_password_expires_at IS 'Expiration time for temporary password';
COMMENT ON COLUMN projects.password_reset_required IS 'Whether user must reset password on next login';
COMMENT ON COLUMN projects.first_login_completed IS 'Whether user has completed first login setup';
COMMENT ON COLUMN plan_tiers.currency IS 'Currency for this plan tier (USD or INR)';

COMMENT ON FUNCTION generate_temp_password() IS 'Generate a secure temporary password';
COMMENT ON FUNCTION set_project_temp_password(UUID) IS 'Set temporary password for a project';
COMMENT ON FUNCTION validate_password_strength(TEXT) IS 'Validate password meets strength requirements';
COMMENT ON FUNCTION complete_first_login(UUID, TEXT) IS 'Complete first login and set permanent password';
COMMENT ON FUNCTION auto_suspend_unpaid_projects() IS 'Automatically suspend projects with unpaid subscriptions';
