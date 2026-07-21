# Database Cleanup Scripts

This directory contains scripts to perform a complete database cleanup, resetting the system to a fresh state for new data entry while preserving essential system data.

## ⚠️ WARNING

**These scripts will DELETE ALL operational data from the database. This action is IRREVERSIBLE.**

Make sure you have a backup if you need to restore any data later.

## What Gets Deleted vs Preserved

### ❌ DELETED (Operational Data)
- All consultant records
- All timesheet entries  
- All invoice records
- All employee records
- All payment records (consultant payments, employee salaries, advances)
- All tracking data (Green Card, H1B)
- All file attachments
- All comments and audit logs

### ✅ PRESERVED (System Data)
- User accounts and authentication data
- System configuration settings
- Company and contact information
- Exchange rate data (fx_rates)
- Invoice numbering system structure

## Available Scripts

### 1. `supabase-cleanup.sql` (Recommended)
**Direct SQL script for Supabase SQL Editor**

This is the easiest and safest method:

1. Open your Supabase dashboard
2. Go to SQL Editor
3. Copy and paste the entire contents of `supabase-cleanup.sql`
4. Review the script carefully
5. Click "Run" to execute

The script will:
- Show current data counts before cleanup
- Perform the cleanup in a transaction
- Show final data counts after cleanup
- Display success confirmation

### 2. `run-database-cleanup.js`
**Interactive Node.js script with confirmations**

For advanced users who want interactive confirmation:

```bash
# Install dependencies first
npm install @supabase/supabase-js dotenv readline

# Run the script
node scripts/run-database-cleanup.js
```

This script provides:
- Interactive confirmation prompts
- Current data count display
- Step-by-step execution
- Error handling and rollback

### 3. `verify-database-state.sql`
**Verification script to check database state**

Use this script to verify the database state before and after cleanup:

1. Run this script BEFORE cleanup to see current data
2. Run the cleanup script
3. Run this script AFTER cleanup to verify results

## Step-by-Step Cleanup Process

### Step 1: Verify Current State
```sql
-- Copy and paste verify-database-state.sql into Supabase SQL Editor
-- This shows you what data currently exists
```

### Step 2: Backup (Optional but Recommended)
If you might need to restore data later:
1. Go to Supabase Dashboard > Settings > Database
2. Create a backup or export important data

### Step 3: Execute Cleanup
```sql
-- Copy and paste supabase-cleanup.sql into Supabase SQL Editor
-- Review the script carefully before running
-- Click "Run" to execute
```

### Step 4: Verify Results
```sql
-- Copy and paste verify-database-state.sql again
-- Confirm all operational data is deleted
-- Confirm system data is preserved
```

## Expected Results After Cleanup

### Operational Tables (Should be empty)
- consultants: 0 records
- timesheets: 0 records
- invoices: 0 records
- employees: 0 records
- consultant_payments: 0 records
- employee_salaries: 0 records
- advances: 0 records
- green_card_tracking: 0 records
- h1b_tracking: 0 records
- file_attachments: 0 records
- comments: 0 records

### System Tables (Should retain data)
- users: Your user accounts
- companies: Company information
- company_contacts: Contact information
- settings: System configuration
- fx_rates: Exchange rate data
- invoice_counters: Reset to 0 for fresh numbering

## Troubleshooting

### Foreign Key Constraint Errors
If you encounter foreign key constraint errors:
1. The cleanup script handles this automatically
2. Tables are deleted in the correct order
3. If issues persist, check for custom constraints

### Permission Errors
Make sure you're using:
- Service role key (for Node.js script)
- Admin access in Supabase dashboard (for SQL Editor)

### Partial Cleanup
If cleanup fails partway through:
1. Check the error message
2. Run the verification script to see current state
3. You can safely re-run the cleanup script

## Recovery

If you need to restore data after cleanup:
1. Restore from your backup
2. Re-import data from external sources
3. Manually recreate essential records

## Support

If you encounter issues:
1. Check the error messages carefully
2. Verify your permissions
3. Ensure all required tables exist
4. Contact your system administrator

---

**Remember: This cleanup is irreversible. Double-check before proceeding!**
