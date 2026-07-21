# SuperAdmin Testing Guide

## ✅ **COMPLETED FIXES**

### **1. Invoice PDF Generation** ✅
- Invoice element temporarily made visible off-screen during rendering
- Proper error handling with toast notifications
- Success confirmation after download

### **2. Invoice Email Sending** ✅
- Connected "Send Email" button to mailer-send Edge Function
- Added email modal with recipient and subject fields
- Success/error toast notifications in top-right corner
- Professional HTML email template

### **3. TypeScript Build Errors** ✅
- Removed unused imports: React, Calendar, Eye
- Removed unused variables: showPreview, emailBody
- Connected handleSendEmail to UI button

### **4. Toast Notification System** ✅
- Animated toast notifications (top-right)
- Success (green) and error (red) states
- Auto-dismiss after 5 seconds
- Manual close button

---

## 🧪 **TESTING INSTRUCTIONS**

### **Test 1: Invoice PDF Generation**

1. Navigate to **SuperAdmin → Invoicing**
2. Select a project from the left panel
3. Click **"Generate Invoice"**
4. Click **"Download PDF"**

**Expected Results:**
- ✅ Loading spinner during generation
- ✅ PDF downloads automatically
- ✅ Green toast: "PDF downloaded successfully!"
- ✅ PDF contains invoice details

---

### **Test 2: Invoice Email Sending**

1. Navigate to **SuperAdmin → Invoicing**
2. Select a project
3. Click **"Generate Invoice"**
4. Click **"Send Email"**
5. Email modal opens with pre-filled data
6. Click **"Send Email"** in modal

**Expected Results:**
- ✅ Loading spinner: "Sending..."
- ✅ Green toast: "✅ Invoice email sent successfully!"
- ✅ Modal closes
- ✅ Email received at recipient address

**Email from:** Paypilot Admin <tech.atekdev@gmail.com>

---

### **Test 3: Create Test Projects**

1. Open **Supabase Dashboard → SQL Editor**
2. Copy and paste `create_test_projects.sql`
3. Click **"Run"**

**Expected Results:**
- ✅ 3 test projects created:
  - Monthly Test Project (MTP) - expires in 10 days
  - Quarterly Test Project (QTP) - expires in 5 days
  - Yearly Test Project (YTP) - expires in 3 days

---

### **Test 4: Trigger Renewal Reminders**

**Option A: Using curl**
```bash
curl -X POST "https://<PROJECT-REF>.supabase.co/functions/v1/send-renewal-reminders" \
  -H "Authorization: Bearer <ANON-KEY>"
```

**Option B: Supabase Dashboard**
1. Edge Functions → send-renewal-reminders
2. Click "Invoke"
3. Send Request

**Expected Response:**
```json
{
  "success": true,
  "total_checked": 3,
  "reminders_sent": 3,
  "already_sent": 0
}
```

**Emails Sent:**
- ✅ dev.emildasolutions@gmail.com (10-day, Yellow)
- ✅ sathish@emilda.co (5-day, Orange)
- ✅ emlidahq@gmail.com (3-day, Red)

---

### **Test 5: Verify Emails**

**Check Inboxes:**

1. **dev.emildasolutions@gmail.com**
   - Subject: "🟡 Subscription Renewal Reminder - 10 Days"
   - Yellow background, "Informational"

2. **sathish@emilda.co**
   - Subject: "🟠 Subscription Renewal Reminder - 5 Days"
   - Orange background, "Important"

3. **emlidahq@gmail.com**
   - Subject: "🔴 URGENT: Subscription Renewal Reminder - 3 Days"
   - Red background, "URGENT"

---

### **Test 6: Duplicate Prevention**

1. Run renewal reminder function again
2. **Expected:** `"reminders_sent": 0, "already_sent": 3`
3. No duplicate emails sent

---

### **Test 7: Database Verification**

```sql
SELECT 
  rr.reminder_type,
  rr.recipient_email,
  rr.email_status,
  p.display_name,
  s.end_date
FROM renewal_reminders rr
JOIN subscriptions s ON rr.subscription_id = s.id
JOIN projects p ON rr.project_id = p.id
ORDER BY rr.sent_at DESC;
```

**Expected:**
- ✅ 3 rows
- ✅ Reminder types: '10_days', '5_days', '3_days'
- ✅ email_status = 'sent'

---

## 📊 **HOW RENEWAL REMINDERS WORK**

### **Key Concept:**
Renewal reminders work **independently of billing period**. They only care about **subscription end_date**.

### **Logic:**

1. **Daily Check** (09:00 UTC via cron):
   - Check all active subscriptions
   - Calculate: `days_until_expiry = end_date - current_date`

2. **Reminder Triggers:**
   - **10 days before** → Yellow reminder
   - **5 days before** → Orange reminder
   - **3 days before** → Red reminder

3. **Examples:**

**Monthly (30 days):**
- Day 20: 10-day reminder 🟡
- Day 25: 5-day reminder 🟠
- Day 27: 3-day reminder 🔴
- Day 30: Expires

**Quarterly (90 days):**
- Day 80: 10-day reminder 🟡
- Day 85: 5-day reminder 🟠
- Day 87: 3-day reminder 🔴
- Day 90: Expires

**Yearly (365 days):**
- Day 355: 10-day reminder 🟡
- Day 360: 5-day reminder 🟠
- Day 362: 3-day reminder 🔴
- Day 365: Expires

### **Billing Period Independence:**
- Monthly ending Feb 10 → Reminders: Feb 1, Feb 5, Feb 7
- Quarterly ending Mar 15 → Reminders: Mar 5, Mar 10, Mar 12
- Yearly ending Dec 31 → Reminders: Dec 21, Dec 26, Dec 28

### **Duplicate Prevention:**
- Before sending, check `renewal_reminders` table
- If reminder exists for subscription + type → Skip
- Prevents duplicate emails

---

## 🔧 **TROUBLESHOOTING**

### **PDF Issues:**
- Blank PDF: Check invoice data loaded
- Download fails: Check browser console
- Styling issues: Verify Tailwind CSS

### **Email Issues:**
- Not sent: Check Edge Function logs
- Not received: Check spam folder
- SMTP errors: Verify secrets: `supabase secrets list`

### **Reminder Issues:**
- No emails: Check subscription end_dates
- Wrong type: Verify days calculation
- Duplicates: Check renewal_reminders table

---

## 🎯 **SUCCESS CRITERIA**

- ✅ PDF downloads with correct details
- ✅ Invoice emails send successfully
- ✅ Toast notifications work
- ✅ 3 test projects created
- ✅ 3 renewal emails sent
- ✅ Correct color-coding
- ✅ Duplicate prevention works
- ✅ Database logs correctly
- ✅ No TypeScript errors

---

## 📞 **NEXT STEPS**

1. **Deploy Edge Functions:**
   ```bash
   supabase functions deploy mailer-send
   supabase functions deploy send-renewal-reminders
   ```

2. **Setup Cron Job** (see SUPERADMIN_COMPLETE.md)

3. **Monitor Logs:**
   ```bash
   supabase functions logs mailer-send
   supabase functions logs send-renewal-reminders
   ```

4. **Cleanup Test Projects:**
   - Run cleanup SQL in `create_test_projects.sql`

