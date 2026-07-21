-- DATABASE STATE VERIFICATION SCRIPT
-- ===================================
-- 
-- This script shows the current state of all tables in the database.
-- Use this to verify data before and after cleanup operations.
--
-- To execute: Copy and paste this script into Supabase SQL Editor

SELECT 'DATABASE STATE VERIFICATION' as title;
SELECT NOW() as timestamp;

-- Show all table counts
SELECT 'TABLE RECORD COUNTS:' as section;

SELECT 
  'consultants' as table_name, 
  COUNT(*) as record_count,
  CASE WHEN COUNT(*) = 0 THEN '✅ Empty' ELSE '📊 Has Data' END as status
FROM consultants
UNION ALL
SELECT 
  'timesheets', 
  COUNT(*),
  CASE WHEN COUNT(*) = 0 THEN '✅ Empty' ELSE '📊 Has Data' END
FROM timesheets
UNION ALL  
SELECT 
  'invoices', 
  COUNT(*),
  CASE WHEN COUNT(*) = 0 THEN '✅ Empty' ELSE '📊 Has Data' END
FROM invoices
UNION ALL
SELECT 
  'employees', 
  COUNT(*),
  CASE WHEN COUNT(*) = 0 THEN '✅ Empty' ELSE '📊 Has Data' END
FROM employees
UNION ALL
SELECT 
  'consultant_payments', 
  COUNT(*),
  CASE WHEN COUNT(*) = 0 THEN '✅ Empty' ELSE '📊 Has Data' END
FROM consultant_payments
UNION ALL
SELECT 
  'employee_salaries', 
  COUNT(*),
  CASE WHEN COUNT(*) = 0 THEN '✅ Empty' ELSE '📊 Has Data' END
FROM employee_salaries
UNION ALL
SELECT 
  'advances', 
  COUNT(*),
  CASE WHEN COUNT(*) = 0 THEN '✅ Empty' ELSE '📊 Has Data' END
FROM advances
UNION ALL
SELECT 
  'green_card_tracking', 
  COUNT(*),
  CASE WHEN COUNT(*) = 0 THEN '✅ Empty' ELSE '📊 Has Data' END
FROM green_card_tracking
UNION ALL
SELECT 
  'h1b_tracking', 
  COUNT(*),
  CASE WHEN COUNT(*) = 0 THEN '✅ Empty' ELSE '📊 Has Data' END
FROM h1b_tracking
UNION ALL
SELECT 
  'file_attachments', 
  COUNT(*),
  CASE WHEN COUNT(*) = 0 THEN '✅ Empty' ELSE '📊 Has Data' END
FROM file_attachments
UNION ALL
SELECT 
  'comments', 
  COUNT(*),
  CASE WHEN COUNT(*) = 0 THEN '✅ Empty' ELSE '📊 Has Data' END
FROM comments
ORDER BY table_name;

-- Show preserved system data
SELECT 'PRESERVED SYSTEM DATA:' as section;

SELECT 
  'users' as table_name, 
  COUNT(*) as record_count,
  '🔒 Preserved' as status
FROM users
UNION ALL
SELECT 
  'companies', 
  COUNT(*),
  '🔒 Preserved'
FROM companies
UNION ALL
SELECT 
  'company_contacts', 
  COUNT(*),
  '🔒 Preserved'
FROM company_contacts
UNION ALL
SELECT 
  'settings', 
  COUNT(*),
  '🔒 Preserved'
FROM settings
UNION ALL
SELECT 
  'fx_rates', 
  COUNT(*),
  '🔒 Preserved'
FROM fx_rates
UNION ALL
SELECT 
  'invoice_counters', 
  COUNT(*),
  '🔒 Preserved'
FROM invoice_counters
ORDER BY table_name;

-- Show user accounts (without sensitive data)
SELECT 'USER ACCOUNTS:' as section;

SELECT 
  username,
  email,
  full_name,
  role,
  is_active,
  created_at::date as created_date
FROM users
ORDER BY created_at;

-- Show companies
SELECT 'COMPANIES:' as section;

SELECT 
  name,
  address,
  created_at::date as created_date
FROM companies
ORDER BY name;

-- Summary
SELECT 'VERIFICATION SUMMARY:' as section;

WITH operational_tables AS (
  SELECT COUNT(*) as consultants FROM consultants
  UNION ALL SELECT COUNT(*) FROM timesheets
  UNION ALL SELECT COUNT(*) FROM invoices  
  UNION ALL SELECT COUNT(*) FROM employees
  UNION ALL SELECT COUNT(*) FROM consultant_payments
  UNION ALL SELECT COUNT(*) FROM employee_salaries
  UNION ALL SELECT COUNT(*) FROM advances
  UNION ALL SELECT COUNT(*) FROM green_card_tracking
  UNION ALL SELECT COUNT(*) FROM h1b_tracking
  UNION ALL SELECT COUNT(*) FROM file_attachments
  UNION ALL SELECT COUNT(*) FROM comments
),
system_tables AS (
  SELECT COUNT(*) as users FROM users
  UNION ALL SELECT COUNT(*) FROM companies
  UNION ALL SELECT COUNT(*) FROM company_contacts
  UNION ALL SELECT COUNT(*) FROM settings
)
SELECT 
  CASE 
    WHEN (SELECT SUM(consultants) FROM operational_tables) = 0 
    THEN '✅ All operational data has been cleaned'
    ELSE '⚠️ Operational data still exists'
  END as operational_status,
  CASE 
    WHEN (SELECT SUM(users) FROM system_tables) > 0 
    THEN '✅ System data has been preserved'
    ELSE '❌ System data is missing'
  END as system_status;
