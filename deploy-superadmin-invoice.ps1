# PowerShell script to deploy SuperAdmin Invoice Email Edge Function

Write-Host "🚀 Deploying SuperAdmin Invoice Email Edge Function..." -ForegroundColor Cyan
Write-Host ""

# Check if Supabase CLI is installed
try {
    $supabaseVersion = supabase --version 2>&1
    Write-Host "✅ Supabase CLI found: $supabaseVersion" -ForegroundColor Green
} catch {
    Write-Host "❌ Supabase CLI not found. Please install it first:" -ForegroundColor Red
    Write-Host "   npm install -g supabase" -ForegroundColor Yellow
    exit 1
}

Write-Host ""
Write-Host "📦 Deploying send-superadmin-invoice Edge Function..." -ForegroundColor Cyan
Write-Host ""

supabase functions deploy send-superadmin-invoice

if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "✅ Edge Function deployed successfully!" -ForegroundColor Green
    Write-Host ""
    Write-Host "📋 Next Steps:" -ForegroundColor Cyan
    Write-Host "1. Ensure Super Admin SMTP configuration is set up in the database" -ForegroundColor White
    Write-Host "   - Navigate to SuperAdmin → Settings → SMTP Configuration" -ForegroundColor Gray
    Write-Host "   - Configure Gmail SMTP settings" -ForegroundColor Gray
    Write-Host ""
    Write-Host "2. Test the invoice email sending:" -ForegroundColor White
    Write-Host "   - Navigate to SuperAdmin → Invoicing" -ForegroundColor Gray
    Write-Host "   - Select a project and generate an invoice" -ForegroundColor Gray
    Write-Host "   - Click 'Send Email' to test" -ForegroundColor Gray
    Write-Host ""
    Write-Host "3. Monitor function logs in Supabase Dashboard:" -ForegroundColor White
    Write-Host "   Edge Functions → send-superadmin-invoice → Logs" -ForegroundColor Gray
    Write-Host ""
    Write-Host "🎉 Deployment complete!" -ForegroundColor Green
} else {
    Write-Host ""
    Write-Host "❌ Deployment failed!" -ForegroundColor Red
    Write-Host "Please check the error messages above." -ForegroundColor Yellow
    exit 1
}

