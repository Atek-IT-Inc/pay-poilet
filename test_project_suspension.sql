-- =====================================================
-- PROJECT SUSPENSION SYSTEM - TEST SCRIPT
-- =====================================================
-- Run these queries in Supabase SQL Editor to test the
-- project suspension system after applying the functions
-- =====================================================

-- Test 1: Verify all functions exist
SELECT 
  routine_name, 
  routine_type,
  data_type as return_type
FROM information_schema.routines 
WHERE routine_schema = 'public' 
AND routine_name IN ('suspend_project', 'activate_project', 'is_user_project_active', 'get_project_suspension_info')
ORDER BY routine_name;

-- Test 2: Check current project status
SELECT 
  id,
  name,
  display_name,
  is_active,
  suspended_at,
  suspension_reason,
  created_at
FROM projects
ORDER BY is_active DESC, name;

-- Test 3: Check user project associations
SELECT 
  u.email, 
  u.role, 
  u.project_id, 
  p.name as project_name,
  p.display_name as project_display_name,
  p.is_active as project_active,
  is_user_project_active(u.id) as can_login
FROM users u 
LEFT JOIN projects p ON u.project_id = p.id 
WHERE u.role != 'super_admin'
ORDER BY u.email;

-- Test 4: Test specific users mentioned in the issue
SELECT 
  u.email, 
  u.role, 
  u.project_id, 
  p.name as project_name,
  p.is_active as project_active,
  is_user_project_active(u.id) as can_login,
  CASE 
    WHEN u.role = 'super_admin' THEN 'Super Admin - Always allowed'
    WHEN u.role = 'admin' AND u.project_id IS NULL THEN 'Legacy Admin - Allowed if any active project exists'
    WHEN u.project_id IS NOT NULL AND p.is_active THEN 'Active Project - Allowed'
    WHEN u.project_id IS NOT NULL AND NOT p.is_active THEN 'Suspended Project - Blocked'
    ELSE 'No Project - Blocked'
  END as login_status_explanation
FROM users u 
LEFT JOIN projects p ON u.project_id = p.id 
WHERE u.email IN ('paul@gmail.com', 'dev.emildasolutions@gmail.com')
ORDER BY u.email;

-- Test 5: Count users by project status
SELECT 
  p.name as project_name,
  p.is_active as project_active,
  COUNT(u.id) as user_count,
  STRING_AGG(u.email, ', ') as user_emails
FROM projects p
LEFT JOIN users u ON p.id = u.project_id
GROUP BY p.id, p.name, p.is_active
ORDER BY p.is_active DESC, p.name;

-- =====================================================
-- MANUAL TESTING INSTRUCTIONS
-- =====================================================
-- After running the function creation script, you can:
--
-- 1. Test suspending a project:
--    SELECT suspend_project('project-uuid-here', 'Testing suspension', 'super-admin-user-uuid');
--
-- 2. Test activating a project:
--    SELECT activate_project('project-uuid-here');
--
-- 3. Test user login status:
--    SELECT is_user_project_active('user-uuid-here');
--
-- 4. Get suspension details:
--    SELECT * FROM get_project_suspension_info('project-uuid-here');
--
-- Replace the UUIDs with actual values from your database
-- =====================================================

-- Test 6: Show super admin users (they should always be able to login)
SELECT 
  email,
  role,
  project_id,
  is_user_project_active(id) as can_login
FROM users 
WHERE role = 'super_admin'
ORDER BY email;
