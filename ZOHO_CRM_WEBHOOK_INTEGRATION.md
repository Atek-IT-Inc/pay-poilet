# Zoho CRM Webhook Integration

## Overview
The invoice generation system now automatically sends invoice data to Zoho CRM via webhook when an invoice email is successfully sent.

## Webhook URL
```
https://atektech.app.n8n.cloud/webhook/22b13e4b-d083-44d9-a0cc-5c4c3f37dfb6
```

## Data Structure Sent to Zoho CRM

### Invoice Information
- `invoice_owner`: "ATEK"
- `subject`: "Invoice {invoice_number} - {consultant_name}"
- `invoice_date`: DD/MM/YYYY format
- `due_date`: DD/MM/YYYY format
- `sales_commission`: 0
- `account_name`: Company name
- `contact_name`: Consultant name
- `deal_name`: "{consultant_name} - {month_year}"
- `sales_order`: ""
- `purchase_order`: ""
- `excise_duty`: 0
- `status`: "Created"

### Address Information
- `billing_street`: Company address (first line)
- `billing_city`: ""
- `billing_state`: ""
- `billing_code`: ""
- `billing_country`: ""
- `shipping_street`: Same as billing street
- `shipping_city`: ""
- `shipping_state`: ""
- `shipping_code`: ""
- `shipping_country`: ""

### Invoiced Items
```json
[{
  "s_no": 1,
  "product_name": "Consulting Services - {start_date} to {end_date}",
  "quantity": hours_worked,
  "list_price": hourly_rate,
  "amount": total_billed,
  "discount": 0,
  "tax": 0,
  "total": total_billed
}]
```

### Totals
- `sub_total`: Total billed amount
- `discount`: 0
- `tax`: 0
- `adjustment`: 0
- `grand_total`: Total billed amount

### Terms and Conditions
- `terms_and_conditions`: "Payment Terms: {payment_terms}"

### Description
- `description`: Detailed description of services provided

### Additional Metadata
- `invoice_number`: Invoice number
- `consultant_name`: Consultant name
- `consultant_email`: Consultant email
- `company_name`: Company name
- `period_start`: Period start date
- `period_end`: Period end date
- `hours_worked`: Hours worked
- `hourly_rate`: Hourly rate
- `total_amount`: Total amount
- `currency`: "USD"

## Integration Flow

1. **Invoice Generation**: User generates invoice (PDF created and stored)
2. **Email Sending**: User sends invoice email
3. **Email Success**: After successful email sending
4. **Webhook Call**: System automatically sends data to Zoho CRM webhook
5. **Database Storage**: Invoice record created in database
6. **File Attachments**: PDF and additional files linked to invoice

## Error Handling

- Webhook failures do not prevent invoice creation
- Errors are logged but don't interrupt the main flow
- Success/failure status is logged in console

## Testing

To test the webhook integration:

1. Navigate to Invoice Generation page
2. Select a consultant and timesheet period
3. Generate an invoice
4. Send the invoice via email
5. Check the webhook endpoint for received data
6. Verify data structure matches Zoho CRM requirements

## Code Location

The webhook integration is implemented in:
- File: `src/pages/InvoiceGeneration.tsx`
- Function: `sendToZohoCRMWebhook()`
- Called from: `handleSendEmail()` after successful email sending

## Configuration

The webhook URL is currently hardcoded. To make it configurable:

1. Add webhook URL to settings table
2. Retrieve URL from settings service
3. Allow admin users to configure the webhook URL

## Security Considerations

- Webhook sends data over HTTPS
- No sensitive authentication data is included
- Invoice data is business information suitable for CRM
- Consider adding webhook authentication if required by n8n

## Future Enhancements

1. **Configurable Webhook URL**: Store URL in settings
2. **Retry Logic**: Implement retry mechanism for failed webhook calls
3. **Webhook Authentication**: Add authentication headers if needed
4. **Data Validation**: Validate data before sending to webhook
5. **Webhook Logs**: Store webhook call history in database
