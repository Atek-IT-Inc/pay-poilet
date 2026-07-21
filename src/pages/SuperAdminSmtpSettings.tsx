import React from 'react';
import SuperAdminSMTPSettings from '../components/SuperAdminSMTPSettings';

export default function SuperAdminSmtpSettings() {
  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm p-6">
        <h2 className="text-2xl font-bold text-gray-900">SMTP Settings</h2>
        <p className="text-gray-600 mt-2">Configure email server settings for sending notifications</p>
      </div>

      {/* SMTP Settings Component */}
      <div className="w-full">
        <SuperAdminSMTPSettings />
      </div>
    </div>
  );
}

