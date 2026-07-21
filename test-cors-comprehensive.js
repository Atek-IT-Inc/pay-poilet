#!/usr/bin/env node

/**
 * Comprehensive CORS test for send-invoice-email Edge Function
 * Tests both Node.js and simulated browser scenarios
 */

import https from 'https';

const FUNCTION_URL = 'https://yppyiisuvytbblusvtoh.supabase.co/functions/v1/send-invoice-email';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlwcHlpaXN1dnl0YmJsdXN2dG9oIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTA5NTYzNjAsImV4cCI6MjA2NjUzMjM2MH0.cNNx7Qng_kZzwKrPuXprGjmaMWorlWevmiO8_J92aTs';

function makeRequest(method, data = null, headers = {}, origin = 'http://localhost:5174') {
  return new Promise((resolve, reject) => {
    const url = new URL(FUNCTION_URL);
    
    const options = {
      hostname: url.hostname,
      port: 443,
      path: url.pathname,
      method: method,
      headers: {
        'Origin': origin,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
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

async function testWithDifferentOrigins() {
  console.log('🌐 Testing CORS with different origins...\n');
  
  const origins = [
    'http://localhost:5173',
    'http://localhost:5174', 
    'https://localhost:5173',
    'http://127.0.0.1:5173',
    'file://'
  ];
  
  for (const origin of origins) {
    console.log(`🔍 Testing with origin: ${origin}`);
    
    try {
      const response = await makeRequest('OPTIONS', null, {
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization, content-type, apikey'
      }, origin);
      
      const corsOrigin = response.headers['access-control-allow-origin'];
      const corsHeaders = response.headers['access-control-allow-headers'];
      
      console.log(`  Status: ${response.statusCode}`);
      console.log(`  CORS Origin: ${corsOrigin || 'MISSING'}`);
      console.log(`  CORS Headers: ${corsHeaders || 'MISSING'}`);
      
      if (corsOrigin && response.statusCode === 200) {
        console.log(`  ✅ CORS working for ${origin}`);
      } else {
        console.log(`  ❌ CORS failed for ${origin}`);
      }
      
    } catch (error) {
      console.log(`  ❌ Request failed for ${origin}: ${error.message}`);
    }
    
    console.log('');
  }
}

async function testWithValidProjectId() {
  console.log('🔍 Testing with valid project ID...\n');
  
  const testData = {
    to: 'test@example.com',
    subject: 'CORS Test Email',
    message: 'This is a test email to verify CORS functionality.',
    project_id: 'yppyiisuvytbblusvtoh' // Using the actual project ID
  };
  
  try {
    const response = await makeRequest('POST', testData, {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${ANON_KEY}`,
      'apikey': ANON_KEY,
      'X-User-Project-Id': 'yppyiisuvytbblusvtoh'
    });
    
    console.log(`Status: ${response.statusCode}`);
    console.log(`CORS Origin: ${response.headers['access-control-allow-origin']}`);
    console.log(`Response: ${response.body}`);
    
    if (response.headers['access-control-allow-origin']) {
      console.log('✅ CORS headers present in response');
    } else {
      console.log('❌ CORS headers missing in response');
    }
    
  } catch (error) {
    console.log(`❌ Request failed: ${error.message}`);
  }
}

async function testEdgeFunctionHealth() {
  console.log('🏥 Testing Edge Function health...\n');
  
  try {
    // Test basic connectivity
    const response = await makeRequest('OPTIONS', null, {});
    
    console.log(`Health check status: ${response.statusCode}`);
    console.log('Response headers:');
    Object.entries(response.headers).forEach(([key, value]) => {
      if (key.toLowerCase().includes('cors') || key.toLowerCase().includes('access-control')) {
        console.log(`  ${key}: ${value}`);
      }
    });
    
    if (response.statusCode === 200) {
      console.log('✅ Edge Function is healthy and responding');
    } else {
      console.log('❌ Edge Function health check failed');
    }
    
  } catch (error) {
    console.log(`❌ Health check failed: ${error.message}`);
  }
}

async function runComprehensiveTests() {
  console.log('🚀 Starting Comprehensive CORS Tests\n');
  console.log(`Function URL: ${FUNCTION_URL}`);
  console.log(`Project ID: yppyiisuvytbblusvtoh\n`);
  
  await testEdgeFunctionHealth();
  console.log('\n' + '='.repeat(50) + '\n');
  
  await testWithDifferentOrigins();
  console.log('='.repeat(50) + '\n');
  
  await testWithValidProjectId();
  console.log('\n' + '='.repeat(50) + '\n');
  
  console.log('📊 Test Summary:');
  console.log('1. Check the browser test at http://localhost:5174/cors-test.html');
  console.log('2. Compare results between Node.js and browser tests');
  console.log('3. If browser test fails but Node.js passes, it may be a browser security policy');
  console.log('4. Ensure you\'re testing from the correct localhost origin');
}

// Run the comprehensive tests
runComprehensiveTests().catch(console.error);
