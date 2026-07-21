# 🚨 URGENT: Fix GitHub Actions Workflows - Step by Step

## The Problem

All your GitHub Actions workflows are failing because:
1. ❌ GitHub Secrets are not configured
2. ❌ Edge Functions are not deployed to Supabase

## ✅ SOLUTION (Follow These Steps Exactly)

---

## STEP 1: Configure GitHub Secrets (MOST IMPORTANT - DO THIS FIRST!)

### 1.1 Get Your Supabase Credentials

1. Go to https://app.supabase.com
2. Select your PayPilot project
3. Click the **Settings** icon (⚙️) in the left sidebar
4. Click **API** in the settings menu
5. You'll see three important values:

   - **Project URL** (looks like: `https://xxxxx.supabase.co`)
   - **anon public** key (long string starting with `eyJ...`)
   - **service_role secret** key (long string starting with `eyJ...`)

6. **COPY THESE THREE VALUES** - you'll need them in the next step

### 1.2 Add Secrets to GitHub

1. Go to your GitHub repository: https://github.com/AminaHanna/atek_paypilot
2. Click **Settings** (top menu bar)
3. In the left sidebar, click **Secrets and variables** → **Actions**
4. Click the green **New repository secret** button

#### Add Secret #1: SUPABASE_URL
- Name: `SUPABASE_URL`
- Value: Paste your **Project URL** from Supabase (e.g., `https://xxxxx.supabase.co`)
- Click **Add secret**

#### Add Secret #2: SUPABASE_ANON_KEY
- Click **New repository secret** again
- Name: `SUPABASE_ANON_KEY`
- Value: Paste your **anon public** key from Supabase
- Click **Add secret**

#### Add Secret #3: SUPABASE_SERVICE_ROLE_KEY
- Click **New repository secret** again
- Name: `SUPABASE_SERVICE_ROLE_KEY`
- Value: Paste your **service_role secret** key from Supabase
- Click **Add secret**

#### Add Secret #4: FRONTEND_URL (Optional but recommended)
- Click **New repository secret** again
- Name: `FRONTEND_URL`
- Value: Your frontend URL (e.g., `https://paypilot.com` or your Vercel/Netlify URL)
- Click **Add secret**

### ✅ Verify Secrets Are Added

You should now see 3-4 secrets listed:
- ✅ SUPABASE_URL
- ✅ SUPABASE_ANON_KEY
- ✅ SUPABASE_SERVICE_ROLE_KEY
- ✅ FRONTEND_URL (optional)

---

## STEP 2: Deploy Edge Functions to Supabase

Since you don't have Supabase CLI installed, we'll deploy through the Supabase Dashboard.

### Option A: Deploy via Supabase Dashboard (Easiest)

1. Go to https://app.supabase.com
2. Select your PayPilot project
3. Click **Edge Functions** in the left sidebar
4. Click **Deploy a new function**

You need to deploy these 8 functions:

#### Function 1: calculate-subscription-metrics
1. Click **Deploy a new function**
2. Name: `calculate-subscription-metrics`
3. Copy the code from: `supabase/functions/calculate-subscription-metrics/index.ts`
4. Paste into the editor
5. Click **Deploy**

#### Function 2: refresh-subscription-analytics
1. Click **Deploy a new function**
2. Name: `refresh-subscription-analytics`
3. Copy the code from: `supabase/functions/refresh-subscription-analytics/index.ts`
4. Paste into the editor
5. Click **Deploy**

#### Functions 3-8: Deploy these existing functions
- `subscription-expiry-enforcement`
- `subscription-reminder-job`
- `enhanced-subscription-expiry`
- `enhanced-subscription-reminder`
- `update-fx-rates`
- `uscis-automation-update`

For each function:
1. Click **Deploy a new function**
2. Name: [function name]
3. Copy code from: `supabase/functions/[function-name]/index.ts`
4. Paste into editor
5. Click **Deploy**

### Option B: Install Supabase CLI and Deploy (Faster if you can install)

#### Install Supabase CLI via Scoop (Windows)

```powershell
# Install Scoop if you don't have it
Set-ExecutionPolicy RemoteSigned -Scope CurrentUser
irm get.scoop.sh | iex

# Install Supabase CLI
scoop bucket add supabase https://github.com/supabase/scoop-bucket.git
scoop install supabase
```

#### Then Deploy All Functions

```powershell
# Login to Supabase
supabase login

# Link to your project
supabase link --project-ref YOUR_PROJECT_REF

# Deploy all functions
supabase functions deploy calculate-subscription-metrics
supabase functions deploy refresh-subscription-analytics
supabase functions deploy subscription-expiry-enforcement
supabase functions deploy subscription-reminder-job
supabase functions deploy enhanced-subscription-expiry
supabase functions deploy enhanced-subscription-reminder
supabase functions deploy update-fx-rates
supabase functions deploy uscis-automation-update
```

---

## STEP 3: Test the Workflows

### 3.1 Test Enhanced Subscription Automation

1. Go to your GitHub repository
2. Click **Actions** tab
3. Click **Enhanced Subscription Management Automation**
4. Click **Run workflow** (right side)
5. Select:
   - **job_type**: `health_check`
   - **test_mode**: ✅ (checked)
6. Click **Run workflow**
7. Wait 30 seconds and refresh the page
8. The workflow should show a ✅ green checkmark

### 3.2 Test Other Workflows

Once the first test passes, test these:

1. **Update FX Rates Daily**
   - Click the workflow
   - Click **Run workflow**
   - Should complete successfully

2. **USCIS Case Status Automation Update**
   - Click the workflow
   - Click **Run workflow**
   - Should complete successfully

---

## 🎯 Expected Results

### BEFORE (Current State)
```
❌ All workflows failing with exit code 3
❌ Red X marks on all workflows
```

### AFTER (Fixed State)
```
✅ All workflows showing green checkmarks
✅ No exit code 3 errors
✅ Workflows running successfully
```

---

## 🔍 Troubleshooting

### If workflows still fail after Step 1:

**Check 1: Verify Secrets**
- Go to GitHub → Settings → Secrets and variables → Actions
- Make sure all 3 required secrets are there
- Secret names must be EXACTLY as shown (case-sensitive)

**Check 2: Check Secret Values**
- Make sure you copied the FULL key (no spaces, no line breaks)
- The keys are very long (hundreds of characters)
- If unsure, delete the secret and re-add it

**Check 3: Check Supabase Dashboard**
- Go to Supabase Dashboard → Edge Functions
- Make sure the functions are deployed
- Click on a function and check the logs for errors

### If you see "Function not found" error:

This means the Edge Function is not deployed. Go back to Step 2 and deploy the missing function.

### If you see "Authorization failed" error:

This means the `SUPABASE_SERVICE_ROLE_KEY` is wrong. Go back to Step 1.2 and re-add it.

---

## ⚡ Quick Checklist

- [ ] Step 1.1: Got Supabase credentials (URL, anon key, service role key)
- [ ] Step 1.2: Added SUPABASE_URL to GitHub Secrets
- [ ] Step 1.2: Added SUPABASE_ANON_KEY to GitHub Secrets
- [ ] Step 1.2: Added SUPABASE_SERVICE_ROLE_KEY to GitHub Secrets
- [ ] Step 1.2: Added FRONTEND_URL to GitHub Secrets (optional)
- [ ] Step 2: Deployed calculate-subscription-metrics function
- [ ] Step 2: Deployed refresh-subscription-analytics function
- [ ] Step 2: Deployed all other 6 functions
- [ ] Step 3: Tested Enhanced Subscription Automation workflow
- [ ] Step 3: Verified workflow shows green checkmark

---

## 🆘 Still Having Issues?

If you've followed all steps and it's still not working:

1. **Check GitHub Actions logs**:
   - Go to Actions → Click on failed workflow → Click on the job → Read the error message

2. **Check Supabase Edge Function logs**:
   - Supabase Dashboard → Edge Functions → Click function → Logs tab

3. **Common issues**:
   - Secret names have typos (must be exact)
   - Secret values have extra spaces or line breaks
   - Functions not deployed to Supabase
   - Wrong Supabase project selected

---

## ✨ Success Indicators

When everything is working:

✅ GitHub Actions tab shows green checkmarks  
✅ No "exit code 3" errors  
✅ Workflows complete in 1-2 minutes  
✅ Supabase Edge Function logs show successful executions  
✅ No error notifications  

---

**PRIORITY**: Do Step 1 first! Without GitHub Secrets, nothing will work.

**TIME REQUIRED**: 
- Step 1: 5 minutes
- Step 2: 10-20 minutes (depending on method)
- Step 3: 2 minutes

**TOTAL**: ~20-30 minutes

