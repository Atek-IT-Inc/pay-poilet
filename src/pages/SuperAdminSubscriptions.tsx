import React, { useState } from 'react';
import { X } from 'lucide-react';
import SubscriptionManagementPanel from '../components/SubscriptionManagementPanel';
import ProjectSettings from '../components/ProjectSettings';
import { SubscriptionWithDetails } from '../types/database';
import { projectService } from '../services/projectService';
import { supabase } from '../lib/supabase';

export default function SuperAdminSubscriptions() {
  const [showProjectSettings, setShowProjectSettings] = useState(false);
  const [selectedProject, setSelectedProject] = useState<any>(null);

  const handleSendReminderEmail = async (subscription: SubscriptionWithDetails, emailData: any) => {
    try {
      console.log('📧 SuperAdminSubscriptions - Sending reminder email', {
        subscription_id: subscription.id,
        to: emailData.to,
        subject: emailData.subject
      });

      // Get the latest invoice for this subscription to include PDF link
      let invoiceNumber: string | null = null;
      try {
        const { data: invoices, error: invError } = await supabase
          .from('subscription_invoices')
          .select('invoice_number')
          .eq('subscription_id', subscription.id)
          .order('created_at', { ascending: false })
          .limit(1);

        if (!invError && invoices && invoices.length > 0) {
          invoiceNumber = invoices[0].invoice_number;
          console.log('📧 Found invoice for PDF link:', invoiceNumber);
        }
      } catch (err) {
        console.warn('📧 Could not fetch invoice number for PDF link:', err);
      }

      // Call the send-superadmin-reminder Edge Function in manual mode
      const { data, error } = await supabase.functions.invoke('send-superadmin-reminder', {
        body: {
          mode: 'manual',
          to: emailData.to,
          cc: emailData.cc,
          subject: emailData.subject,
          message: emailData.message,
          subscription_id: subscription.id, // Add subscription_id for PDF fetching
          invoice_number: invoiceNumber // Add invoice_number for PDF fetching
        }
      });

      if (error) {
        console.error('❌ Error sending reminder email:', error);
        throw new Error(error.message || 'Failed to send reminder email');
      }

      if (!data || !data.success) {
        console.error('❌ Reminder email sending failed:', data);
        throw new Error(data?.error || 'Email sending failed');
      }

      console.log('✅ Reminder email sent successfully:', data);
      alert('Reminder email sent successfully!');
    } catch (error: any) {
      console.error('❌ Failed to send reminder email:', error);
      alert(`Failed to send reminder email: ${error.message}`);
      throw error;
    }
  };

  const handleProjectSettings = async (subscription: SubscriptionWithDetails) => {
    try {
      // Fetch the full project data from the database
      console.log('🔍 SuperAdminSubscriptions - Opening settings for subscription:', subscription);
      const projectId = subscription.project_id || subscription.client_id;
      console.log('🔍 SuperAdminSubscriptions - Using project ID:', projectId);

      // Try direct database query first
      const { data: directProject, error: projectError } = await supabase
        .from('projects')
        .select('*')
        .eq('id', projectId)
        .single();

      if (projectError) {
        console.error('❌ Direct project query error:', projectError);
      }

      console.log('🔍 SuperAdminSubscriptions - Direct project fetch:', directProject);

      // Fallback to service method
      const fullProject = directProject || await projectService.getById(projectId);
      console.log('🔍 SuperAdminSubscriptions - Final project:', fullProject);
      if (fullProject) {
        setSelectedProject(fullProject);
        setShowProjectSettings(true);
      } else {
        // Fallback to basic project data if fetch fails
        const project = {
          id: projectId,
          name: subscription.client_name,
          display_name: subscription.client_name,
        };
        setSelectedProject(project);
        setShowProjectSettings(true);
      }
    } catch (error) {
      console.error('Error fetching project data:', error);
      // Fallback to basic project data
      const projectId = subscription.project_id || subscription.client_id;
      const project = {
        id: projectId,
        name: subscription.client_name,
        display_name: subscription.client_name,
      };
      setSelectedProject(project);
      setShowProjectSettings(true);
    }
  };

  const handleProjectSettingsClose = () => {
    setShowProjectSettings(false);
    setSelectedProject(null);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm p-6">
        <h2 className="text-2xl font-bold text-gray-900">Subscription Management</h2>
        <p className="text-gray-600 mt-2">Monitor and manage project subscriptions, billing, and renewals</p>
      </div>

      {/* Subscription Panel */}
      <div className="w-full">
        <SubscriptionManagementPanel
          onSendReminderEmail={handleSendReminderEmail}
          onProjectSettings={handleProjectSettings}
        />
      </div>

      {/* Project Settings Modal */}
      {showProjectSettings && selectedProject && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999] m-0">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full mx-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between p-6 border-b border-gray-200 flex-shrink-0">
              <h2 className="text-xl font-semibold text-gray-900">Project Settings</h2>
              <button
                onClick={handleProjectSettingsClose}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X className="h-5 w-5 md:h-6 md:w-6" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 p-6">
              <ProjectSettings
                project={selectedProject}
                onUpdate={handleProjectSettingsClose}
                onClose={handleProjectSettingsClose}
                isModal={true}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

