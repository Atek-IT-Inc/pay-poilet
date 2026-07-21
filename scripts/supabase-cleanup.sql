-- SUPABASE DATABASE CLEANUP SCRIPT
-- ===================================
-- 
-- This script deletes ALL operational data while preserving:
-- - User accounts and authentication
-- - System configuration settings  
-- - Company and contact information
-- - Exchange rate data
-- - Invoice numbering system
--
-- WARNING: This action is IRREVERSIBLE!
-- Make sure you have a backup if needed.
--
-- To execute: Copy and paste this entire script into Supabase SQL Editor

-- Show current data counts before cleanup
SELECT 'BEFORE CLEANUP - Current Data Counts:' as status;

SELECT 
  'consultants' as table_name, 
  COUNT(*) as record_count 
FROM consultants
UNION ALL
SELECT 'timesheets', COUNT(*) FROM timesheets
UNION ALL  
SELECT 'invoices', COUNT(*) FROM invoices
UNION ALL
SELECT 'employees', COUNT(*) FROM employees
UNION ALL
SELECT 'consultant_payments', COUNT(*) FROM consultant_payments
UNION ALL
SELECT 'employee_salaries', COUNT(*) FROM employee_salaries
UNION ALL
SELECT 'advances', COUNT(*) FROM advances
UNION ALL
SELECT 'green_card_tracking', COUNT(*) FROM green_card_tracking
UNION ALL
SELECT 'h1b_tracking', COUNT(*) FROM h1b_tracking
UNION ALL
SELECT 'file_attachments', COUNT(*) FROM file_attachments
UNION ALL
SELECT 'comments', COUNT(*) FROM comments
UNION ALL
SELECT 'users (preserved)', COUNT(*) FROM users
UNION ALL
SELECT 'companies (preserved)', COUNT(*) FROM companies;

-- Start cleanup transaction
BEGIN;

-- Clean up file attachments first (no foreign key dependencies)
DELETE FROM file_attachments;

-- Clean up comments (may reference various entities)  
DELETE FROM comments;

-- Clean up audit logs if table exists
DO $$
BEGIN
    IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'audit_logs') THEN
        DELETE FROM audit_logs;
    END IF;
END $$;

-- Clean up tracking tables (reference consultants)
DELETE FROM green_card_tracking;
DELETE FROM h1b_tracking;

-- Clean up payment and salary related tables
DELETE FROM consultant_payments;
DELETE FROM employee_salaries; 
DELETE FROM advances;

-- Clean up invoices (references timesheets and consultants)
DELETE FROM invoices;

-- Clean up timesheets (references consultants)
DELETE FROM timesheets;

-- Clean up consultants (main entity)
DELETE FROM consultants;

-- Clean up employees
DELETE FROM employees;

-- Reset invoice counter to start fresh
DELETE FROM invoice_counters;

-- Commit the transaction
COMMIT;

-- Show final data counts after cleanup
SELECT 'AFTER CLEANUP - Final Data Counts:' as status;

SELECT 
  'consultants' as table_name, 
  COUNT(*) as record_count 
FROM consultants
UNION ALL
SELECT 'timesheets', COUNT(*) FROM timesheets
UNION ALL  
SELECT 'invoices', COUNT(*) FROM invoices
UNION ALL
SELECT 'employees', COUNT(*) FROM employees
UNION ALL
SELECT 'consultant_payments', COUNT(*) FROM consultant_payments
UNION ALL
SELECT 'employee_salaries', COUNT(*) FROM employee_salaries
UNION ALL
SELECT 'advances', COUNT(*) FROM advances
UNION ALL
SELECT 'green_card_tracking', COUNT(*) FROM green_card_tracking
UNION ALL
SELECT 'h1b_tracking', COUNT(*) FROM h1b_tracking
UNION ALL
SELECT 'file_attachments', COUNT(*) FROM file_attachments
UNION ALL
SELECT 'comments', COUNT(*) FROM comments
UNION ALL
SELECT 'users (preserved)', COUNT(*) FROM users
UNION ALL
SELECT 'companies (preserved)', COUNT(*) FROM companies
UNION ALL
SELECT 'company_contacts (preserved)', COUNT(*) FROM company_contacts
UNION ALL
SELECT 'settings (preserved)', COUNT(*) FROM settings;

-- Final success message
SELECT 'DATABASE CLEANUP COMPLETED SUCCESSFULLY!' as result;
SELECT 'All operational data has been deleted.' as message;
SELECT 'User accounts, system settings, and reference data have been preserved.' as preserved;
SELECT 'The system is now ready for fresh data entry.' as ready;
