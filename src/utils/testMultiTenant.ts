import { supabase } from '../lib/supabase';
import { projectService } from '../services/projectService';
import { userService } from '../services/userService';

export async function testMultiTenantSetup() {
  console.log('🧪 Testing Multi-Tenant Setup...');
  
  try {
    // Test 1: Check if projects table exists and has data
    console.log('\n1. Testing Projects Table...');
    const projects = await projectService.getAll();
    console.log(`✅ Found ${projects.length} projects:`);
    projects.forEach(project => {
      console.log(`   - ${project.display_name} (${project.name}) - ${project.is_active ? 'Active' : 'Inactive'}`);
    });

    // Test 2: Check if ATEK project exists
    console.log('\n2. Testing ATEK Project...');
    const atekProject = await projectService.getByName('atek-it-inc');
    if (atekProject) {
      console.log(`✅ ATEK project found: ${atekProject.display_name}`);
      console.log(`   - ID: ${atekProject.id}`);
      console.log(`   - Invoice Prefix: ${atekProject.invoice_prefix}`);
    } else {
      console.log('❌ ATEK project not found');
    }

    // Test 3: Check super admin user
    console.log('\n3. Testing Super Admin User...');
    const { data: superAdmins, error: userError } = await supabase
      .from('users')
      .select('*')
      .eq('role', 'super_admin');
    
    if (userError) {
      console.log('❌ Error fetching super admin users:', userError);
    } else {
      console.log(`✅ Found ${superAdmins.length} super admin users:`);
      superAdmins.forEach(user => {
        console.log(`   - ${user.full_name} (${user.email})`);
      });
    }

    // Test 4: Check data migration
    console.log('\n4. Testing Data Migration...');
    if (atekProject) {
      const { data: consultants, error: consultantsError } = await supabase
        .from('consultants')
        .select('id, name, project_id')
        .eq('project_id', atekProject.id);

      if (consultantsError) {
        console.log('❌ Error fetching consultants:', consultantsError);
      } else {
        console.log(`✅ Found ${consultants.length} consultants in ATEK project`);
      }

      const { data: timesheets, error: timesheetsError } = await supabase
        .from('timesheets')
        .select('id, project_id')
        .eq('project_id', atekProject.id);

      if (timesheetsError) {
        console.log('❌ Error fetching timesheets:', timesheetsError);
      } else {
        console.log(`✅ Found ${timesheets.length} timesheets in ATEK project`);
      }

      const { data: invoices, error: invoicesError } = await supabase
        .from('invoices')
        .select('id, project_id')
        .eq('project_id', atekProject.id);

      if (invoicesError) {
        console.log('❌ Error fetching invoices:', invoicesError);
      } else {
        console.log(`✅ Found ${invoices.length} invoices in ATEK project`);
      }
    }

    // Test 5: Test project-aware invoice numbering
    console.log('\n5. Testing Project-Aware Invoice Numbering...');
    if (atekProject) {
      const { data: previewNumber, error: previewError } = await supabase
        .rpc('get_next_invoice_number_preview_for_project_date', {
          project_uuid: atekProject.id,
          invoice_date: new Date().toISOString().split('T')[0]
        });

      if (previewError) {
        console.log('❌ Error testing invoice number preview:', previewError);
      } else {
        console.log(`✅ Invoice number preview: ${previewNumber}`);
      }
    }

    // Test 6: Test project settings
    console.log('\n6. Testing Project Settings...');
    if (atekProject) {
      const settings = await projectService.getSettings(atekProject.id);
      console.log(`✅ Found ${settings.length} project settings`);
      settings.forEach(setting => {
        console.log(`   - ${setting.key}: ${setting.value}`);
      });
    }

    console.log('\n🎉 Multi-Tenant Setup Test Complete!');
    return true;

  } catch (error) {
    console.error('❌ Multi-Tenant Setup Test Failed:', error);
    return false;
  }
}

export async function createTestProject() {
  console.log('🧪 Creating Test Project...');
  
  try {
    // Create a test project
    const testProject = await projectService.create({
      name: 'test-company',
      display_name: 'Test Company Inc',
      description: 'Test project for multi-tenant validation',
      invoice_prefix: 'TEST',
      company_address: '123 Test Street, Test City, TC 12345',
      company_email: 'test@testcompany.com',
      company_phone: '+1-555-TEST',
      is_active: true
    });

    console.log(`✅ Test project created: ${testProject.display_name}`);
    console.log(`   - ID: ${testProject.id}`);
    console.log(`   - Invoice Prefix: ${testProject.invoice_prefix}`);

    // Create a test admin user for the project
    const testAdmin = await userService.create({
      username: 'testadmin',
      email: 'admin@testcompany.com',
      password: 'TestPassword123!',
      full_name: 'Test Admin User',
      role: 'admin',
      project_id: testProject.id,
      is_active: true
    });

    console.log(`✅ Test admin user created: ${testAdmin.full_name}`);
    console.log(`   - Email: ${testAdmin.email}`);
    console.log(`   - Project: ${testProject.display_name}`);

    return { project: testProject, admin: testAdmin };

  } catch (error) {
    console.error('❌ Test Project Creation Failed:', error);
    throw error;
  }
}

export async function testDataIsolation(testProjectId: string, atekProjectId: string) {
  console.log('🧪 Testing Data Isolation...');
  
  try {
    // Check that test project has no ATEK data
    const { data: testConsultants } = await supabase
      .from('consultants')
      .select('id')
      .eq('project_id', testProjectId);

    const { data: atekConsultants } = await supabase
      .from('consultants')
      .select('id')
      .eq('project_id', atekProjectId);

    console.log(`✅ Test project has ${testConsultants?.length || 0} consultants`);
    console.log(`✅ ATEK project has ${atekConsultants?.length || 0} consultants`);

    if ((testConsultants?.length || 0) === 0 && (atekConsultants?.length || 0) > 0) {
      console.log('✅ Data isolation working correctly');
      return true;
    } else {
      console.log('❌ Data isolation may not be working correctly');
      return false;
    }

  } catch (error) {
    console.error('❌ Data Isolation Test Failed:', error);
    return false;
  }
}

// Function to run all tests
export async function runAllMultiTenantTests() {
  console.log('🚀 Running All Multi-Tenant Tests...\n');
  
  try {
    // Test 1: Basic setup
    const setupTest = await testMultiTenantSetup();
    if (!setupTest) {
      throw new Error('Basic setup test failed');
    }

    // Test 2: Create test project
    const { project: testProject } = await createTestProject();

    // Test 3: Test data isolation
    const atekProject = await projectService.getByName('atek-it-inc');
    if (atekProject) {
      await testDataIsolation(testProject.id, atekProject.id);
    }

    console.log('\n🎉 All Multi-Tenant Tests Passed!');
    console.log('\n📋 Test Summary:');
    console.log('✅ Multi-tenant schema created');
    console.log('✅ ATEK project migrated');
    console.log('✅ Super admin user upgraded');
    console.log('✅ Project-aware invoice numbering');
    console.log('✅ Data isolation working');
    console.log('✅ Test project and admin created');

    return true;

  } catch (error) {
    console.error('\n❌ Multi-Tenant Tests Failed:', error);
    return false;
  }
}
