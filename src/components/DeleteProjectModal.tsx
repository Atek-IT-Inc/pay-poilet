import React, { useState } from 'react';
import { X, AlertTriangle, Trash2, Database, Users, FileText, DollarSign, Building } from 'lucide-react';
import type { Project } from '../types/database';

interface DeleteProjectModalProps {
  project: Project & {
    suspended_at?: string | null;
    plan_tier_id?: string | null;
  };
  onClose: () => void;
  onConfirm: () => Promise<void>;
  isDeleting: boolean;
}

export default function DeleteProjectModal({
  project,
  onClose,
  onConfirm,
  isDeleting
}: DeleteProjectModalProps) {
  const [confirmationText, setConfirmationText] = useState('');
  const [isConfirmed, setIsConfirmed] = useState(false);

  const handleConfirmationChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setConfirmationText(value);
    setIsConfirmed(value === project.name);
  };

  const handleDelete = async () => {
    if (!isConfirmed) return;
    await onConfirm();
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999] p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200 flex-shrink-0">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-red-100 rounded-lg">
              <AlertTriangle className="h-6 w-6 text-red-600" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-gray-900">Delete Project</h2>
              <p className="text-sm text-red-600">This action cannot be undone</p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isDeleting}
            className="text-gray-400 hover:text-gray-600 transition-colors disabled:opacity-50"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Content */}
        <div className="overflow-y-auto flex-1 p-6">
          <div className="space-y-6">
            {/* Warning Message */}
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <div className="flex items-start space-x-3">
                <AlertTriangle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h3 className="text-sm font-semibold text-red-900 mb-1">
                    Permanent Deletion Warning
                  </h3>
                  <p className="text-sm text-red-800">
                    You are about to permanently delete the project <span className="font-bold">"{project.name}"</span>.
                    This action will immediately and permanently remove all associated data from the system.
                  </p>
                </div>
              </div>
            </div>

            {/* Project Information */}
            <div className="bg-gray-50 rounded-lg p-4">
              <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center">
                <Building className="h-4 w-4 mr-2" />
                Project Details
              </h3>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-gray-600">Name:</span>
                  <span className="ml-2 font-medium text-gray-900">{project.name}</span>
                </div>
                <div>
                  <span className="text-gray-600">Invoice Prefix:</span>
                  <span className="ml-2 font-medium text-gray-900">{project.invoice_prefix}</span>
                </div>
                <div>
                  <span className="text-gray-600">Status:</span>
                  <span className={`ml-2 font-medium ${project.is_active ? 'text-green-600' : 'text-red-600'}`}>
                    {project.is_active ? 'Active' : 'Suspended'}
                  </span>
                </div>
                <div>
                  <span className="text-gray-600">Created:</span>
                  <span className="ml-2 font-medium text-gray-900">
                    {new Date(project.created_at).toLocaleDateString()}
                  </span>
                </div>
              </div>
            </div>

            {/* What Will Be Deleted */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center">
                <Database className="h-4 w-4 mr-2 text-red-600" />
                The following data will be permanently deleted:
              </h3>
              <div className="space-y-2">
                <div className="flex items-start space-x-3 text-sm">
                  <Users className="h-4 w-4 text-gray-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-medium text-gray-900">All Users</span>
                    <p className="text-gray-600">All admin, HR, accountant, and immigration manager accounts</p>
                  </div>
                </div>
                <div className="flex items-start space-x-3 text-sm">
                  <Users className="h-4 w-4 text-gray-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-medium text-gray-900">Consultants & Employees</span>
                    <p className="text-gray-600">All consultant and employee records</p>
                  </div>
                </div>
                <div className="flex items-start space-x-3 text-sm">
                  <FileText className="h-4 w-4 text-gray-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-medium text-gray-900">Timesheets & Invoices</span>
                    <p className="text-gray-600">All timesheet entries and generated invoices</p>
                  </div>
                </div>
                <div className="flex items-start space-x-3 text-sm">
                  <DollarSign className="h-4 w-4 text-gray-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-medium text-gray-900">Financial Records</span>
                    <p className="text-gray-600">Consultant payments, employee salaries, and advances</p>
                  </div>
                </div>
                <div className="flex items-start space-x-3 text-sm">
                  <Database className="h-4 w-4 text-gray-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-medium text-gray-900">Subscriptions & Settings</span>
                    <p className="text-gray-600">Active subscriptions, project settings, and configurations</p>
                  </div>
                </div>
                <div className="flex items-start space-x-3 text-sm">
                  <FileText className="h-4 w-4 text-gray-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-medium text-gray-900">Immigration Tracking</span>
                    <p className="text-gray-600">Green card and H1B tracking records</p>
                  </div>
                </div>
                <div className="flex items-start space-x-3 text-sm">
                  <FileText className="h-4 w-4 text-gray-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-medium text-gray-900">Files & Attachments</span>
                    <p className="text-gray-600">All uploaded files, documents, and attachments</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Confirmation Input */}
            <div className="border-t border-gray-200 pt-6">
              <label className="block text-sm font-medium text-gray-900 mb-2">
                Type the project name to confirm deletion:
              </label>
              <p className="text-sm text-gray-600 mb-3">
                Please type <span className="font-mono font-semibold text-gray-900 bg-gray-100 px-2 py-0.5 rounded">{project.name}</span> to confirm
              </p>
              <input
                type="text"
                value={confirmationText}
                onChange={handleConfirmationChange}
                disabled={isDeleting}
                placeholder="Enter project name"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                autoComplete="off"
              />
              {confirmationText && !isConfirmed && (
                <p className="mt-2 text-sm text-red-600">
                  Project name does not match. Please type exactly: {project.name}
                </p>
              )}
              {isConfirmed && (
                <p className="mt-2 text-sm text-green-600 flex items-center">
                  <span className="mr-1">✓</span> Project name confirmed
                </p>
              )}
            </div>

            {/* Additional Warning */}
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <div className="flex items-start space-x-3">
                <AlertTriangle className="h-5 w-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h3 className="text-sm font-semibold text-yellow-900 mb-1">
                    Important Notes
                  </h3>
                  <ul className="text-sm text-yellow-800 space-y-1 list-disc list-inside">
                    <li>This action is irreversible and cannot be undone</li>
                    <li>All users will immediately lose access to the system</li>
                    <li>All data will be permanently deleted from the database</li>
                    <li>This deletion will be logged for audit purposes</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end space-x-3 p-6 border-t border-gray-200 flex-shrink-0">
          <button
            onClick={onClose}
            disabled={isDeleting}
            className="px-6 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            onClick={handleDelete}
            disabled={!isConfirmed || isDeleting}
            className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
          >
            {isDeleting ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                <span>Deleting...</span>
              </>
            ) : (
              <>
                <Trash2 className="h-4 w-4" />
                <span>Delete Project Permanently</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

