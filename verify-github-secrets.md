# Verify GitHub Secrets Configuration

## Required Secrets

Your GitHub Actions workflows require the following secrets to be configured:

### 1. SUPABASE_URL
- **Description:** Your Supabase project URL
- **Format:** `https://your-project-ref.supabase.co`
- **Where to find:** Supabase Dashboard → Project Settings → API → Project URL

### 2. SUPABASE_ANON_KEY
- **Description:** Your Supabase anonymous (public) key
- **Format:** Long JWT token starting with `eyJ...`
- **Where to find:** Supabase Dashboard → Project Settings → API → Project API keys → `anon` `public`

### 3. SUPABASE_SERVICE_ROLE_KEY (Optional but recommended)
- **Description:** Your Supabase service role key (for admin operations)
- **Format:** Long JWT token starting with `eyJ...`
- **Where to find:** Supabase Dashboard → Project Settings → API → Project API keys → `service_role` `secret`
- **⚠️ WARNING:** Keep this secret! Never expose it in client-side code.

### 4. FRONTEND_URL (Optional)
- **Description:** Your frontend application URL
- **Format:** `https://your-app.com` or `http://localhost:5173` for development
- **Used by:** Email templates and redirects

### 5. SLACK_WEBHOOK_URL (Optional)
- **Description:** Slack webhook URL for notifications
- **Format:** `https://hooks.slack.com/services/...`
- **Used by:** Enhanced subscription automation for critical alerts

## How to Set GitHub Secrets

1. Go to your GitHub repository: https://github.com/AminaHanna/atek-paypal
2. Click on **Settings** tab
3. In the left sidebar, click **Secrets and variables** → **Actions**
4. Click **New repository secret**
5. Enter the secret name (e.g., `SUPABASE_URL`)
6. Enter the secret value
7. Click **Add secret**
8. Repeat for all required secrets

## Verify Secrets Are Set

You can verify secrets are configured (but not see their values) by:

1. Go to: https://github.com/AminaHanna/atek-paypal/settings/secrets/actions
2. You should see all the secrets listed

## Test the Configuration

After setting the secrets, test by manually running a workflow:

1. Go to: https://github.com/AminaHanna/atek-paypal/actions
2. Select "Update FX Rates Daily" workflow
3. Click "Run workflow" button
4. Click the green "Run workflow" button in the dropdown
5. Wait for the workflow to complete
6. Check the logs to ensure it runs successfully

## Current Supabase Project

Based on the deployment logs, you're using:
- **Project Reference:** `jwqxbevszjlbistvrejv`
- **Project Name:** rahulpradeepan77@gmail.com's Project
- **Region:** South Asia (Mumbai)

Your Supabase URL should be:
```
https://jwqxbevszjlbistvrejv.supabase.co
```

## Quick Test Commands

### Test Edge Function Directly
```bash
# Replace with your actual values
SUPABASE_URL="https://jwqxbevszjlbistvrejv.supabase.co"
SUPABASE_ANON_KEY="your-anon-key-here"

# Test update-fx-rates function
curl -X POST "$SUPABASE_URL/functions/v1/update-fx-rates" \
  -H "Authorization: Bearer $SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json"

# Test subscription-reminder-job function
curl -X POST "$SUPABASE_URL/functions/v1/subscription-reminder-job" \
  -H "Authorization: Bearer $SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json"

# Test uscis-automation-update function
curl -X POST "$SUPABASE_URL/functions/v1/uscis-automation-update" \
  -H "Authorization: Bearer $SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json"
```

### Expected Response
```json
{
  "success": true,
  "message": "...",
  "data": { ... }
}
```

## Troubleshooting

### Error: "Your account does not have the necessary privileges"
- This means you're trying to deploy with an account that doesn't have access
- Make sure you're logged in with the correct Supabase account
- The edge functions are already deployed, so you don't need to redeploy

### Error: "Unauthorized" or 401
- Check that your `SUPABASE_ANON_KEY` is correct
- Verify the key is from the same project as `SUPABASE_URL`

### Error: "Function not found" or 404
- The edge function might not be deployed
- Check deployed functions: `npx supabase functions list`
- Deploy if needed: `npx supabase functions deploy <function-name> --project-ref jwqxbevszjlbistvrejv`

### Workflow fails with exit code 3
- This was the original issue - now fixed!
- If it still happens, check the workflow logs for the actual error message
- The fix improved error reporting, so you should see the actual HTTP status and response

## Next Steps

1. ✅ Set all required GitHub secrets
2. ✅ Test one workflow manually
3. ✅ Monitor scheduled workflow runs
4. ✅ Check Supabase function logs if issues occur
5. ✅ Set up Slack notifications (optional)

## Support

If you encounter issues:
1. Check the workflow logs in GitHub Actions
2. Check the Supabase function logs in Supabase Dashboard
3. Verify all secrets are set correctly
4. Test the edge functions directly using curl commands above

