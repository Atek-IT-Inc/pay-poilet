import { useState, useEffect } from 'react';
import { Clock, CheckCircle, XCircle, AlertTriangle } from 'lucide-react';
import { subscriptionService } from '../services/subscriptionService';
import { RenewalReminderStatus as ReminderStatus } from '../types/database';

interface RenewalReminderStatusProps {
  subscriptionId: string;
  daysRemaining?: number;
  className?: string;
}

export default function RenewalReminderStatus({ 
  subscriptionId, 
  daysRemaining, 
  className = '' 
}: RenewalReminderStatusProps) {
  const [reminderStatus, setReminderStatus] = useState<ReminderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadReminderStatus();
  }, [subscriptionId]);

  const loadReminderStatus = async () => {
    try {
      setLoading(true);
      setError(null);
      const status = await subscriptionService.getRenewalReminderStatus(subscriptionId);
      setReminderStatus(status);
    } catch (err: any) {
      console.error('Failed to load reminder status:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return '';
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getReminderIcon = (sent: boolean, daysThreshold: number) => {
    if (!daysRemaining) return <Clock className="h-3 w-3 text-gray-400" />;
    
    if (sent) {
      return <CheckCircle className="h-3 w-3 text-green-500" />;
    } else if (daysRemaining <= daysThreshold) {
      return <AlertTriangle className="h-3 w-3 text-orange-500" />;
    } else {
      return <Clock className="h-3 w-3 text-gray-400" />;
    }
  };

  const getReminderText = (sent: boolean, sentAt?: string, daysThreshold?: number) => {
    if (sent && sentAt) {
      return `Sent ${formatDate(sentAt)}`;
    } else if (daysRemaining && daysThreshold && daysRemaining <= daysThreshold) {
      return 'Due to send';
    } else {
      return 'Not sent';
    }
  };

  if (loading) {
    return (
      <div className={`text-xs text-gray-500 ${className}`}>
        <div className="animate-pulse">Loading reminders...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`text-xs text-red-500 ${className}`}>
        <div className="flex items-center space-x-1">
          <XCircle className="h-3 w-3" />
          <span>Error loading</span>
        </div>
      </div>
    );
  }

  if (!reminderStatus) {
    return null;
  }

  return (
    <div className={`text-xs space-y-1 ${className}`}>
      <div className="font-medium text-gray-700 mb-1">
        Renewal Reminders ({reminderStatus.total_reminders_sent || 0} sent)
      </div>
      
      {/* 10 Days Reminder */}
      <div className="flex items-center space-x-2">
        {getReminderIcon(reminderStatus.reminder_10_days_sent || false, 10)}
        <span className="text-gray-600">
          10 days: {getReminderText(
            reminderStatus.reminder_10_days_sent || false, 
            reminderStatus.reminder_10_days_sent_at,
            10
          )}
        </span>
      </div>

      {/* 5 Days Reminder */}
      <div className="flex items-center space-x-2">
        {getReminderIcon(reminderStatus.reminder_5_days_sent || false, 5)}
        <span className="text-gray-600">
          5 days: {getReminderText(
            reminderStatus.reminder_5_days_sent || false, 
            reminderStatus.reminder_5_days_sent_at,
            5
          )}
        </span>
      </div>

      {/* 3 Days Reminder */}
      <div className="flex items-center space-x-2">
        {getReminderIcon(reminderStatus.reminder_3_days_sent || false, 3)}
        <span className="text-gray-600">
          3 days: {getReminderText(
            reminderStatus.reminder_3_days_sent || false, 
            reminderStatus.reminder_3_days_sent_at,
            3
          )}
        </span>
      </div>

      {reminderStatus.last_reminder_type && (
        <div className="text-xs text-blue-600 mt-2">
          Last: {reminderStatus.last_reminder_type.replace('_', ' ')} reminder
        </div>
      )}
    </div>
  );
}
