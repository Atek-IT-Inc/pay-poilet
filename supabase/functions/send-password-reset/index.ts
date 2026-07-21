import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface PasswordResetRequest {
  project_id: string;
  admin_email: string;
  project_name: string;
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    const { project_id, admin_email, project_name }: PasswordResetRequest = await req.json()

    console.log('🔐 Password reset request:', { project_id, admin_email, project_name })

    // Generate a secure temporary password
    const tempPassword = generateSecurePassword()

    // Update the project admin's password in the database
    const { error: updateError } = await supabase
      .from('projects')
      .update({ 
        admin_password: tempPassword,
        password_reset_at: new Date().toISOString(),
        password_reset_required: true
      })
      .eq('id', project_id)

    if (updateError) {
      console.error('❌ Error updating password:', updateError)
      throw new Error('Failed to update password')
    }

    // Get SMTP configuration from Super Admin settings
    const { data: smtpConfig, error: smtpError } = await supabase
      .from('super_admin_settings')
      .select('smtp_host, smtp_port, username, app_password, from_name, use_tls')
      .single()

    if (smtpError || !smtpConfig) {
      console.error('❌ SMTP configuration not found:', smtpError)
      throw new Error('SMTP configuration not found. Please configure email settings in Super Admin.')
    }

    // Prepare email content
    const subject = `Password Reset - ${project_name} Admin Access`
    const loginUrl = `${Deno.env.get('SUPABASE_URL')?.replace('/rest/v1', '')}/auth/v1/authorize?redirect_to=${encodeURIComponent('https://your-app-domain.com/login')}`
    
    const emailHtml = generatePasswordResetEmail(project_name, admin_email, tempPassword, loginUrl)
    const emailText = generatePasswordResetText(project_name, admin_email, tempPassword, loginUrl)

    // Send email via SMTP
    console.log('📧 Sending password reset email...')
    
    const client = new SMTPClient({
      connection: {
        hostname: smtpConfig.smtp_host,
        port: smtpConfig.smtp_port,
        tls: smtpConfig.use_tls,
        auth: {
          username: smtpConfig.username,
          password: smtpConfig.app_password,
        },
      },
    })

    await client.send({
      from: `${smtpConfig.from_name} <${smtpConfig.username}>`,
      to: admin_email,
      subject: subject,
      content: emailText,
      html: emailHtml,
    })

    await client.close()

    console.log('✅ Password reset email sent successfully')

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Password reset email sent successfully',
        temp_password_hint: `${tempPassword.substring(0, 3)}***` // For logging/debugging
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    )

  } catch (error) {
    console.error('❌ Password reset error:', error)
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error.message || 'Failed to send password reset email' 
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500 
      }
    )
  }
})

function generateSecurePassword(): string {
  const length = 12
  const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*"
  let password = ""
  
  // Ensure at least one character from each category
  const lowercase = "abcdefghijklmnopqrstuvwxyz"
  const uppercase = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
  const numbers = "0123456789"
  const symbols = "!@#$%^&*"
  
  password += lowercase[Math.floor(Math.random() * lowercase.length)]
  password += uppercase[Math.floor(Math.random() * uppercase.length)]
  password += numbers[Math.floor(Math.random() * numbers.length)]
  password += symbols[Math.floor(Math.random() * symbols.length)]
  
  // Fill the rest randomly
  for (let i = 4; i < length; i++) {
    password += charset[Math.floor(Math.random() * charset.length)]
  }
  
  // Shuffle the password
  return password.split('').sort(() => Math.random() - 0.5).join('')
}

function generatePasswordResetEmail(projectName: string, adminEmail: string, tempPassword: string, loginUrl: string): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background-color: #2563eb; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
    .content { background-color: #f8f9fa; padding: 30px; border-radius: 0 0 8px 8px; }
    .password-box { background-color: #fff3cd; border: 1px solid #ffeaa7; border-radius: 5px; padding: 15px; margin: 20px 0; }
    .warning { background-color: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 20px 0; }
    .button { background-color: #28a745; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; display: inline-block; margin: 20px 0; }
    .footer { text-align: center; margin-top: 30px; font-size: 12px; color: #666; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🔐 Password Reset</h1>
      <p>Admin Access for ${projectName}</p>
    </div>
    
    <div class="content">
      <p>Hello,</p>
      
      <p>A password reset has been requested for the admin account of <strong>${projectName}</strong>.</p>
      
      <div class="password-box">
        <h3>🔑 Your Temporary Password:</h3>
        <p style="font-family: monospace; font-size: 18px; font-weight: bold; color: #d63384;">${tempPassword}</p>
      </div>
      
      <div class="warning">
        <h4>⚠️ Important Security Information:</h4>
        <ul>
          <li>This is a <strong>temporary password</strong> that expires after first use</li>
          <li>You will be required to set a new password upon login</li>
          <li>Do not share this password with anyone</li>
          <li>If you did not request this reset, please contact support immediately</li>
        </ul>
      </div>
      
      <p><strong>Login Instructions:</strong></p>
      <ol>
        <li>Click the login button below or visit the login page</li>
        <li>Enter your email: <strong>${adminEmail}</strong></li>
        <li>Enter the temporary password shown above</li>
        <li>You will be prompted to create a new password</li>
      </ol>
      
      <a href="${loginUrl}" class="button">🚀 Login to ${projectName}</a>
      
      <p>If the button doesn't work, copy and paste this link into your browser:</p>
      <p style="word-break: break-all; color: #2563eb;">${loginUrl}</p>
      
      <div class="footer">
        <p>This email was sent automatically by the PayPilot Admin System.</p>
        <p>If you have any questions, please contact your system administrator.</p>
      </div>
    </div>
  </div>
</body>
</html>
  `
}

function generatePasswordResetText(projectName: string, adminEmail: string, tempPassword: string, loginUrl: string): string {
  return `
🔐 PASSWORD RESET - ${projectName}

Hello,

A password reset has been requested for the admin account of ${projectName}.

🔑 TEMPORARY PASSWORD: ${tempPassword}

⚠️ IMPORTANT SECURITY INFORMATION:
- This is a temporary password that expires after first use
- You will be required to set a new password upon login
- Do not share this password with anyone
- If you did not request this reset, please contact support immediately

LOGIN INSTRUCTIONS:
1. Visit the login page: ${loginUrl}
2. Enter your email: ${adminEmail}
3. Enter the temporary password shown above
4. You will be prompted to create a new password

If you have any questions, please contact your system administrator.

---
This email was sent automatically by the PayPilot Admin System.
  `.trim()
}
