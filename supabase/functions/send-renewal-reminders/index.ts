// deno-lint-ignore-file no-explicit-any
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// SMTP Configuration (hardcoded for now)
const SMTP_CONFIG = {
  hostname: "smtp.gmail.com",
  port: 587,
  username: "paypilotadmin@gmail.com",
  password: "rnqp rnqp rnqp rnqp", // App password
};

serve(async (req: Request) => {
  try {
    console.log("🔄 Starting renewal reminder check...");

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Get current date
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Calculate target dates for 10, 5, and 3 days from now
    const reminderDays = [10, 5, 3];
    const results = {
      total_checked: 0,
      reminders_sent: 0,
      already_sent: 0,
      errors: [] as string[],
    };

    for (const days of reminderDays) {
      const targetDate = new Date(today);
      targetDate.setDate(targetDate.getDate() + days);
      const targetDateStr = targetDate.toISOString().split("T")[0];

      console.log(`\n📅 Checking subscriptions expiring on ${targetDateStr} (${days} days from now)...`);

      // Query subscriptions expiring on the target date
      const { data: subscriptions, error: subsError } = await supabase
        .from("subscriptions")
        .select(`
          id,
          project_id,
          end_date,
          status,
          projects (
            id,
            display_name,
            company_email,
            name
          ),
          plan_tiers (
            name,
            price_usd,
            billing_period
          )
        `)
        .eq("status", "active")
        .eq("end_date", targetDateStr);

      if (subsError) {
        console.error(`❌ Error querying subscriptions for ${days} days:`, subsError);
        results.errors.push(`Query error for ${days} days: ${subsError.message}`);
        continue;
      }

      if (!subscriptions || subscriptions.length === 0) {
        console.log(`  ℹ️ No subscriptions expiring in ${days} days`);
        continue;
      }

      console.log(`  📊 Found ${subscriptions.length} subscription(s) expiring in ${days} days`);
      results.total_checked += subscriptions.length;

      // Process each subscription
      for (const sub of subscriptions) {
        try {
          const project = sub.projects as any;
          const planTier = sub.plan_tiers as any;

          if (!project || !project.company_email) {
            console.log(`  ⚠️ Skipping subscription ${sub.id}: No project or email`);
            continue;
          }

          // Check if reminder already sent
          const reminderType = `${days}_days`;
          const { data: existingReminder } = await supabase
            .from("renewal_reminders")
            .select("id")
            .eq("subscription_id", sub.id)
            .eq("reminder_type", reminderType)
            .single();

          if (existingReminder) {
            console.log(`  ✓ Reminder already sent for ${project.display_name} (${days} days)`);
            results.already_sent++;
            continue;
          }

          // Prepare email content
          const subject = `Subscription Renewal Reminder - ${days} Days Until Expiry`;
          const html = generateEmailHTML(project.display_name, planTier, days, targetDateStr);
          const text = generateEmailText(project.display_name, planTier, days, targetDateStr);

          // Send email via SMTP
          console.log(`  📧 Sending ${days}-day reminder to ${project.company_email}...`);

          const client = new SMTPClient(SMTP_CONFIG);
          await client.send({
            from: "PayPilot Admin <paypilotadmin@gmail.com>",
            to: project.company_email,
            subject,
            content: text,
            html,
          });
          await client.close();

          // Log the reminder in database
          const { error: logError } = await supabase
            .from("renewal_reminders")
            .insert({
              subscription_id: sub.id,
              project_id: sub.project_id,
              reminder_type: reminderType,
              days_before_expiry: days,
              recipient_email: project.company_email,
              subject,
              email_status: "sent",
            });

          if (logError) {
            console.error(`  ⚠️ Failed to log reminder:`, logError);
          }

          console.log(`  ✅ Reminder sent successfully to ${project.display_name}`);
          results.reminders_sent++;

        } catch (error: any) {
          console.error(`  ❌ Error processing subscription ${sub.id}:`, error);
          results.errors.push(`Subscription ${sub.id}: ${error.message}`);

          // Log failed attempt
          try {
            await supabase.from("renewal_reminders").insert({
              subscription_id: sub.id,
              project_id: sub.project_id,
              reminder_type: `${days}_days`,
              days_before_expiry: days,
              recipient_email: (sub.projects as any)?.company_email || "unknown",
              subject: `Subscription Renewal Reminder - ${days} Days Until Expiry`,
              email_status: "failed",
              error_message: error.message,
            });
          } catch (logErr) {
            console.error("  ⚠️ Failed to log error:", logErr);
          }
        }
      }
    }

    console.log("\n✅ Renewal reminder check complete");
    console.log(`  - Total checked: ${results.total_checked}`);
    console.log(`  - Reminders sent: ${results.reminders_sent}`);
    console.log(`  - Already sent: ${results.already_sent}`);
    console.log(`  - Errors: ${results.errors.length}`);

    return new Response(JSON.stringify(results), {
      headers: { "Content-Type": "application/json" },
    });

  } catch (error: any) {
    console.error("❌ Fatal error:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});

function generateEmailHTML(projectName: string, planTier: any, days: number, expiryDate: string): string {
  const urgencyColor = days <= 3 ? "#dc2626" : days <= 5 ? "#ea580c" : "#ca8a04";
  const urgencyText = days <= 3 ? "URGENT" : days <= 5 ? "Important" : "Reminder";

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background-color: ${urgencyColor}; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
    <h1 style="margin: 0; font-size: 24px;">${urgencyText}: Subscription Renewal</h1>
  </div>
  
  <div style="background-color: #f9fafb; padding: 30px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 8px 8px;">
    <p style="font-size: 16px; margin-bottom: 20px;">Dear ${projectName} Team,</p>
    
    <p style="font-size: 16px; margin-bottom: 20px;">
      This is a ${days === 3 ? "final" : ""} reminder that your subscription will expire in <strong>${days} days</strong>.
    </p>
    
    <div style="background-color: white; padding: 20px; border-radius: 8px; margin: 20px 0;">
      <h2 style="margin-top: 0; color: #1f2937; font-size: 18px;">Subscription Details</h2>
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="padding: 8px 0; color: #6b7280;">Plan:</td>
          <td style="padding: 8px 0; font-weight: bold;">${planTier?.name || "N/A"}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #6b7280;">Amount:</td>
          <td style="padding: 8px 0; font-weight: bold;">$${planTier?.price_usd || 0}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #6b7280;">Billing Period:</td>
          <td style="padding: 8px 0; font-weight: bold;">${planTier?.billing_period || "N/A"}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #6b7280;">Expiry Date:</td>
          <td style="padding: 8px 0; font-weight: bold; color: ${urgencyColor};">${expiryDate}</td>
        </tr>
      </table>
    </div>
    
    ${days <= 3 ? `
    <div style="background-color: #fef2f2; border-left: 4px solid #dc2626; padding: 15px; margin: 20px 0;">
      <p style="margin: 0; color: #991b1b; font-weight: bold;">⚠️ Action Required</p>
      <p style="margin: 10px 0 0 0; color: #7f1d1d;">
        Your subscription will expire soon. Please contact us immediately to avoid service interruption.
      </p>
    </div>
    ` : ""}
    
    <p style="font-size: 16px; margin-top: 20px;">
      To renew your subscription or if you have any questions, please contact our support team.
    </p>
    
    <p style="font-size: 16px; margin-top: 20px;">
      Best regards,<br>
      <strong>PayPilot Team</strong>
    </p>
  </div>
  
  <div style="text-align: center; margin-top: 20px; color: #6b7280; font-size: 12px;">
    <p>This is an automated reminder. Please do not reply to this email.</p>
  </div>
</body>
</html>
  `.trim();
}

function generateEmailText(projectName: string, planTier: any, days: number, expiryDate: string): string {
  return `
Subscription Renewal Reminder - ${days} Days Until Expiry

Dear ${projectName} Team,

This is a ${days === 3 ? "final" : ""} reminder that your subscription will expire in ${days} days.

Subscription Details:
- Plan: ${planTier?.name || "N/A"}
- Amount: $${planTier?.price_usd || 0}
- Billing Period: ${planTier?.billing_period || "N/A"}
- Expiry Date: ${expiryDate}

${days <= 3 ? "⚠️ ACTION REQUIRED: Your subscription will expire soon. Please contact us immediately to avoid service interruption.\n" : ""}

To renew your subscription or if you have any questions, please contact our support team.

Best regards,
PayPilot Team

---
This is an automated reminder. Please do not reply to this email.
  `.trim();
}

