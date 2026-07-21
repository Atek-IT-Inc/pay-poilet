import { useState, useEffect } from 'react';
import { 
  Mail, Save, Eye, EyeOff, TestTube, CheckCircle, 
  AlertTriangle, RefreshCw, Settings, Lock, User 
} from 'lucide-react';
import { supabase } from '../lib/supabase';

interface SMTPConfig {
  id?: string;
  username: string;
  app_password: string;
  smtp_host: string;
  smtp_port: number;
  use_tls: boolean;
  from_name: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export default function SuperAdminSMTPSettings() {
  const [config, setConfig] = useState<SMTPConfig>({
    username: '',
    app_password: '',
    smtp_host: 'smtp.gmail.com',
    smtp_port: 587,
    use_tls: true,
    from_name: 'PayPilot Super Admin',
    is_active: true
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadSMTPConfig();
  }, []);

  const loadSMTPConfig = async () => {
    try {
      setLoading(true);
      setError(null);

      const { data, error } = await supabase
        .from('super_admin_smtp_config')
        .select('*')
        .eq('is_active', true)
        .single();

      if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
        throw error;
      }

      if (data) {
        setConfig(data);
      }
    } catch (err) {
      console.error('Error loading SMTP config:', err);
      setError(err instanceof Error ? err.message : 'Failed to load SMTP configuration');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setError(null);
      setTestResult(null);

      // Validate required fields
      if (!config.username || !config.app_password) {
        throw new Error('Username and App Password are required');
      }

      console.log('Saving SMTP config:', {
        hasId: !!config.id,
        username: config.username,
        host: config.smtp_host
      });

      if (config.id) {
        // Update existing config
        const { error } = await supabase
          .from('super_admin_smtp_config')
          .update({
            username: config.username,
            app_password: config.app_password,
            smtp_host: config.smtp_host,
            smtp_port: config.smtp_port,
            use_tls: config.use_tls,
            from_name: config.from_name,
            updated_at: new Date().toISOString()
          })
          .eq('id', config.id);

        if (error) {
          console.error('Update error:', error);
          throw error;
        }
      } else {
        // Create new config
        const { data, error } = await supabase
          .from('super_admin_smtp_config')
          .insert([{
            username: config.username,
            app_password: config.app_password,
            smtp_host: config.smtp_host,
            smtp_port: config.smtp_port,
            use_tls: config.use_tls,
            from_name: config.from_name
          }])
          .select()
          .single();

        if (error) {
          console.error('Insert error:', error);
          throw error;
        }
        setConfig(data);
      }

      setTestResult({
        success: true,
        message: 'SMTP configuration saved successfully!'
      });
    } catch (err) {
      console.error('Error saving SMTP config:', err);
      const errorMessage = err instanceof Error ? err.message : 'Failed to save SMTP configuration';
      setError(errorMessage.includes('relation')
        ? 'Database table not found. Please ensure the super_admin_smtp_config table exists.'
        : errorMessage
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    try {
      setTesting(true);
      setTestResult(null);
      setError(null);

      console.log('Testing SMTP connection with config:', {
        host: config.smtp_host,
        port: config.smtp_port,
        username: config.username,
        use_tls: config.use_tls
      });

      // Call Supabase Edge Function to test SMTP connection
      const { data, error } = await supabase.functions.invoke('test-super-admin-smtp', {
        body: {
          smtp_config: {
            username: config.username,
            app_password: config.app_password,
            smtp_host: config.smtp_host,
            smtp_port: config.smtp_port,
            use_tls: config.use_tls,
            from_name: config.from_name
          },
          test_email: config.username // Send test email to self
        }
      });

      console.log('Edge Function response:', { data, error });

      if (error) {
        console.error('Edge Function error:', error);
        throw new Error(`Edge Function error: ${error.message || 'Unknown error'}`);
      }

      setTestResult({
        success: data?.success || false,
        message: data?.message || (data?.success ? 'SMTP connection test successful!' : 'SMTP connection test failed')
      });
    } catch (err) {
      console.error('Error testing SMTP connection:', err);
      const errorMessage = err instanceof Error ? err.message : 'Failed to test SMTP connection';
      setTestResult({
        success: false,
        message: errorMessage.includes('Failed to send a request')
          ? 'Edge Function not available. Please ensure the test-super-admin-smtp function is deployed.'
          : errorMessage
      });
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="h-8 w-8 animate-spin text-blue-600" />
        <span className="ml-2 text-gray-600">Loading SMTP configuration...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center space-x-3">
        <div className="p-2 bg-blue-100 rounded-lg">
          <Mail className="h-6 w-6 text-blue-600" />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Email Configuration</h2>
          <p className="text-gray-600">Configure SMTP settings for Super Admin email functionality</p>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="h-5 w-5 text-red-600" />
            <span className="text-red-800">{error}</span>
          </div>
        </div>
      )}

      {testResult && (
        <div className={`border rounded-lg p-4 ${
          testResult.success 
            ? 'bg-green-50 border-green-200' 
            : 'bg-red-50 border-red-200'
        }`}>
          <div className="flex items-center space-x-2">
            {testResult.success ? (
              <CheckCircle className="h-5 w-5 text-green-600" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-red-600" />
            )}
            <span className={testResult.success ? 'text-green-800' : 'text-red-800'}>
              {testResult.message}
            </span>
          </div>
        </div>
      )}

      {/* SMTP Configuration Form */}
      <div className="bg-white rounded-lg shadow border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900 flex items-center space-x-2">
            <Settings className="h-5 w-5" />
            <span>SMTP Configuration</span>
          </h3>
        </div>

        <div className="p-6 space-y-6">
          {/* Email Address */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <User className="inline h-4 w-4 mr-1" />
              Username (Email Address) *
            </label>
            <input
              type="email"
              required
              value={config.username}
              onChange={(e) => setConfig({ ...config, username: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="superadmin@yourdomain.com"
            />
            <p className="text-xs text-gray-500 mt-1">
              This email address will be used as the sender for all Super Admin emails
            </p>
          </div>

          {/* App Password */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Lock className="inline h-4 w-4 mr-1" />
              App Password *
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={config.app_password}
                onChange={(e) => setConfig({ ...config, app_password: e.target.value })}
                className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="Enter Gmail app password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Use Gmail app password for authentication. 
              <a 
                href="https://support.google.com/accounts/answer/185833" 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-blue-600 hover:text-blue-800 ml-1"
              >
                Learn how to create one
              </a>
            </p>
          </div>

          {/* From Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              From Name
            </label>
            <input
              type="text"
              value={config.from_name}
              onChange={(e) => setConfig({ ...config, from_name: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="PayPilot Super Admin"
            />
            <p className="text-xs text-gray-500 mt-1">
              This name will appear as the sender in email clients
            </p>
          </div>

          {/* SMTP Server Settings */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                SMTP Host
              </label>
              <input
                type="text"
                value={config.smtp_host}
                onChange={(e) => setConfig({ ...config, smtp_host: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="smtp.gmail.com"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                SMTP Port
              </label>
              <input
                type="number"
                value={config.smtp_port}
                onChange={(e) => setConfig({ ...config, smtp_port: parseInt(e.target.value) || 587 })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="587"
              />
            </div>
          </div>

          {/* TLS Setting */}
          <div className="flex items-center space-x-2">
            <input
              type="checkbox"
              id="use_tls"
              checked={config.use_tls}
              onChange={(e) => setConfig({ ...config, use_tls: e.target.checked })}
              className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
            />
            <label htmlFor="use_tls" className="text-sm font-medium text-gray-700">
              Use TLS/SSL encryption (recommended)
            </label>
          </div>

          {/* Actions */}
          <div className="flex flex-col md:flex-row md:justify-between gap-3 pt-4 border-t">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing || !config.username || !config.app_password}
              className={`w-full md:w-auto px-6 py-2 rounded-lg transition-colors flex items-center justify-center space-x-2 ${
                testing || !config.username || !config.app_password
                  ? 'bg-gray-400 text-white cursor-not-allowed'
                  : 'bg-gray-600 text-white hover:bg-gray-700'
              }`}
            >
              <TestTube className={`h-4 w-4 ${testing ? 'animate-pulse' : ''}`} />
              <span>{testing ? 'Testing...' : 'Test Connection'}</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !config.username || !config.app_password}
              className={`w-full md:w-auto px-6 py-2 rounded-lg transition-colors flex items-center justify-center space-x-2 ${
                saving || !config.username || !config.app_password
                  ? 'bg-gray-400 text-white cursor-not-allowed'
                  : 'bg-blue-600 text-white hover:bg-blue-700'
              }`}
            >
              <Save className={`h-4 w-4 ${saving ? 'animate-pulse' : ''}`} />
              <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
