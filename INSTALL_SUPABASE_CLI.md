# 📦 Install Supabase CLI - Quick Guide

## Why You Need This

The Supabase CLI is required to deploy Edge Functions (serverless functions) to your Supabase project. Without it, email sending and renewal reminders won't work.

---

## ✅ Installation Options

### Option 1: Using Scoop (Recommended for Windows)

**Step 1: Install Scoop (if not already installed)**

Open PowerShell and run:

```powershell
Set-ExecutionPolicy RemoteSigned -Scope CurrentUser
irm get.scoop.sh | iex
```

**Step 2: Install Supabase CLI**

```powershell
scoop bucket add supabase https://github.com/supabase/scoop-bucket.git
scoop install supabase
```

**Step 3: Verify Installation**

```powershell
supabase --version
```

You should see something like: `supabase 1.x.x`

---

### Option 2: Using NPM

If you have Node.js installed:

```bash
npm install -g supabase
```

Verify:

```bash
supabase --version
```

---

### Option 3: Manual Download

1. Go to: https://github.com/supabase/cli/releases
2. Download the latest Windows release (`.exe` file)
3. Add the executable to your PATH
4. Verify: `supabase --version`

---

## 🚀 After Installation - Deploy Edge Functions

Once Supabase CLI is installed, run the deployment script:

```powershell
cd "c:\Users\csp\Desktop\Sathish\For Apps\App Files\atek"
.\deploy-edge-functions.ps1
```

This script will:
1. ✅ Set SMTP secrets for email sending
2. ✅ Deploy `mailer-send` Edge Function
3. ✅ Deploy `send-renewal-reminders` Edge Function
4. ✅ Verify deployment

---

## 🔐 Login to Supabase

The first time you run the deployment script, you'll be prompted to login:

```bash
supabase login
```

This will open a browser window. Login with your Supabase account credentials.

---

## 🔗 Link to Your Project

The script will automatically link to your project, but if needed, you can manually link:

```bash
supabase link --project-ref yppyiisuvytbblusvtoh
```

---

## ✅ Verify Deployment

After deployment, verify the functions are deployed:

```bash
supabase functions list
```

You should see:
- `mailer-send`
- `send-renewal-reminders`

---

## 🧪 Test Email Sending

After deployment, test the mailer function:

```bash
supabase functions invoke mailer-send --body '{"to":"your-email@example.com","subject":"Test Email","text":"This is a test email from PayPilot"}'
```

Check your inbox for the test email.

---

## 📝 Manual Deployment (Alternative)

If the script fails, you can deploy manually:

```bash
# 1. Login
supabase login

# 2. Link project
supabase link --project-ref yppyiisuvytbblusvtoh

# 3. Set secrets
supabase secrets set SMTP_HOST="smtp.gmail.com"
supabase secrets set SMTP_PORT="587"
supabase secrets set SMTP_USER="tech.atekdev@gmail.com"
supabase secrets set SMTP_PASS="olkxbsxewleymboi"
supabase secrets set FROM_EMAIL="tech.atekdev@gmail.com"
supabase secrets set FROM_NAME="Paypilot Admin"

# 4. Deploy functions
supabase functions deploy mailer-send
supabase functions deploy send-renewal-reminders

# 5. Verify
supabase functions list
```

---

## 🐛 Troubleshooting

### Error: "supabase is not recognized"

**Solution:** Restart PowerShell/Terminal after installation to refresh PATH.

### Error: "Failed to deploy function"

**Solution:** 
1. Check you're logged in: `supabase login`
2. Check you're linked: `supabase link --project-ref yppyiisuvytbblusvtoh`
3. Check internet connection

### Error: "Permission denied"

**Solution:** Run PowerShell as Administrator

### Error: "Secrets not set"

**Solution:** Manually set secrets using the commands above

---

## 📞 Need Help?

1. Check Supabase CLI docs: https://supabase.com/docs/guides/cli
2. Check deployment script output for errors
3. Check Supabase Dashboard → Edge Functions for deployment status
4. Check browser console (F12) for frontend errors

---

## ✅ Success Indicators

After successful deployment, you should see:

1. ✅ `supabase functions list` shows both functions
2. ✅ Supabase Dashboard → Edge Functions shows both functions
3. ✅ Email sending works from SuperAdmin → Invoicing
4. ✅ No "Failed to send a request to the Edge Function" errors

---

**Once installed, run `.\deploy-edge-functions.ps1` and you're done!**

