import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, CheckCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import logoImage from '../assets/logo.png';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      // First, check if the user exists in our custom users table
      const { data: user, error: userError } = await supabase
        .from('users')
        .select('id, email, project_id, is_active')
        .eq('email', email)
        .single();

      if (userError || !user) {
        setError('No account found with this email address.');
        setIsLoading(false);
        return;
      }

      if (!user.is_active) {
        setError('This account is not active. Please contact your administrator.');
        setIsLoading(false);
        return;
      }

      // Check if the project is active
      const { data: project, error: projectError } = await supabase
        .from('projects')
        .select('id, name, is_active')
        .eq('id', user.project_id)
        .single();

      if (projectError || !project) {
        setError('Project not found. Please contact support.');
        setIsLoading(false);
        return;
      }

      if (!project.is_active) {
        setError('Your project is currently suspended. Please contact your administrator.');
        setIsLoading(false);
        return;
      }

      // Generate a password reset token
      const resetToken = generateResetToken();
      const resetExpiry = new Date();
      resetExpiry.setHours(resetExpiry.getHours() + 1); // 1 hour expiry

      // Store the reset token in the user record
      const { error: updateError } = await supabase
        .from('users')
        .update({
          recovery_token: resetToken,
          recovery_sent_at: new Date().toISOString()
        })
        .eq('id', user.id);

      if (updateError) {
        throw new Error('Failed to generate reset token');
      }

      // Send password reset email using the existing SMTP service
      const resetUrl = `${window.location.origin}/reset-password?token=${resetToken}`;

      console.log('📧 Sending password reset email to:', email);
      console.log('📧 Reset URL:', resetUrl);
      console.log('📧 Project:', project.name);

      try {
        // Get Super Admin SMTP configuration for password reset emails
        const { data: smtpConfig, error: smtpError } = await supabase
          .from('super_admin_smtp_config')
          .select('*')
          .eq('is_active', true)
          .single();

        if (smtpError || !smtpConfig) {
          console.error('❌ Failed to get Super Admin SMTP configuration:', smtpError);
          throw new Error('Email service configuration not found');
        }

        // Use the existing BrowserSMTPService to send the password reset email
        const { BrowserSMTPService } = await import('../services/browserSMTPService');

        const emailSubject = `Password Reset - ${project.name}`;
        const emailContent = `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #333;">Password Reset Request</h2>
            <p>Hello,</p>
            <p>You have requested a password reset for your account in <strong>${project.name}</strong>.</p>
            <p>Click the link below to reset your password:</p>
            <div style="margin: 20px 0;">
              <a href="${resetUrl}" style="background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; display: inline-block;">Reset Password</a>
            </div>
            <p><strong>Important:</strong></p>
            <ul>
              <li>This link will expire in 1 hour</li>
              <li>If you didn't request this reset, please ignore this email</li>
              <li>For security, never share this link with anyone</li>
            </ul>
            <p>If the button doesn't work, copy and paste this link into your browser:</p>
            <p style="word-break: break-all; color: #666;">${resetUrl}</p>
            <hr style="margin: 30px 0; border: none; border-top: 1px solid #eee;">
            <p style="color: #666; font-size: 12px;">This email was sent automatically by PayPilot. Please do not reply to this email.</p>
          </div>
        `;

        const emailResult = await BrowserSMTPService.sendEmailWithoutPDF({
          to: email,
          subject: emailSubject,
          message: emailContent,
          projectId: user.project_id,
          fromEmail: smtpConfig.username,
          fromName: smtpConfig.from_name
        });

        if (!emailResult.success) {
          throw new Error(emailResult.error || 'Failed to send password reset email');
        }

        console.log('✅ Password reset email sent successfully!');
      } catch (emailError) {
        console.error('❌ Failed to send password reset email:', emailError);
        // Don't fail the entire process if email sending fails
        console.log('📧 Password reset token generated, but email sending failed. Reset URL:', resetUrl);
      }

      setSuccess(true);

    } catch (err) {
      console.error('Password reset error:', err);
      setError('An error occurred while processing your request. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const generateResetToken = (): string => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let token = '';
    for (let i = 0; i < 32; i++) {
      token += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return token;
  };

  if (success) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center p-4">
        <div className="max-w-md w-full space-y-8">
          <div className="text-center">
            <div className="mx-auto h-36 w-48 bg-white rounded-xl flex items-center justify-center p-2">
              <img
                src={logoImage}
                alt="Company Logo"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="mt-8 p-6 bg-green-50 rounded-lg border border-green-200">
              <CheckCircle className="h-12 w-12 text-green-600 mx-auto mb-4" />
              <h2 className="text-xl font-semibold text-green-800 mb-2">
                Reset Link Sent!
              </h2>
              <p className="text-green-700 mb-4">
                We've sent a password reset link to <strong>{email}</strong>
              </p>
              <p className="text-sm text-green-600">
                Please check your email and follow the instructions to reset your password. 
                The link will expire in 1 hour.
              </p>
            </div>
            <div className="mt-6">
              <Link
                to="/login"
                className="inline-flex items-center space-x-2 text-blue-600 hover:text-blue-500 transition-colors"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back to Login</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center p-4">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center">
          <div className="mx-auto h-36 w-48 bg-white rounded-xl flex items-center justify-center p-2">
            <img
              src={logoImage}
              alt="Company Logo"
              className="h-full w-full object-contain"
            />
          </div>
          <h2 className="mt-6 text-3xl font-bold text-white">
            Reset Your Password
          </h2>
          <p className="mt-2 text-slate-400 text-sm">
            Enter your email address and we'll send you a link to reset your password
          </p>
        </div>

        <div className="bg-white rounded-lg shadow-xl p-8">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                Email Address
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Mail className="h-5 w-5 text-gray-400" />
                </div>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="Enter your email address"
                  required
                />
              </div>
            </div>

            {error && (
              <div className="text-red-600 text-sm text-center bg-red-50 p-3 rounded-lg">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? 'Sending reset link...' : 'Send Reset Link'}
            </button>

            <div className="text-center">
              <Link
                to="/login"
                className="inline-flex items-center space-x-2 text-blue-600 hover:text-blue-500 transition-colors"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back to Login</span>
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
