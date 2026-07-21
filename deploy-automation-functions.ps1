# Deploy All Automation Edge Functions
# This script deploys all Edge Functions required for GitHub Actions automation

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "PayPilot Automation Functions Deployment" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$functions = @(
    "calculate-subscription-metrics",
    "refresh-subscription-analytics",
    "subscription-expiry-enforcement",
    "subscription-reminder-job",
    "enhanced-subscription-expiry",
    "enhanced-subscription-reminder",
    "update-fx-rates",
    "uscis-automation-update"
)

$successCount = 0
$failCount = 0
$failedFunctions = @()

foreach ($function in $functions) {
    Write-Host "Deploying $function..." -ForegroundColor Yellow
    
    try {
        supabase functions deploy $function
        
        if ($LASTEXITCODE -eq 0) {
            Write-Host "✓ $function deployed successfully!" -ForegroundColor Green
            $successCount++
        } else {
            Write-Host "✗ Failed to deploy $function" -ForegroundColor Red
            $failCount++
            $failedFunctions += $function
        }
    } catch {
        Write-Host "✗ Error deploying $function : $_" -ForegroundColor Red
        $failCount++
        $failedFunctions += $function
    }
    
    Write-Host ""
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Deployment Summary" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Total Functions: $($functions.Count)" -ForegroundColor White
Write-Host "Successful: $successCount" -ForegroundColor Green
Write-Host "Failed: $failCount" -ForegroundColor $(if ($failCount -gt 0) { "Red" } else { "Green" })
Write-Host ""

if ($failCount -gt 0) {
    Write-Host "Failed Functions:" -ForegroundColor Red
    foreach ($failed in $failedFunctions) {
        Write-Host "  - $failed" -ForegroundColor Red
    }
    Write-Host ""
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Next Steps" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "1. Verify deployment:" -ForegroundColor Yellow
Write-Host "   supabase functions list" -ForegroundColor White
Write-Host ""
Write-Host "2. Configure GitHub Secrets:" -ForegroundColor Yellow
Write-Host "   - SUPABASE_URL" -ForegroundColor White
Write-Host "   - SUPABASE_ANON_KEY" -ForegroundColor White
Write-Host "   - SUPABASE_SERVICE_ROLE_KEY" -ForegroundColor White
Write-Host "   - FRONTEND_URL" -ForegroundColor White
Write-Host ""
Write-Host "3. Test a workflow manually:" -ForegroundColor Yellow
Write-Host "   Go to GitHub Actions → Select workflow → Run workflow" -ForegroundColor White
Write-Host ""
Write-Host "4. Monitor execution:" -ForegroundColor Yellow
Write-Host "   Check GitHub Actions logs and Supabase Edge Function logs" -ForegroundColor White
Write-Host ""

if ($successCount -eq $functions.Count) {
    Write-Host "✅ All functions deployed successfully!" -ForegroundColor Green
    Write-Host "You can now configure GitHub Secrets and test the workflows." -ForegroundColor Green
} else {
    Write-Host "⚠️ Some functions failed to deploy. Please check the errors above." -ForegroundColor Yellow
    Write-Host "You may need to fix the issues and re-run this script." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "For detailed instructions, see GITHUB_ACTIONS_DEPLOYMENT_GUIDE.md" -ForegroundColor Cyan
Write-Host ""

