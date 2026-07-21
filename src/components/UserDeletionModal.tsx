import { useState, useEffect } from 'react';
import { X, AlertTriangle, Trash2 } from 'lucide-react';
import { UserDeletionSafetyService, type DryRunResult, type UserDeletionValidation } from '../services/userDeletionSafetyService';
import { UserDeletionService } from '../services/userDeletionService';
import { useAuth } from '../context/AuthContext';
import { useProject } from '../context/ProjectContext';
import type { UserWithoutPassword } from '../types/database';

interface UserDeletionModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetUser: UserWithoutPassword;
  onUserDeleted: () => void;
}

export default function UserDeletionModal({ isOpen, onClose, targetUser, onUserDeleted }: UserDeletionModalProps) {
  const { currentUser } = useAuth();
  const { currentProject } = useProject();
  
  const [step, setStep] = useState<'validation' | 'confirmation' | 'processing' | 'complete'>('validation');
  const [confirmationText, setConfirmationText] = useState('');
  const [acknowledgeIrreversible, setAcknowledgeIrreversible] = useState(false);
  const [validation, setValidation] = useState<UserDeletionValidation | null>(null);
  const [dryRunResult, setDryRunResult] = useState<DryRunResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletionResult, setDeletionResult] = useState<any>(null);

  // Reset state when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      setStep('validation');
      setConfirmationText('');
      setAcknowledgeIrreversible(false);
      setValidation(null);
      setDryRunResult(null);
      setError(null);
      setDeletionResult(null);
      performValidation();
    }
  }, [isOpen, targetUser.id]);

  const performValidation = async () => {
    if (!currentUser || !currentProject) return;

    setIsLoading(true);
    setError(null);

    try {
      // Perform validation
      const validationResult = await UserDeletionSafetyService.validateUserDeletion(
        targetUser.id,
        currentUser.id,
        currentProject.id
      );
      setValidation(validationResult);

      // If validation passes, perform dry run
      if (validationResult.isValid) {
        const dryRun = await UserDeletionSafetyService.performDryRun(
          targetUser.id,
          currentUser.id,
          currentProject.id
        );
        setDryRunResult(dryRun);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Validation failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleProceedToConfirmation = () => {
    if (validation?.isValid && dryRunResult?.canProceed) {
      setStep('confirmation');
    }
  };

  const handleConfirmDeletion = async () => {
    if (!currentUser || !currentProject) return;
    if (confirmationText !== 'DELETE' || !acknowledgeIrreversible) return;

    setStep('processing');
    setIsLoading(true);
    setError(null);

    try {
      const result = await UserDeletionService.deleteUserPermanently(
        targetUser.id,
        currentUser.id,
        currentProject.id,
        {
          reason: 'User deletion requested via admin interface',
          dryRun: false
        }
      );

      setDeletionResult(result);

      if (result.success) {
        setStep('complete');
        // Notify parent component
        setTimeout(() => {
          onUserDeleted();
          onClose();
        }, 3000);
      } else {
        setError(result.error || 'Deletion failed');
        setStep('confirmation');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Deletion failed');
      setStep('confirmation');
    } finally {
      setIsLoading(false);
    }
  };

  const canProceed = validation?.isValid && dryRunResult?.canProceed;
  const canConfirm = confirmationText === 'DELETE' && acknowledgeIrreversible;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999] p-4 m-0">
      <div className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex justify-between items-center p-6 border-b border-gray-200 flex-shrink-0">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-red-100 rounded-lg">
              <AlertTriangle className="h-6 w-6 text-red-600" />
            </div>
            <div>
              <h3 className="text-lg font-medium text-gray-900">Confirm Permanent Deletion</h3>
              <p className="text-sm text-gray-600">This action cannot be undone</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">

        {/* Validation Step */}
        {step === 'validation' && (
          <div className="space-y-4">

            {isLoading && (
              <div className="flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              </div>
            )}

            {error && (
              <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm text-red-700">{error}</p>
              </div>
            )}

            {validation && !isLoading && (
              <div className="space-y-4">
                {/* Show errors only if validation failed */}
                {validation.errors.length > 0 && (
                  <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                    <h4 className="font-medium text-red-800">Cannot Delete User</h4>
                    <ul className="mt-2 text-sm text-red-700 space-y-1">
                      {validation.errors.map((error, index) => (
                        <li key={index}>• {error}</li>
                      ))}
                    </ul>
                  </div>
                )}



              </div>
            )}

            {/* Footer */}
            <div className="flex justify-end space-x-3 p-6 border-t border-gray-200 flex-shrink-0">
              <button
                onClick={onClose}
                className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Cancel
              </button>
              {canProceed && (
                <button
                  onClick={handleProceedToConfirmation}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
                >
                  Proceed to Confirmation
                </button>
              )}
            </div>
          </div>
        )}

        {/* Confirmation Step */}
        {step === 'confirmation' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Warning Message */}
              <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                <div className="flex items-start space-x-3">
                  <AlertTriangle className="h-5 w-5 text-red-600 mt-0.5" />
                  <div>
                    <h4 className="font-medium text-red-800">Permanent Deletion Warning</h4>
                    <p className="text-sm text-red-700 mt-2">
                      You are about to permanently delete user <strong>{targetUser.email}</strong> from project{' '}
                      <strong>{currentProject?.display_name}</strong>. This action is irreversible — the user's account,
                      project membership, and related per-user records will be removed from the database and auth system.
                      This will immediately reduce the project's user count shown in the Super Admin dashboard.
                    </p>
                  </div>
                </div>
              </div>

            {/* Confirmation Requirements */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Type "DELETE" to confirm (case-sensitive):
                </label>
                <input
                  type="text"
                  value={confirmationText}
                  onChange={(e) => setConfirmationText(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500"
                  placeholder="DELETE"
                />
              </div>

              <div className="flex items-start space-x-3">
                <input
                  type="checkbox"
                  id="acknowledge"
                  checked={acknowledgeIrreversible}
                  onChange={(e) => setAcknowledgeIrreversible(e.target.checked)}
                  className="mt-1 h-4 w-4 text-red-600 focus:ring-red-500 border-gray-300 rounded"
                />
                <label htmlFor="acknowledge" className="text-sm text-gray-700">
                  I understand this action is irreversible and will permanently remove the user from the system
                </label>
              </div>
            </div>

              {error && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              )}

              {/* Footer */}
              <div className="flex justify-end space-x-3 mt-6 pt-6 border-t border-gray-200">
                <button
                  onClick={() => setStep('validation')}
                  className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  Back
                </button>
                <button
                  onClick={onClose}
                  className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmDeletion}
                  disabled={!canConfirm || isLoading}
                  className={`px-4 py-2 rounded-lg transition-colors flex items-center space-x-2 ${
                    canConfirm && !isLoading
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                  }`}
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Confirm Permanent Deletion</span>
                </button>
              </div>
            </div>
        )}

        {/* Processing Step */}
        {step === 'processing' && (
          <div className="text-center py-8">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600 mx-auto mb-4"></div>
            <h4 className="text-lg font-medium text-gray-900 mb-2">Deleting User...</h4>
            <p className="text-sm text-gray-600">
              Creating backup, revoking sessions, and removing user data...
            </p>
          </div>
        )}

        {/* Complete Step */}
        {step === 'complete' && deletionResult && (
          <div className="text-center py-8">
            <div className="p-3 bg-green-100 rounded-full w-16 h-16 mx-auto mb-4 flex items-center justify-center">
              <Trash2 className="h-8 w-8 text-green-600" />
            </div>
            <h4 className="text-lg font-medium text-gray-900 mb-2">User Deleted Successfully</h4>
            <div className="text-sm text-gray-600 space-y-1">
              <p>User <strong>{deletionResult.deletedUserEmail}</strong> has been permanently removed.</p>
              {deletionResult.backupId && (
                <p>Backup created: {deletionResult.backupId}</p>
              )}
              <p className="text-green-600 font-medium mt-4">
                Project counts updated. This window will close automatically.
              </p>
            </div>
          </div>
        )}

        </div>
      </div>
    </div>
  );
}
