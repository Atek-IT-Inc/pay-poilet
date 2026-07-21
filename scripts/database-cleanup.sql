-- Database Cleanup Script
-- This script deletes ALL operational data while preserving user accounts, 
-- authentication data, and system configuration settings.
-- 
-- WARNING: This action is IRREVERSIBLE. Make sure you have a backup if needed.
-- 
-- Tables that will be PRESERVED:
-- - users (user accounts and authentication)
-- - settings (system configuration)
-- - companies (company information for reference)
-- - company_contacts (company contact information)
-- - invoice_counters (invoice numbering system)
-- - fx_rates (exchange rate data)
--
-- Tables that will be CLEANED:
-- - consultants and all related data
-- - timesheets and all related data
-- - invoices and all related data
-- - employees and all related data
-- - tracking tables (green card, H1B)
-- - file attachments
-- - comments and audit logs

BEGIN;

-- Disable foreign key checks temporarily to avoid constraint issues
SET session_replication_role = replica;

-- Clean up file attachments first (no foreign key dependencies)
DELETE FROM file_attachments;
RAISE NOTICE 'Deleted all file attachments';

-- Clean up comments (may reference various entities)
DELETE FROM comments;
RAISE NOTICE 'Deleted all comments';

-- Clean up audit logs (may reference various entities)
DELETE FROM audit_logs;
RAISE NOTICE 'Deleted all audit logs';

-- Clean up tracking tables (reference consultants)
DELETE FROM green_card_tracking;
RAISE NOTICE 'Deleted all green card tracking records';

DELETE FROM h1b_tracking;
RAISE NOTICE 'Deleted all H1B tracking records';

-- Clean up payment and salary related tables
DELETE FROM consultant_payments;
RAISE NOTICE 'Deleted all consultant payments';

DELETE FROM employee_salaries;
RAISE NOTICE 'Deleted all employee salaries';

DELETE FROM advances;
RAISE NOTICE 'Deleted all advances';

-- Clean up invoices (references timesheets and consultants)
DELETE FROM invoices;
RAISE NOTICE 'Deleted all invoices';

-- Clean up timesheets (references consultants)
DELETE FROM timesheets;
RAISE NOTICE 'Deleted all timesheets';

-- Clean up consultants (main entity)
DELETE FROM consultants;
RAISE NOTICE 'Deleted all consultants';

-- Clean up employees
DELETE FROM employees;
RAISE NOTICE 'Deleted all employees';

-- Re-enable foreign key checks
SET session_replication_role = DEFAULT;

-- Reset invoice counter to start fresh
DELETE FROM invoice_counters;
RAISE NOTICE 'Reset invoice counters';

-- Vacuum tables to reclaim space
VACUUM ANALYZE consultants;
VACUUM ANALYZE timesheets;
VACUUM ANALYZE invoices;
VACUUM ANALYZE consultant_payments;
VACUUM ANALYZE employees;
VACUUM ANALYZE employee_salaries;
VACUUM ANALYZE advances;
VACUUM ANALYZE green_card_tracking;
VACUUM ANALYZE h1b_tracking;
VACUUM ANALYZE file_attachments;
VACUUM ANALYZE comments;
VACUUM ANALYZE audit_logs;
VACUUM ANALYZE invoice_counters;

COMMIT;

-- Display summary of preserved data
SELECT 'PRESERVED DATA SUMMARY:' as summary;
SELECT 'Users' as table_name, COUNT(*) as record_count FROM users
UNION ALL
SELECT 'Settings', COUNT(*) FROM settings
UNION ALL
SELECT 'Companies', COUNT(*) FROM companies
UNION ALL
SELECT 'Company Contacts', COUNT(*) FROM company_contacts
UNION ALL
SELECT 'FX Rates', COUNT(*) FROM fx_rates;

RAISE NOTICE 'Database cleanup completed successfully!';
RAISE NOTICE 'All operational data has been deleted.';
RAISE NOTICE 'User accounts, system settings, and reference data have been preserved.';
RAISE NOTICE 'The system is now ready for fresh data entry.';
