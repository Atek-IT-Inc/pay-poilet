# SuperAdmin Troubleshooting Guide

## 🔴 **Current Issues & Solutions**

---

## **Issue 1: Email Sending Fails**

### **Error Message:**
```
FunctionsFetchError: Failed to send a request to the Edge Function
```

### **Root Cause:**
The `mailer-send` Edge Function is not deployed to Supabase.

### **Solution:**

#### **Quick Fix (5 minutes):**

1. **Open PowerShell in project root**
2. **Run deployment script:**
   ```powershell
   .\deploy-edge-functions.ps1
   ```
3. **Wait for deployment to complete**
4. **Test in the app**

#### **Manual Fix:**

```bash
# 1. Login to Supabase
supabase login

# 2. Link to your project
supabase link --project-ref yppyiisuvytbblusvtoh

# 3. Set secrets
supabase secrets set SMTP_HOST="smtp.gmail.com"
supabase secrets set SMTP_PORT="587"
supabase secrets set SMTP_USER="tech.atekdev@gmail.com"
supabase secrets set SMTP_PASS="olkxbsxewleymboi"
supabase secrets set FROM_EMAIL="tech.atekdev@gmail.com"
supabase secrets set FROM_NAME="Paypilot Admin"

# 4. Deploy function
supabase functions deploy mailer-send

# 5. Verify
supabase functions list
```

### **Verification:**

Test the function directly:

```bash
curl -X POST "https://yppyiisuvytbblusvtoh.supabase.co/functions/v1/mailer-send" \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"to":"test@example.com","subject":"Test","text":"Hello"}'
```

Expected response: `{"ok":true}`

---

## **Issue 2: Invoice Generation Fails**

### **Symptoms:**
- Button doesn't show loading state
- No success message
- Invoice data not generated

### **Solution:**
✅ **Already Fixed!** The code has been updated to:
- Show loading state
- Display success/error toasts
- Proper error handling

### **Test:**
1. Navigate to **SuperAdmin → Invoicing**
2. Select a project
3. Click **"Generate Invoice"**
4. You should see:
   - ✅ Loading spinner
   - ✅ Green success toast: "Invoice generated successfully!"

---

## **Issue 3: PDF Download Fails**

### **Possible Causes:**

#### **Cause 1: Invoice not generated**
**Solution:** Click "Generate Invoice" first, then "Download PDF"

#### **Cause 2: Browser blocking pop-ups**
**Solution:** Allow pop-ups for localhost:5173

#### **Cause 3: html2canvas error**
**Solution:** Check browser console for specific error

### **Debugging:**

1. **Open browser console (F12)**
2. **Click "Download PDF"**
3. **Look for errors**

Common errors:
- `Cannot read property 'current' of null` → Invoice not generated
- `Failed to execute 'toDataURL'` → Canvas rendering issue
- `SecurityError` → CORS issue with images

### **Solutions:**

**If invoice not generated:**
```
Click "Generate Invoice" button first
```

**If canvas rendering fails:**
```
Check that all images load correctly
Verify Tailwind CSS is loaded
```

**If CORS error:**
```
Make sure logo images are from same domain
Or use data URLs for images
```

---

## **Issue 4: Supabase CLI Not Found**

### **Error:**
```
'supabase' is not recognized as an internal or external command
```

### **Solution:**

#### **Windows (Scoop):**
```powershell
scoop install supabase
```

#### **Windows (Manual):**
1. Download from: https://github.com/supabase/cli/releases
2. Extract to a folder
3. Add to PATH

#### **macOS:**
```bash
brew install supabase/tap/supabase
```

#### **Linux:**
```bash
# Download latest release
wget https://github.com/supabase/cli/releases/latest/download/supabase_linux_amd64.tar.gz

# Extract
tar -xzf supabase_linux_amd64.tar.gz

# Move to /usr/local/bin
sudo mv supabase /usr/local/bin/
```

### **Verify Installation:**
```bash
supabase --version
```

---

## **Issue 5: Not Logged In to Supabase**

### **Error:**
```
Error: Not logged in
```

### **Solution:**
```bash
supabase login
```

This will:
1. Open browser
2. Ask you to login to Supabase
3. Generate access token
4. Save token locally

---

## **Issue 6: Project Not Linked**

### **Error:**
```
Error: Project not linked
```

### **Solution:**
```bash
supabase link --project-ref yppyiisuvytbblusvtoh
```

You'll be asked to enter your database password.

**Find your project ref:**
1. Open Supabase Dashboard
2. Go to Project Settings
3. Copy "Reference ID"

---

## **Issue 7: SMTP Authentication Fails**

### **Error in Edge Function logs:**
```
SMTP authentication failed
```

### **Possible Causes:**

1. **Wrong password**
   - Password should be: `olkxbsxewleymboi` (no spaces)
   - NOT the Gmail account password
   - Must be an App Password

2. **2FA not enabled**
   - Gmail requires 2FA to generate App Passwords
   - Enable 2FA on tech.atekdev@gmail.com

3. **App Password expired**
   - Generate a new App Password
   - Update the secret

### **Solution:**

#### **Generate New App Password:**

1. Go to: https://myaccount.google.com/apppasswords
2. Login to tech.atekdev@gmail.com
3. Create new App Password for "Mail"
4. Copy the 16-character password (with spaces)
5. Remove spaces: `abcd efgh ijkl mnop` → `abcdefghijklmnop`
6. Update secret:
   ```bash
   supabase secrets set SMTP_PASS="your-new-password"
   ```
7. Redeploy function:
   ```bash
   supabase functions deploy mailer-send
   ```

---

## **Issue 8: Secrets Not Set**

### **Error:**
```
Environment variable not found: SMTP_HOST
```

### **Solution:**

Set all required secrets:

```bash
supabase secrets set SMTP_HOST="smtp.gmail.com"
supabase secrets set SMTP_PORT="587"
supabase secrets set SMTP_USER="tech.atekdev@gmail.com"
supabase secrets set SMTP_PASS="olkxbsxewleymboi"
supabase secrets set FROM_EMAIL="tech.atekdev@gmail.com"
supabase secrets set FROM_NAME="Paypilot Admin"
```

### **Verify:**
```bash
supabase secrets list
```

You should see all 6 secrets listed.

---

## **Issue 9: Function Deployed But Still Fails**

### **Debugging Steps:**

#### **1. Check Function Logs:**
```bash
supabase functions logs mailer-send --tail
```

#### **2. Test Function Directly:**

In Supabase Dashboard:
1. Go to **Edge Functions**
2. Click **mailer-send**
3. Click **"Invoke"**
4. Use test body:
   ```json
   {
     "to": "your-email@example.com",
     "subject": "Test",
     "text": "Test message"
   }
   ```
5. Check response and logs

#### **3. Check Network Tab:**

In browser:
1. Open DevTools (F12)
2. Go to **Network** tab
3. Click "Send Email" in app
4. Look for request to `/functions/v1/mailer-send`
5. Check request/response details

---

## **Issue 10: Toast Notifications Not Showing**

### **Possible Causes:**

1. **CSS animation not loaded**
2. **Toast state not updating**
3. **Z-index issue**

### **Solution:**

#### **Check CSS:**
Verify `src/index.css` contains:
```css
@keyframes slide-in {
  from { transform: translateX(100%); opacity: 0; }
  to { transform: translateX(0); opacity: 1; }
}

.animate-slide-in {
  animation: slide-in 0.3s ease-out;
}
```

#### **Check Console:**
Look for React errors that might prevent rendering

#### **Force Refresh:**
```
Ctrl + Shift + R (Windows)
Cmd + Shift + R (Mac)
```

---

## 🎯 **QUICK DIAGNOSTIC CHECKLIST**

Run through this checklist to identify issues:

### **Email Sending:**
- [ ] Supabase CLI installed: `supabase --version`
- [ ] Logged in: `supabase login`
- [ ] Project linked: `supabase link --project-ref yppyiisuvytbblusvtoh`
- [ ] Secrets set: `supabase secrets list` (should show 6 secrets)
- [ ] Function deployed: `supabase functions list` (should show mailer-send)
- [ ] Function works: Test in Supabase Dashboard

### **Invoice Generation:**
- [ ] Project selected
- [ ] Subscription exists for project
- [ ] Browser console shows no errors
- [ ] Success toast appears

### **PDF Download:**
- [ ] Invoice generated first
- [ ] Pop-ups allowed
- [ ] Browser console shows no errors
- [ ] PDF downloads successfully

---

## 📞 **GETTING HELP**

If you're still stuck:

1. **Check browser console** (F12) for errors
2. **Check Supabase logs:**
   ```bash
   supabase functions logs mailer-send
   ```
3. **Check network requests** in DevTools
4. **Verify all secrets are set correctly**
5. **Try redeploying the function**

---

## 🚀 **MOST COMMON FIX**

**90% of issues are solved by:**

```powershell
# Run this script
.\deploy-edge-functions.ps1
```

This will:
- ✅ Set all secrets
- ✅ Deploy both functions
- ✅ Verify deployment

Then test in the app!

