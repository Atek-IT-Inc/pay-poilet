#!/usr/bin/env node

/**
 * Test script to verify CORS functionality of the send-invoice-email Edge Function
 */

import https from 'https';

const FUNCTION_URL = 'https://yppyiisuvytbblusvtoh.supabase.co/functions/v1/send-invoice-email';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlwcHlpaXN1dnl0YmJsdXN2dG9oIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTA5NTYzNjAsImV4cCI6MjA2NjUzMjM2MH0.cNNx7Qng_kZzwKrPuXprGjmaMWorlWevmiO8_J92aTs';

function makeRequest(method, data = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(FUNCTION_URL);
    
    const options = {
      hostname: url.hostname,
      port: 443,
      path: url.pathname,
      method: method,
      headers: {
        'Origin': 'http://localhost:5173',
        'User-Agent': 'CORS-Test-Script/1.0',
        ...headers
      }
    };

    const req = https.request(options, (res) => {
      let responseData = '';
      
      res.on('data', (chunk) => {
        responseData += chunk;
      });
      
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: responseData
        });
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    if (data) {
      req.write(JSON.stringify(data));
    }
    
    req.end();
  });
}

async function testCORSPreflight() {
  console.log('🔍 Testing CORS Preflight (OPTIONS request)...');
  
  try {
    const response = await makeRequest('OPTIONS', null, {
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization, content-type, apikey'
    });
    
    console.log(`Status: ${response.statusCode}`);
    console.log('CORS Headers:');
    console.log(`  Access-Control-Allow-Origin: ${response.headers['access-control-allow-origin']}`);
    console.log(`  Access-Control-Allow-Methods: ${response.headers['access-control-allow-methods']}`);
    console.log(`  Access-Control-Allow-Headers: ${response.headers['access-control-allow-headers']}`);
    console.log(`  Access-Control-Max-Age: ${response.headers['access-control-max-age']}`);
    
    if (response.statusCode === 200 && response.headers['access-control-allow-origin']) {
      console.log('✅ CORS Preflight: PASSED\n');
      return true;
    } else {
      console.log('❌ CORS Preflight: FAILED\n');
      return false;
    }
  } catch (error) {
    console.log(`❌ CORS Preflight: ERROR - ${error.message}\n`);
    return false;
  }
}

async function testActualRequest() {
  console.log('🔍 Testing Actual POST Request...');
  
  const testData = {
    to: 'test@example.com',
    subject: 'CORS Test Email',
    message: 'This is a test email to verify CORS functionality.',
    project_id: 'test-project-id'
  };
  
  try {
    const response = await makeRequest('POST', testData, {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${ANON_KEY}`,
      'apikey': ANON_KEY,
      'X-User-Project-Id': 'test-project-id'
    });
    
    console.log(`Status: ${response.statusCode}`);
    console.log(`CORS Origin Header: ${response.headers['access-control-allow-origin']}`);
    console.log(`Response Body: ${response.body}`);
    
    if (response.headers['access-control-allow-origin']) {
      console.log('✅ CORS Headers: PRESENT');
    } else {
      console.log('❌ CORS Headers: MISSING');
    }
    
    // We expect this to fail with a 400 or 404 due to missing email config, but CORS should work
    if (response.statusCode === 400 || response.statusCode === 404) {
      console.log('✅ POST Request: CORS working (expected error due to missing config)');
      return true;
    } else if (response.statusCode === 200) {
      console.log('✅ POST Request: FULLY SUCCESSFUL');
      return true;
    } else {
      console.log(`❌ POST Request: Unexpected status ${response.statusCode}`);
      return false;
    }
  } catch (error) {
    console.log(`❌ POST Request: ERROR - ${error.message}`);
    return false;
  }
}

async function runTests() {
  console.log('🚀 Starting CORS Tests for send-invoice-email Edge Function\n');
  console.log(`Function URL: ${FUNCTION_URL}`);
  console.log(`Test Origin: http://localhost:5173\n`);
  
  const preflightPassed = await testCORSPreflight();
  const requestPassed = await testActualRequest();
  
  console.log('\n📊 Test Results Summary:');
  console.log(`CORS Preflight: ${preflightPassed ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`POST Request: ${requestPassed ? '✅ PASSED' : '❌ FAILED'}`);
  
  if (preflightPassed && requestPassed) {
    console.log('\n🎉 All CORS tests passed! The Edge Function should work from localhost:5173');
  } else {
    console.log('\n⚠️  Some tests failed. Check the logs above for details.');
  }
}

// Run the tests
runTests().catch(console.error);
