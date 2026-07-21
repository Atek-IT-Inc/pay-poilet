-- Super Admin SMTP Configuration Table
-- This table stores SMTP settings specifically for Super Admin email functionality

CREATE TABLE IF NOT EXISTS super_admin_smtp_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL, -- Email address used for SMTP authentication
  app_password TEXT NOT NULL, -- Gmail app password (encrypted)
  smtp_host TEXT NOT NULL DEFAULT 'smtp.gmail.com',
  smtp_port INTEGER NOT NULL DEFAULT 587,
  use_tls BOOLEAN NOT NULL DEFAULT true,
  from_name TEXT NOT NULL DEFAULT 'PayPilot Super Admin',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_super_admin_smtp_config_active ON super_admin_smtp_config(is_active);
CREATE INDEX IF NOT EXISTS idx_super_admin_smtp_config_created_at ON super_admin_smtp_config(created_at);

-- Add RLS (Row Level Security) policies
ALTER TABLE super_admin_smtp_config ENABLE ROW LEVEL SECURITY;

-- Only super admins can access SMTP configuration
CREATE POLICY "Super admins can manage SMTP config" ON super_admin_smtp_config
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = auth.uid() 
      AND users.role = 'super_admin'
      AND users.is_active = true
    )
  );

-- Grant permissions
GRANT ALL ON super_admin_smtp_config TO authenticated;

-- Add comments
COMMENT ON TABLE super_admin_smtp_config IS 'SMTP configuration settings for Super Admin email functionality';
COMMENT ON COLUMN super_admin_smtp_config.username IS 'Email address used for SMTP authentication';
COMMENT ON COLUMN super_admin_smtp_config.app_password IS 'Gmail app password for authentication';
COMMENT ON COLUMN super_admin_smtp_config.smtp_host IS 'SMTP server hostname';
COMMENT ON COLUMN super_admin_smtp_config.smtp_port IS 'SMTP server port number';
COMMENT ON COLUMN super_admin_smtp_config.use_tls IS 'Whether to use TLS/SSL encryption';
COMMENT ON COLUMN super_admin_smtp_config.from_name IS 'Display name for outgoing emails';
COMMENT ON COLUMN super_admin_smtp_config.is_active IS 'Whether this configuration is active';

-- Function to get active Super Admin SMTP configuration
CREATE OR REPLACE FUNCTION get_super_admin_smtp_config()
RETURNS TABLE (
  id UUID,
  username TEXT,
  app_password TEXT,
  smtp_host TEXT,
  smtp_port INTEGER,
  use_tls BOOLEAN,
  from_name TEXT,
  is_active BOOLEAN,
  created_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Check if user is super admin
  IF NOT EXISTS (
    SELECT 1 FROM users 
    WHERE users.id = auth.uid() 
    AND users.role = 'super_admin'
    AND users.is_active = true
  ) THEN
    RAISE EXCEPTION 'Access denied: Super admin role required';
  END IF;

  RETURN QUERY
  SELECT 
    sac.id,
    sac.username,
    sac.app_password,
    sac.smtp_host,
    sac.smtp_port,
    sac.use_tls,
    sac.from_name,
    sac.is_active,
    sac.created_at,
    sac.updated_at
  FROM super_admin_smtp_config sac
  WHERE sac.is_active = true
  ORDER BY sac.created_at DESC
  LIMIT 1;
END;
$$;

-- Function to update Super Admin SMTP configuration
CREATE OR REPLACE FUNCTION update_super_admin_smtp_config(
  config_id UUID DEFAULT NULL,
  new_username TEXT DEFAULT NULL,
  new_app_password TEXT DEFAULT NULL,
  new_smtp_host TEXT DEFAULT NULL,
  new_smtp_port INTEGER DEFAULT NULL,
  new_use_tls BOOLEAN DEFAULT NULL,
  new_from_name TEXT DEFAULT NULL,
  new_is_active BOOLEAN DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  result_id UUID;
BEGIN
  -- Check if user is super admin
  IF NOT EXISTS (
    SELECT 1 FROM users 
    WHERE users.id = auth.uid() 
    AND users.role = 'super_admin'
    AND users.is_active = true
  ) THEN
    RAISE EXCEPTION 'Access denied: Super admin role required';
  END IF;

  IF config_id IS NOT NULL THEN
    -- Update existing configuration
    UPDATE super_admin_smtp_config 
    SET 
      username = COALESCE(new_username, username),
      app_password = COALESCE(new_app_password, app_password),
      smtp_host = COALESCE(new_smtp_host, smtp_host),
      smtp_port = COALESCE(new_smtp_port, smtp_port),
      use_tls = COALESCE(new_use_tls, use_tls),
      from_name = COALESCE(new_from_name, from_name),
      is_active = COALESCE(new_is_active, is_active),
      updated_at = NOW()
    WHERE id = config_id
    RETURNING id INTO result_id;
  ELSE
    -- Deactivate existing configurations
    UPDATE super_admin_smtp_config SET is_active = false WHERE is_active = true;
    
    -- Create new configuration
    INSERT INTO super_admin_smtp_config (
      username,
      app_password,
      smtp_host,
      smtp_port,
      use_tls,
      from_name,
      is_active
    ) VALUES (
      new_username,
      new_app_password,
      COALESCE(new_smtp_host, 'smtp.gmail.com'),
      COALESCE(new_smtp_port, 587),
      COALESCE(new_use_tls, true),
      COALESCE(new_from_name, 'PayPilot Super Admin'),
      COALESCE(new_is_active, true)
    )
    RETURNING id INTO result_id;
  END IF;

  RETURN result_id;
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION get_super_admin_smtp_config() TO authenticated;
GRANT EXECUTE ON FUNCTION update_super_admin_smtp_config(UUID, TEXT, TEXT, TEXT, INTEGER, BOOLEAN, TEXT, BOOLEAN) TO authenticated;

-- Add function comments
COMMENT ON FUNCTION get_super_admin_smtp_config() IS 'Get active Super Admin SMTP configuration (super admin only)';
COMMENT ON FUNCTION update_super_admin_smtp_config(UUID, TEXT, TEXT, TEXT, INTEGER, BOOLEAN, TEXT, BOOLEAN) IS 'Update Super Admin SMTP configuration (super admin only)';
