# GitHub Secrets Setup - Quick Reference

## 🔐 Required Secrets

Configure these secrets in your GitHub repository to fix the failing workflows.

### How to Add Secrets

1. Go to your GitHub repository: `https://github.com/YOUR_USERNAME/YOUR_REPO`
2. Click **Settings** (top menu)
3. Click **Secrets and variables** → **Actions** (left sidebar)
4. Click **New repository secret** (green button)
5. Enter the secret name and value
6. Click **Add secret**

---

## 📝 Secrets to Configure

### 1. SUPABASE_URL ⭐ REQUIRED

**Value**: Your Supabase project URL

**Where to find**:
1. Go to [Supabase Dashboard](https://app.supabase.com)
2. Select your project
3. Click **Project Settings** (gear icon)
4. Click **API**
5. Copy the **Project URL**

**Example**: `https://abcdefghijklmnop.supabase.co`

---

### 2. SUPABASE_ANON_KEY ⭐ REQUIRED

**Value**: Your Supabase anonymous (public) key

**Where to find**:
1. Go to [Supabase Dashboard](https://app.supabase.com)
2. Select your project
3. Click **Project Settings** (gear icon)
4. Click **API**
5. Copy the **anon public** key

**Example**: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...`

---

### 3. SUPABASE_SERVICE_ROLE_KEY ⭐ REQUIRED ⚠️ KEEP SECRET!

**Value**: Your Supabase service role key (admin key)

**Where to find**:
1. Go to [Supabase Dashboard](https://app.supabase.com)
2. Select your project
3. Click **Project Settings** (gear icon)
4. Click **API**
5. Copy the **service_role secret** key
6. ⚠️ **NEVER commit this to your code or share publicly!**

**Example**: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...`

---

### 4. FRONTEND_URL (Optional but Recommended)

**Value**: Your frontend application URL

**Where to find**: This is your deployed application URL

**Examples**:
- Production: `https://paypilot.com`
- Staging: `https://staging.paypilot.com`
- Development: `https://dev.paypilot.com`

---

### 5. SLACK_WEBHOOK_URL (Optional)

**Value**: Slack webhook URL for notifications

**Where to find**:
1. Go to your Slack workspace
2. Click **Apps** → **Manage**
3. Search for **Incoming Webhooks**
4. Click **Add to Slack**
5. Select a channel
6. Copy the **Webhook URL**

**Example**: `https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXX`

**Note**: If you don't configure this, Slack notifications will be skipped (workflows will still work).

---

### 6. EMAIL_SERVICE_API_KEY (Optional)

**Value**: API key for your email service provider

**Where to find**: Depends on your email service provider (SendGrid, AWS SES, etc.)

**Note**: If you don't configure this, email notifications may not work.

---

## ✅ Verification Checklist

After adding all secrets, verify:

- [ ] `SUPABASE_URL` is set
- [ ] `SUPABASE_ANON_KEY` is set
- [ ] `SUPABASE_SERVICE_ROLE_KEY` is set
- [ ] `FRONTEND_URL` is set (optional)
- [ ] `SLACK_WEBHOOK_URL` is set (optional)
- [ ] `EMAIL_SERVICE_API_KEY` is set (optional)

---

## 🧪 Test Your Configuration

After adding secrets, test a workflow:

1. Go to **Actions** tab in your GitHub repository
2. Select **Enhanced Subscription Management Automation**
3. Click **Run workflow**
4. Select **job_type**: `health_check`
5. Check **test_mode**: `true`
6. Click **Run workflow**
7. Wait for completion and check logs

---

## 🔍 Troubleshooting

### "Secret not found" error

**Solution**: Make sure the secret name is exactly as shown (case-sensitive)

### "Invalid credentials" error

**Solution**: 
1. Verify you copied the correct key from Supabase
2. Make sure there are no extra spaces or newlines
3. Try regenerating the key in Supabase and updating the secret

### Workflow still fails after adding secrets

**Solution**:
1. Check Edge Functions are deployed: `supabase functions list`
2. Check Supabase Edge Function logs for errors
3. Verify database migrations are applied: `supabase db push`
4. See GITHUB_ACTIONS_DEPLOYMENT_GUIDE.md for detailed troubleshooting

---

## 📋 Quick Copy Template

Use this template to keep track of your secrets:

```
SUPABASE_URL=https://________________.supabase.co
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
FRONTEND_URL=https://________________
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/________________
EMAIL_SERVICE_API_KEY=________________
```

⚠️ **IMPORTANT**: Store this template securely (password manager, encrypted file). Never commit to Git!

---

## 🎯 Priority Order

If you're setting up secrets for the first time, configure in this order:

1. **SUPABASE_URL** (Required - nothing works without this)
2. **SUPABASE_SERVICE_ROLE_KEY** (Required - most functions need admin access)
3. **SUPABASE_ANON_KEY** (Required - some functions use this)
4. **FRONTEND_URL** (Recommended - needed for links in emails)
5. **SLACK_WEBHOOK_URL** (Optional - for notifications)
6. **EMAIL_SERVICE_API_KEY** (Optional - for email features)

---

## 📚 Additional Resources

- [GitHub Secrets Documentation](https://docs.github.com/en/actions/security-guides/encrypted-secrets)
- [Supabase API Settings](https://supabase.com/docs/guides/api)
- [Slack Incoming Webhooks](https://api.slack.com/messaging/webhooks)

---

## ✨ Success!

Once all required secrets are configured:

✅ GitHub Actions workflows will run successfully  
✅ Automated subscription management will work  
✅ FX rates will update daily  
✅ USCIS case statuses will update daily  
✅ Metrics and analytics will be calculated  

---

**Need help?** See GITHUB_ACTIONS_DEPLOYMENT_GUIDE.md for complete deployment instructions.

