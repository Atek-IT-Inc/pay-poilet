import React, { useState } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { Lock, User, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import FirstLoginModal from '../components/FirstLoginModal';
import logoImage from '../assets/logo.png';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showFirstLogin, setShowFirstLogin] = useState(false);
  const [isProjectSuspendedError, setIsProjectSuspendedError] = useState(false);
  const [firstLoginData, setFirstLoginData] = useState<{
    userEmail: string;
    tempPassword: string;
  } | null>(null);
  const { isAuthenticated, login, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center">
        <div className="text-white text-xl">Loading...</div>
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/" />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    setIsProjectSuspendedError(false);

    const result = await login(email, password);

    if (!result.success) {
      if (result.error === 'FIRST_LOGIN_REQUIRED') {
        setFirstLoginData({
          userEmail: result.userEmail || email,
          tempPassword: result.tempPassword || ''
        });
        setShowFirstLogin(true);
      } else {
        const errorMessage = result.error || 'Login failed';
        setError(errorMessage);

        // Check if this is a project suspension error
        if (errorMessage.includes('Project Suspended') ||
            errorMessage.includes('project is currently suspended') ||
            errorMessage.includes('subscription expiry')) {
          setIsProjectSuspendedError(true);
        }
      }
    }

    setIsLoading(false);
  };

  const handleFirstLoginSuccess = () => {
    setShowFirstLogin(false);
    setFirstLoginData(null);
    setIsProjectSuspendedError(false);
    // The user will need to login again with their new password
    setError('Password updated successfully! Please login with your new password.');
  };

  const handleInputChange = () => {
    // Clear error states when user starts typing
    if (error) {
      setError('');
      setIsProjectSuspendedError(false);
    }
  };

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
          <p className="mt-4 text-slate-400 text-sm">Sign in to your account</p>
        </div>
        
        <div className="bg-white rounded-lg shadow-xl p-8">
          <form className="space-y-6" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700">
                Email
              </label>
              <div className="mt-1 relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <User className="h-5 w-5 text-gray-400" />
                </div>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    handleInputChange();
                  }}
                  className="appearance-none block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md placeholder-gray-400 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                  placeholder="Enter your email"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                Password
              </label>
              <div className="mt-1 relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Lock className="h-5 w-5 text-gray-400" />
                </div>
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    handleInputChange();
                  }}
                  className="appearance-none block w-full pl-10 pr-10 py-2 border border-gray-300 rounded-md placeholder-gray-400 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                  placeholder="Enter password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="text-red-600 text-sm text-center bg-red-50 p-2 rounded">
                {error}
              </div>
            )}



            <button
              type="submit"
              disabled={isLoading}
              className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? 'Signing in...' : 'Sign in'}
            </button>

            {!isProjectSuspendedError && (
              <div className="text-center">
                <Link
                  to="/forgot-password"
                  className="text-sm text-blue-600 hover:text-blue-500 transition-colors"
                >
                  Forgot your password?
                </Link>
              </div>
            )}
          </form>
        </div>
      </div>

      {/* First Login Modal */}
      {showFirstLogin && firstLoginData && (
        <FirstLoginModal
          isOpen={showFirstLogin}
          onClose={() => setShowFirstLogin(false)}
          onSuccess={handleFirstLoginSuccess}
          userEmail={firstLoginData.userEmail}
          tempPassword={firstLoginData.tempPassword}
        />
      )}
    </div>
  );
}