#!/usr/bin/env node

/**
 * Test script to verify the send-superadmin-invoice Edge Function
 */

const FUNCTION_URL = 'https://yppyiisuvytbblusvtoh.supabase.co/functions/v1/send-superadmin-invoice';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlwcHlpaXN1dnl0YmJsdXN2dG9oIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTA5NTYzNjAsImV4cCI6MjA2NjUzMjM2MH0.cNNx7Qng_kZzwKrPuXprGjmaMWorlWevmiO8_J92aTs';

async function testFunction() {
  console.log('🧪 Testing send-superadmin-invoice Edge Function...');
  
  const testPayload = {
    to: 'test@example.com',
    subject: 'Test Invoice #12345 - Test Project',
    html: `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; white-space: pre-wrap; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
  </style>
</head>
<body>
  <div class="container">
    This is a test email for invoice functionality.
  </div>
</body>
</html>`,
    text: 'This is a test email for invoice functionality.'
  };

  try {
    console.log('📤 Sending request to:', FUNCTION_URL);
    console.log('📦 Payload:', JSON.stringify(testPayload, null, 2));

    const response = await fetch(FUNCTION_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json',
        'apikey': ANON_KEY,
        'x-user-project-id': 'test-project-id-123',
        'x-user-email': 'test@example.com',
        'x-user-role': 'admin'
      },
      body: JSON.stringify(testPayload)
    });

    console.log('📊 Response Status:', response.status);
    console.log('📊 Response Headers:', Object.fromEntries(response.headers.entries()));

    const responseText = await response.text();
    console.log('📄 Response Body:', responseText);

    if (!response.ok) {
      console.error('❌ Function returned error status:', response.status);
      try {
        const errorData = JSON.parse(responseText);
        console.error('❌ Error details:', errorData);
      } catch (e) {
        console.error('❌ Raw error response:', responseText);
      }
    } else {
      console.log('✅ Function executed successfully!');
      try {
        const data = JSON.parse(responseText);
        console.log('✅ Success data:', data);
      } catch (e) {
        console.log('✅ Raw success response:', responseText);
      }
    }

  } catch (error) {
    console.error('❌ Network error:', error.message);
  }
}

testFunction();
