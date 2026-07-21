# =====================================================
# Deploy SuperAdmin Edge Functions
# =====================================================
# This script deploys the mailer-send and send-renewal-reminders Edge Functions
# Run this in PowerShell from the project root directory
# =====================================================

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "SuperAdmin Edge Functions Deployment" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Check if Supabase CLI is installed
Write-Host "Checking Supabase CLI..." -ForegroundColor Yellow
$supabaseVersion = supabase --version 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Supabase CLI is not installed!" -ForegroundColor Red
    Write-Host "Install it from: https://supabase.com/docs/guides/cli" -ForegroundColor Yellow
    exit 1
}
Write-Host "✓ Supabase CLI found: $supabaseVersion" -ForegroundColor Green
Write-Host ""

# Step 1: Set Supabase Secrets
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Step 1: Setting Supabase Secrets" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "Setting SMTP_HOST..." -ForegroundColor Yellow
supabase secrets set SMTP_HOST="smtp.gmail.com"

Write-Host "Setting SMTP_PORT..." -ForegroundColor Yellow
supabase secrets set SMTP_PORT="587"

Write-Host "Setting SMTP_USER..." -ForegroundColor Yellow
supabase secrets set SMTP_USER="tech.atekdev@gmail.com"

Write-Host "Setting SMTP_PASS..." -ForegroundColor Yellow
supabase secrets set SMTP_PASS="olkxbsxewleymboi"

Write-Host "Setting FROM_EMAIL..." -ForegroundColor Yellow
supabase secrets set FROM_EMAIL="tech.atekdev@gmail.com"

Write-Host "Setting FROM_NAME..." -ForegroundColor Yellow
supabase secrets set FROM_NAME="Paypilot Admin"

Write-Host ""
Write-Host "✓ All secrets set successfully!" -ForegroundColor Green
Write-Host ""

# Step 2: Deploy mailer-send Edge Function
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Step 2: Deploying mailer-send Function" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "Deploying mailer-send..." -ForegroundColor Yellow
supabase functions deploy mailer-send

if ($LASTEXITCODE -eq 0) {
    Write-Host "✓ mailer-send deployed successfully!" -ForegroundColor Green
} else {
    Write-Host "✗ Failed to deploy mailer-send" -ForegroundColor Red
    exit 1
}
Write-Host ""

# Step 3: Deploy send-renewal-reminders Edge Function
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Step 3: Deploying send-renewal-reminders Function" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "Deploying send-renewal-reminders..." -ForegroundColor Yellow
supabase functions deploy send-renewal-reminders

if ($LASTEXITCODE -eq 0) {
    Write-Host "✓ send-renewal-reminders deployed successfully!" -ForegroundColor Green
} else {
    Write-Host "✗ Failed to deploy send-renewal-reminders" -ForegroundColor Red
    exit 1
}
Write-Host ""

# Step 4: Verify Deployment
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Step 4: Verifying Deployment" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "Listing deployed functions..." -ForegroundColor Yellow
supabase functions list

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Deployment Complete!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "Next Steps:" -ForegroundColor Yellow
Write-Host "1. Test invoice email sending in the app" -ForegroundColor White
Write-Host "2. Create test projects using create_test_projects.sql" -ForegroundColor White
Write-Host "3. Test renewal reminders by invoking the function" -ForegroundColor White
Write-Host ""

Write-Host "To test mailer-send function:" -ForegroundColor Yellow
Write-Host 'supabase functions invoke mailer-send --body ''{"to":"test@example.com","subject":"Test","text":"Hello"}''' -ForegroundColor Cyan
Write-Host ""

Write-Host "To test renewal reminders:" -ForegroundColor Yellow
Write-Host "supabase functions invoke send-renewal-reminders" -ForegroundColor Cyan
Write-Host ""

Write-Host "For more details, see SUPERADMIN_TESTING_GUIDE.md" -ForegroundColor Yellow
Write-Host ""

