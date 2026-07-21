#!/usr/bin/env node

/**
 * Deployment script for the send-invoice-email Edge Function
 * This script deploys the function with CORS fixes
 */

const { execSync } = require('child_process');

console.log('🚀 Deploying send-invoice-email Edge Function with CORS fixes...\n');

try {
  // Deploy the function
  console.log('📦 Deploying function to Supabase...');
  execSync('npx supabase functions deploy send-invoice-email', { stdio: 'inherit' });
  
  console.log('\n✅ Function deployed successfully!');
  console.log('\n📋 CORS Fixes Applied:');
  console.log('✓ Enhanced CORS headers with Access-Control-Max-Age');
  console.log('✓ Improved preflight OPTIONS request handling');
  console.log('✓ Added debugging logs for CORS requests');
  console.log('✓ Ensured all response paths include CORS headers');
  
  console.log('\n📋 Next Steps:');
  console.log('1. Test CORS functionality using the test-cors.html file');
  console.log('2. Verify email configuration in the emailconfig table');
  console.log('3. Test email sending from localhost:5173');
  console.log('4. Monitor function logs in Supabase Dashboard > Edge Functions > send-invoice-email > Logs');
  
  console.log('\n🔧 Testing Commands:');
  console.log('- Open test-cors.html in browser to test CORS');
  console.log('- Check function logs: npx supabase functions logs send-invoice-email');
  
} catch (error) {
  console.error('❌ Deployment failed:', error.message);
  
  if (error.message.includes('Access token not provided')) {
    console.log('\n🔑 Authentication Required:');
    console.log('Please run: npx supabase login');
    console.log('Then retry the deployment.');
  }
  
  process.exit(1);
}
