# ✅ Quick Fix Checklist - GitHub Actions Workflows

## 🎯 Goal: Fix all failing workflows in ~30 minutes

---

## PART 1: GitHub Secrets (5 minutes) ⭐ DO THIS FIRST!

### Get Supabase Credentials

- [ ] Go to https://app.supabase.com
- [ ] Select your PayPilot project
- [ ] Click Settings (⚙️) → API
- [ ] Copy **Project URL** → Save it somewhere
- [ ] Copy **anon public** key → Save it somewhere
- [ ] Copy **service_role secret** key → Save it somewhere

### Add to GitHub

- [ ] Go to https://github.com/AminaHanna/atek_paypilot
- [ ] Click **Settings** → **Secrets and variables** → **Actions**
- [ ] Click **New repository secret**
- [ ] Add `SUPABASE_URL` = [Your Project URL]
- [ ] Add `SUPABASE_ANON_KEY` = [Your anon public key]
- [ ] Add `SUPABASE_SERVICE_ROLE_KEY` = [Your service_role secret key]
- [ ] Add `FRONTEND_URL` = [Your frontend URL] (optional)

### Verify

- [ ] You see 3-4 secrets listed in GitHub

---

## PART 2: Deploy Edge Functions (10-20 minutes)

### Method 1: Via Supabase Dashboard (Easier)

For each function below:
1. Go to Supabase Dashboard → Edge Functions
2. Click "Deploy a new function"
3. Enter function name
4. Copy code from `supabase/functions/[name]/index.ts`
5. Paste and deploy

#### Deploy These Functions:

- [ ] `calculate-subscription-metrics` (NEW - code in your project)
- [ ] `refresh-subscription-analytics` (NEW - code in your project)
- [ ] `subscription-expiry-enforcement` (existing)
- [ ] `subscription-reminder-job` (existing)
- [ ] `enhanced-subscription-expiry` (existing)
- [ ] `enhanced-subscription-reminder` (existing)
- [ ] `update-fx-rates` (existing)
- [ ] `uscis-automation-update` (existing)

### Method 2: Via CLI (Faster if you can install)

- [ ] Install Scoop: `irm get.scoop.sh | iex`
- [ ] Install Supabase CLI: `scoop bucket add supabase https://github.com/supabase/scoop-bucket.git`
- [ ] Install: `scoop install supabase`
- [ ] Login: `supabase login`
- [ ] Link project: `supabase link --project-ref YOUR_PROJECT_REF`
- [ ] Deploy all: Run the commands in URGENT_FIX_GUIDE.md

---

## PART 3: Test Workflows (2 minutes)

### Test #1: Health Check

- [ ] Go to GitHub → Actions
- [ ] Click "Enhanced Subscription Management Automation"
- [ ] Click "Run workflow"
- [ ] Select job_type: `health_check`, test_mode: ✅
- [ ] Click "Run workflow"
- [ ] Wait 30 seconds, refresh
- [ ] Should show ✅ green checkmark

### Test #2: Other Workflows

- [ ] Test "Update FX Rates Daily" workflow
- [ ] Test "USCIS Case Status Automation Update" workflow
- [ ] All should show ✅ green checkmarks

---

## 🎉 Success Criteria

When you're done, you should see:

✅ All GitHub Secrets configured (3-4 secrets)  
✅ All Edge Functions deployed (8 functions)  
✅ Test workflow completed successfully  
✅ Green checkmarks in GitHub Actions  
✅ No "exit code 3" errors  

---

## 🚨 If Something Fails

### Workflow still shows exit code 3?

**Most likely cause**: GitHub Secrets not configured correctly

**Fix**:
1. Go to GitHub → Settings → Secrets and variables → Actions
2. Check all 3 secrets are there
3. Delete and re-add if unsure
4. Make sure no extra spaces in the values

### "Function not found" error?

**Most likely cause**: Edge Function not deployed

**Fix**:
1. Go to Supabase Dashboard → Edge Functions
2. Check if the function is listed
3. If not, deploy it (see Part 2)

### "Authorization failed" error?

**Most likely cause**: Wrong SUPABASE_SERVICE_ROLE_KEY

**Fix**:
1. Go to Supabase Dashboard → Settings → API
2. Copy the **service_role secret** key again
3. Go to GitHub → Settings → Secrets → SUPABASE_SERVICE_ROLE_KEY
4. Delete and re-add with correct value

---

## 📞 Need More Help?

See these files:
- **URGENT_FIX_GUIDE.md** - Detailed step-by-step instructions
- **GITHUB_SECRETS_SETUP.md** - How to find and add secrets
- **GITHUB_ACTIONS_DEPLOYMENT_GUIDE.md** - Complete troubleshooting guide

---

## ⏱️ Time Estimate

- Part 1 (Secrets): 5 minutes ⭐ MOST IMPORTANT
- Part 2 (Functions): 10-20 minutes
- Part 3 (Testing): 2 minutes

**Total**: ~20-30 minutes

---

**START HERE**: Part 1 - GitHub Secrets (without this, nothing will work!)

