#!/bin/bash

# SuperAdmin Deployment Script
# This script deploys all SuperAdmin improvements including Edge Functions and database migrations

set -e  # Exit on error

echo "🚀 Starting SuperAdmin Deployment..."
echo ""

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Step 1: Set Supabase Secrets
echo -e "${YELLOW}Step 1: Setting Supabase Secrets...${NC}"
echo "⚠️  IMPORTANT: Gmail app password will be set WITHOUT spaces"
echo ""

supabase secrets set SMTP_HOST="smtp.gmail.com"
supabase secrets set SMTP_PORT="587"
supabase secrets set SMTP_USER="tech.atekdev@gmail.com"
supabase secrets set SMTP_PASS="olkxbsxewleymboi"
supabase secrets set FROM_EMAIL="tech.atekdev@gmail.com"
supabase secrets set FROM_NAME="Paypilot Admin"

echo -e "${GREEN}✅ Secrets set successfully${NC}"
echo ""

# Step 2: Apply Database Migration
echo -e "${YELLOW}Step 2: Applying Database Migration...${NC}"
echo "Creating renewal_reminders table..."
echo ""

supabase db push

echo -e "${GREEN}✅ Database migration applied${NC}"
echo ""

# Step 3: Deploy Edge Functions
echo -e "${YELLOW}Step 3: Deploying Edge Functions...${NC}"
echo ""

echo "Deploying mailer-send function..."
supabase functions deploy mailer-send

echo ""
echo "Deploying send-renewal-reminders function..."
supabase functions deploy send-renewal-reminders

echo ""
echo -e "${GREEN}✅ Edge Functions deployed${NC}"
echo ""

# Step 4: Verify Deployment
echo -e "${YELLOW}Step 4: Verifying Deployment...${NC}"
echo ""

echo "Listing deployed functions:"
supabase functions list

echo ""
echo "Listing secrets:"
supabase secrets list

echo ""
echo -e "${GREEN}✅ Deployment verification complete${NC}"
echo ""

# Step 5: Test Email Sending
echo -e "${YELLOW}Step 5: Testing Email Functionality...${NC}"
echo ""
echo "To test email sending, run:"
echo ""
echo "curl -X POST \"https://<PROJECT-REF>.supabase.co/functions/v1/mailer-send\" \\"
echo "  -H \"Content-Type: application/json\" \\"
echo "  -d '{\"to\":\"test@example.com\",\"subject\":\"Test\",\"text\":\"Hello\"}'"
echo ""

# Step 6: Setup Cron Job Instructions
echo -e "${YELLOW}Step 6: Setup Cron Job (Manual)${NC}"
echo ""
echo "To setup automated renewal reminders, run this SQL in Supabase Dashboard:"
echo ""
echo "SELECT cron.schedule("
echo "  'send-renewal-reminders-daily',"
echo "  '0 9 * * *',"
echo "  \$\$"
echo "  SELECT net.http_post("
echo "    url:='https://<PROJECT-REF>.supabase.co/functions/v1/send-renewal-reminders',"
echo "    headers:='{\"Authorization\": \"Bearer <SERVICE-ROLE-KEY>\"}'::jsonb"
echo "  );"
echo "  \$\$"
echo ");"
echo ""

# Final Summary
echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}🎉 Deployment Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo "✅ Completed Tasks:"
echo "  - Supabase secrets configured"
echo "  - Database migration applied (renewal_reminders table)"
echo "  - mailer-send Edge Function deployed"
echo "  - send-renewal-reminders Edge Function deployed"
echo ""
echo "📋 Next Steps:"
echo "  1. Test email sending with the curl command above"
echo "  2. Setup cron job in Supabase Dashboard (SQL above)"
echo "  3. Test the Projects page (Eye icon for view-only)"
echo "  4. Verify plan tiers display correctly"
echo "  5. Test invoice email sending from Invoicing page"
echo ""
echo "📚 Documentation:"
echo "  - See IMPLEMENTATION_SUMMARY.md for full details"
echo "  - Check browser console for plan_tier_id debug logs"
echo ""
echo -e "${GREEN}Happy deploying! 🚀${NC}"

