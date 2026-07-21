-- =====================================================
-- UPDATE EMAIL TEMPLATES TO ONLY 2 TYPES
-- =====================================================
-- This script updates the email_templates table to only support
-- 2 template types: 'invoice' and 'renewal_reminder'
--
-- Run this in Supabase SQL Editor
-- =====================================================

-- Step 1: Deactivate all templates except invoice and renewal_reminder
UPDATE email_templates
SET is_active = false
WHERE template_type NOT IN ('invoice', 'renewal_reminder');

-- Step 2: Keep only the most recent active template for each type
-- First, mark all as inactive
UPDATE email_templates
SET is_active = false
WHERE template_type IN ('invoice', 'renewal_reminder');

-- Then, activate only the most recent one for each type
WITH ranked_templates AS (
  SELECT 
    id,
    template_type,
    ROW_NUMBER() OVER (PARTITION BY template_type ORDER BY created_at DESC) as rn
  FROM email_templates
  WHERE template_type IN ('invoice', 'renewal_reminder')
)
UPDATE email_templates
SET is_active = true
WHERE id IN (
  SELECT id 
  FROM ranked_templates 
  WHERE rn = 1
);

-- Step 3: Optional - Delete old template types (suspension, welcome, overdue, reactivation)
-- Uncomment the following lines if you want to permanently delete old template types
-- WARNING: This action cannot be undone!

-- DELETE FROM email_templates
-- WHERE template_type NOT IN ('invoice', 'renewal_reminder');

-- Step 4: Verify the changes
SELECT 
  template_type,
  name,
  is_active,
  created_at,
  updated_at
FROM email_templates
WHERE template_type IN ('invoice', 'renewal_reminder')
ORDER BY template_type, created_at DESC;

-- Expected Result:
-- You should see only 2 active templates:
-- 1. invoice (is_active = true)
-- 2. renewal_reminder (is_active = true)

