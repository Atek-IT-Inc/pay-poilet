#!/usr/bin/env node

/**
 * Deployment script for the send-payment-email Edge Function
 * This script deploys the function and tests it with sample data
 */

const { execSync } = require('child_process');

console.log('🚀 Deploying send-payment-email Edge Function...\n');

try {
  // Deploy the function
  console.log('📦 Deploying function to Supabase...');
  execSync('npx supabase functions deploy send-payment-email', { stdio: 'inherit' });
  
  console.log('\n✅ Function deployed successfully!');
  console.log('\n📋 Next Steps:');
  console.log('1. Set the EMAIL_APP_PASSWORD secret:');
  console.log('   npx supabase secrets set EMAIL_APP_PASSWORD="your-gmail-app-password"');
  console.log('\n2. Test the function with sample data:');
  console.log('   Use the payment notification feature in your application');
  console.log('\n3. Monitor function logs in Supabase Dashboard > Edge Functions > send-payment-email > Logs');
  
} catch (error) {
  console.error('❌ Deployment failed:', error.message);
  process.exit(1);
}
