# =====================================================
# Deploy ALL Edge Functions to Supabase
# =====================================================
# This script deploys all 23 Edge Functions to Supabase
# Run this in PowerShell from the atek-paypal directory
# =====================================================

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "PayPilot - Deploy ALL Edge Functions" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Check if Supabase CLI is installed
Write-Host "Checking Supabase CLI..." -ForegroundColor Yellow
try {
    $supabaseVersion = npx supabase --version 2>&1
    Write-Host "[OK] Supabase CLI found: $supabaseVersion" -ForegroundColor Green
} catch {
    Write-Host "[FAIL] Supabase CLI not found!" -ForegroundColor Red
    Write-Host ""
    Write-Host "Please install Supabase CLI first:" -ForegroundColor Yellow
    Write-Host "  npm install -g supabase" -ForegroundColor White
    Write-Host "  OR" -ForegroundColor White
    Write-Host "  scoop install supabase" -ForegroundColor White
    Write-Host ""
    exit 1
}
Write-Host ""

# Check if logged in to Supabase
Write-Host "Checking Supabase login status..." -ForegroundColor Yellow
try {
    $loginCheck = npx supabase projects list 2>&1
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[FAIL] Not logged in to Supabase!" -ForegroundColor Red
        Write-Host ""
        Write-Host "Please login first:" -ForegroundColor Yellow
        Write-Host "  npx supabase login" -ForegroundColor White
        Write-Host ""
        exit 1
    }
    Write-Host "[OK] Logged in to Supabase" -ForegroundColor Green
} catch {
    Write-Host "[FAIL] Error checking login status" -ForegroundColor Red
    exit 1
}
Write-Host ""

# List of all edge functions to deploy
$functions = @(
    "calculate-subscription-metrics",
    "enhanced-subscription-expiry",
    "enhanced-subscription-reminder",
    "generate-invoice",
    "invoice-reminder-1-day",
    "invoice-reminder-10-days",
    "invoice-reminder-overdue",
    "mailer-send",
    "payment-webhook-handler",
    "refresh-subscription-analytics",
    "send-invoice-email",
    "send-password-reset",
    "send-payment-email",
    "send-renewal-reminders",
    "send-superadmin-invoice",
    "send-superadmin-reminder",
    "subscription-api",
    "subscription-expiry-enforcement",
    "subscription-reminder-job",
    "test-super-admin-smtp",
    "update-fx-rates",
    "uscis-automation-update",
    "uscis-case-status"
)

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Deploying $($functions.Count) Edge Functions" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$successCount = 0
$failCount = 0
$failedFunctions = @()
$deploymentResults = @()

$totalFunctions = $functions.Count
$currentFunction = 0

foreach ($function in $functions) {
    $currentFunction++
    Write-Host "[$currentFunction/$totalFunctions] Deploying $function..." -ForegroundColor Yellow
    
    $startTime = Get-Date
    
    try {
        # Deploy the function with project reference
        $output = npx supabase functions deploy $function --project-ref jwqxbevszjlbistvrejv 2>&1

        if ($LASTEXITCODE -eq 0) {
            $duration = (Get-Date) - $startTime
            $durationSeconds = [math]::Round($duration.TotalSeconds, 1)
            Write-Host "  [OK] $function deployed successfully! ($durationSeconds sec)" -ForegroundColor Green
            $successCount++
            $deploymentResults += [PSCustomObject]@{
                Function = $function
                Status = "Success"
                Duration = $durationSeconds
            }
        } else {
            Write-Host "  [FAIL] Failed to deploy $function" -ForegroundColor Red
            Write-Host "  Error: $output" -ForegroundColor Red
            $failCount++
            $failedFunctions += $function
            $deploymentResults += [PSCustomObject]@{
                Function = $function
                Status = "Failed"
                Duration = "-"
            }
        }
    } catch {
        Write-Host "  [ERROR] Error deploying $function : $_" -ForegroundColor Red
        $failCount++
        $failedFunctions += $function
        $deploymentResults += [PSCustomObject]@{
            Function = $function
            Status = "Error"
            Duration = "-"
        }
    }
    
    Write-Host ""
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Deployment Summary" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Total Functions: $totalFunctions" -ForegroundColor White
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

# Display deployment results table
Write-Host "Deployment Results:" -ForegroundColor Cyan
Write-Host ""
$deploymentResults | Format-Table -AutoSize

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Verifying Deployment" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "Listing deployed functions..." -ForegroundColor Yellow
npx supabase functions list
Write-Host ""

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Next Steps" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

if ($successCount -eq $totalFunctions) {
    Write-Host "[SUCCESS] All $totalFunctions functions deployed successfully!" -ForegroundColor Green
    Write-Host ""
    Write-Host "Your edge functions are now live and ready to use!" -ForegroundColor Green
    Write-Host ""
    Write-Host "You can:" -ForegroundColor Yellow
    Write-Host "  1. Test functions in Supabase Dashboard - Edge Functions" -ForegroundColor White
    Write-Host "  2. View function logs for debugging" -ForegroundColor White
    Write-Host "  3. Configure GitHub Actions workflows" -ForegroundColor White
    Write-Host "  4. Set up cron jobs for scheduled functions" -ForegroundColor White
} else {
    Write-Host "[WARNING] $failCount function(s) failed to deploy" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "Please:" -ForegroundColor Yellow
    Write-Host "  1. Check the error messages above" -ForegroundColor White
    Write-Host "  2. Fix any issues in the function code" -ForegroundColor White
    Write-Host "  3. Re-run this script to deploy failed functions" -ForegroundColor White
    Write-Host ""
    Write-Host "To deploy only failed functions, run:" -ForegroundColor Yellow
    foreach ($failed in $failedFunctions) {
        Write-Host "  npx supabase functions deploy $failed" -ForegroundColor White
    }
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Useful Commands" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "List all functions:" -ForegroundColor Yellow
Write-Host "  npx supabase functions list" -ForegroundColor White
Write-Host ""
Write-Host "View function logs:" -ForegroundColor Yellow
Write-Host "  npx supabase functions logs <function-name>" -ForegroundColor White
Write-Host ""
Write-Host "Delete a function:" -ForegroundColor Yellow
Write-Host "  npx supabase functions delete <function-name>" -ForegroundColor White
Write-Host ""
Write-Host "Test a function locally:" -ForegroundColor Yellow
Write-Host "  npx supabase functions serve <function-name>" -ForegroundColor White
Write-Host ""

$completionTime = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
Write-Host "Deployment completed at $completionTime" -ForegroundColor Cyan
Write-Host ""

