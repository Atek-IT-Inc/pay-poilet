# SuperAdmin Deployment Script (PowerShell)
# This script deploys all SuperAdmin improvements including Edge Functions and database migrations

$ErrorActionPreference = "Stop"

Write-Host "🚀 Starting SuperAdmin Deployment..." -ForegroundColor Cyan
Write-Host ""

# Step 1: Set Supabase Secrets
Write-Host "Step 1: Setting Supabase Secrets..." -ForegroundColor Yellow
Write-Host "⚠️  IMPORTANT: Gmail app password will be set WITHOUT spaces" -ForegroundColor Yellow
Write-Host ""

supabase secrets set SMTP_HOST="smtp.gmail.com"
supabase secrets set SMTP_PORT="587"
supabase secrets set SMTP_USER="tech.atekdev@gmail.com"
supabase secrets set SMTP_PASS="olkxbsxewleymboi"
supabase secrets set FROM_EMAIL="tech.atekdev@gmail.com"
supabase secrets set FROM_NAME="Paypilot Admin"

Write-Host "✅ Secrets set successfully" -ForegroundColor Green
Write-Host ""

# Step 2: Apply Database Migration
Write-Host "Step 2: Applying Database Migration..." -ForegroundColor Yellow
Write-Host "Creating renewal_reminders table..."
Write-Host ""

supabase db push

Write-Host "✅ Database migration applied" -ForegroundColor Green
Write-Host ""

# Step 3: Deploy Edge Functions
Write-Host "Step 3: Deploying Edge Functions..." -ForegroundColor Yellow
Write-Host ""

Write-Host "Deploying mailer-send function..."
supabase functions deploy mailer-send

Write-Host ""
Write-Host "Deploying send-renewal-reminders function..."
supabase functions deploy send-renewal-reminders

Write-Host ""
Write-Host "✅ Edge Functions deployed" -ForegroundColor Green
Write-Host ""

# Step 4: Verify Deployment
Write-Host "Step 4: Verifying Deployment..." -ForegroundColor Yellow
Write-Host ""

Write-Host "Listing deployed functions:"
supabase functions list

Write-Host ""
Write-Host "Listing secrets:"
supabase secrets list

Write-Host ""
Write-Host "✅ Deployment verification complete" -ForegroundColor Green
Write-Host ""

# Step 5: Test Email Sending
Write-Host "Step 5: Testing Email Functionality..." -ForegroundColor Yellow
Write-Host ""
Write-Host "To test email sending, run:"
Write-Host ""
Write-Host 'curl -X POST "https://<PROJECT-REF>.supabase.co/functions/v1/mailer-send" \' -ForegroundColor Cyan
Write-Host '  -H "Content-Type: application/json" \' -ForegroundColor Cyan
Write-Host '  -d ''{"to":"test@example.com","subject":"Test","text":"Hello"}''' -ForegroundColor Cyan
Write-Host ""

# Step 6: Setup Cron Job Instructions
Write-Host "Step 6: Setup Cron Job (Manual)" -ForegroundColor Yellow
Write-Host ""
Write-Host "To setup automated renewal reminders, run this SQL in Supabase Dashboard:"
Write-Host ""
Write-Host "SELECT cron.schedule(" -ForegroundColor Cyan
Write-Host "  'send-renewal-reminders-daily'," -ForegroundColor Cyan
Write-Host "  '0 9 * * *'," -ForegroundColor Cyan
Write-Host "  `$`$" -ForegroundColor Cyan
Write-Host "  SELECT net.http_post(" -ForegroundColor Cyan
Write-Host "    url:='https://<PROJECT-REF>.supabase.co/functions/v1/send-renewal-reminders'," -ForegroundColor Cyan
Write-Host "    headers:='{`"Authorization`": `"Bearer <SERVICE-ROLE-KEY>`"}'::jsonb" -ForegroundColor Cyan
Write-Host "  );" -ForegroundColor Cyan
Write-Host "  `$`$" -ForegroundColor Cyan
Write-Host ");" -ForegroundColor Cyan
Write-Host ""

# Final Summary
Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "🎉 Deployment Complete!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "✅ Completed Tasks:"
Write-Host "  - Supabase secrets configured"
Write-Host "  - Database migration applied (renewal_reminders table)"
Write-Host "  - mailer-send Edge Function deployed"
Write-Host "  - send-renewal-reminders Edge Function deployed"
Write-Host ""
Write-Host "📋 Next Steps:"
Write-Host "  1. Test email sending with the curl command above"
Write-Host "  2. Setup cron job in Supabase Dashboard (SQL above)"
Write-Host "  3. Test the Projects page (Eye icon for view-only)"
Write-Host "  4. Verify plan tiers display correctly"
Write-Host "  5. Test invoice email sending from Invoicing page"
Write-Host ""
Write-Host "📚 Documentation:"
Write-Host "  - See IMPLEMENTATION_SUMMARY.md for full details"
Write-Host "  - Check browser console for plan_tier_id debug logs"
Write-Host ""
Write-Host "Happy deploying! 🚀" -ForegroundColor Green

