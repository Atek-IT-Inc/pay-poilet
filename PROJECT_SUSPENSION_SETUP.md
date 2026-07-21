# Project Suspension System Setup Guide

## Overview
This guide provides instructions for setting up the project suspension system database functions in Supabase, since the Supabase CLI is not available locally.

## Database Functions Required
The project suspension system requires the following database functions:
- `suspend_project(project_uuid, reason, suspended_by_user)` - Suspends a project
- `activate_project(project_uuid)` - Activates a suspended project  
- `is_user_project_active(user_uuid)` - Checks if a user's project is active
- `get_project_suspension_info(project_uuid)` - Gets suspension details

## Setup Instructions

### Step 1: Access Supabase SQL Editor
1. Go to your Supabase dashboard: https://supabase.com/dashboard
2. Select your project: `atekdev's Project`
3. Navigate to **SQL Editor** in the left sidebar
4. Click **New Query**

### Step 2: Apply Database Functions
1. Copy the entire contents of `supabase_project_suspension_functions.sql`
2. Paste it into the SQL Editor
3. Click **Run** to execute the script
4. Verify that all functions were created successfully

### Step 3: Verify Installation
1. Copy the contents of `test_project_suspension.sql`
2. Paste it into a new SQL query
3. Run the test queries to verify:
   - All functions exist
   - Current project status
   - User project associations
   - Specific user login capabilities

### Step 4: Test the System
1. In the Super Admin dashboard, try suspending an active project
2. Verify that users from that project cannot login
3. Reactivate the project and verify users can login again

## Expected Results

### Before Setup (Current Error)
```
POST https://yppyiisuvytbblusvtoh.supabase.co/rest/v1/rpc/suspend_project 404 (Not Found)
Error: Could not find the function public.suspend_project(project_uuid, reason, suspended_by_user) in the schema cache
Code: PGRST202
```

### After Setup (Success)
- Project suspension/activation works without errors
- Users from suspended projects are blocked from login
- Users from active projects can login normally
- Appropriate error messages are shown to blocked users

## Authentication Flow

### For Active Projects
1. User attempts login → `is_user_project_active()` returns `true` → Login allowed

### For Suspended Projects  
1. User attempts login → `is_user_project_active()` returns `false` → Login blocked
2. Error message: "🚫 Access Denied: Project Suspended"

### For Legacy Admin Users
1. Admin user without project_id → Allowed to login if any active project exists
2. Handles users created before multi-tenant system

## Troubleshooting

### If Functions Don't Exist
- Ensure you ran the complete `supabase_project_suspension_functions.sql` script
- Check for any SQL errors in the Supabase SQL Editor
- Verify you have the necessary permissions

### If Suspension Still Doesn't Work
1. Check browser console for specific error messages
2. Run the test queries to verify function behavior
3. Ensure project IDs and user IDs are correct UUIDs

### If Users Can't Login After Setup
1. Run Test 4 from `test_project_suspension.sql` to check specific users
2. Verify project `is_active` status in the projects table
3. Check if users have correct `project_id` associations

## Database Schema Changes
The setup script adds these columns to the `projects` table:
- `suspended_at` - Timestamp when project was suspended
- `suspension_reason` - Reason for suspension
- `suspended_by` - UUID of super admin who suspended the project

## Security Notes
- All functions use `SECURITY DEFINER` for proper permissions
- Only super admin users can suspend/activate projects
- Project suspension immediately affects all users in that project
- Suspension tracking provides audit trail

## Files Included
- `supabase_project_suspension_functions.sql` - Main setup script
- `test_project_suspension.sql` - Verification queries
- `fix_project_suspension_function.sql` - Alternative single function script

## Support
If you encounter issues:
1. Check the Supabase logs for detailed error messages
2. Verify all SQL scripts ran without errors
3. Test with the provided verification queries
4. Contact technical support if problems persist
