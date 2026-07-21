// Test script to verify Zoho CRM webhook integration
// This simulates the data that would be sent from the invoice generation system

const testWebhook = async () => {
  const webhookUrl = 'https://atektech.app.n8n.cloud/webhook/22b13e4b-d083-44d9-a0cc-5c4c3f37dfb6';
  
  // Sample invoice data that matches the format sent by the system
  const testInvoiceData = {
    // Invoice Information
    invoice_owner: 'ATEK',
    subject: 'Invoice ATEK-INV-202507-000001 - John Doe',
    invoice_date: '25/07/2025',
    due_date: '09/08/2025',
    sales_commission: 0,
    account_name: 'Tech Solutions Inc',
    contact_name: 'John Doe',
    deal_name: 'John Doe - July 2025',
    sales_order: '',
    purchase_order: '',
    excise_duty: 0,
    status: 'Created',
    
    // Address Information
    billing_street: '123 Business Ave',
    billing_city: '',
    billing_state: '',
    billing_code: '',
    billing_country: '',
    shipping_street: '123 Business Ave',
    shipping_city: '',
    shipping_state: '',
    shipping_code: '',
    shipping_country: '',
    
    // Invoiced Items
    invoiced_items: [{
      s_no: 1,
      product_name: 'Consulting Services - 7/1/2025 to 7/7/2025',
      quantity: 40,
      list_price: 75,
      amount: 3000,
      discount: 0,
      tax: 0,
      total: 3000
    }],
    
    // Totals
    sub_total: 3000,
    discount: 0,
    tax: 0,
    adjustment: 0,
    grand_total: 3000,
    
    // Terms and Conditions
    terms_and_conditions: 'Payment Terms: Net 30',
    
    // Description
    description: 'Invoice for consulting services provided by John Doe for the period 7/1/2025 to 7/7/2025. Total hours worked: 40 at $75 per hour.',
    
    // Additional metadata
    invoice_number: 'ATEK-INV-202507-000001',
    consultant_name: 'John Doe',
    consultant_email: 'john.doe@example.com',
    company_name: 'Tech Solutions Inc',
    period_start: '2025-07-01',
    period_end: '2025-07-07',
    hours_worked: 40,
    hourly_rate: 75,
    total_amount: 3000,
    currency: 'USD'
  };

  try {
    console.log('🔗 Testing Zoho CRM webhook...');
    console.log('📤 Sending test data:', JSON.stringify(testInvoiceData, null, 2));

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(testInvoiceData)
    });

    console.log('📊 Response status:', response.status);
    console.log('📊 Response headers:', Object.fromEntries(response.headers.entries()));

    const responseText = await response.text();
    console.log('📋 Response body:', responseText);

    if (response.ok) {
      console.log('✅ Webhook test successful!');
    } else {
      console.log('❌ Webhook test failed!');
    }

  } catch (error) {
    console.error('❌ Error testing webhook:', error);
  }
};

// Run the test if this file is executed directly
if (typeof window === 'undefined') {
  // Node.js environment
  const fetch = require('node-fetch');
  testWebhook();
} else {
  // Browser environment
  console.log('Run testWebhook() in the browser console to test the webhook');
  window.testWebhook = testWebhook;
}
