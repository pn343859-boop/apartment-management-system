import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LanguageSelector } from '../../components/layout/LanguageSelector';
import apiClient from '../../services/api.client';
import {
  ShieldCheck,
  MapPin,
  Building2,
  User,
  Mail,
  Lock,
  Loader2,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';

interface RegisteredWorkspace {
  adminId: string;
  user: {
    id: string;
    name: string;
    email: string;
    building: {
      id: string;
      name: string;
      code: string;
      location: string;
    };
  };
}

export const AdminRegisterPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [location, setLocation] = useState('');
  const [apartmentName, setApartmentName] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<RegisteredWorkspace | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim().toLowerCase();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailPattern.test(trimmedEmail)) {
      setError('Please enter a valid email address');
      return;
    }

    if (password.length < 6 || password.trim().length < 6) {
      setError('Password must be at least 6 characters long');
      return;
    }

    if (password !== confirmPassword) {
      setError('Password and confirm password do not match');
      return;
    }

    setLoading(true);
    try {
      const response = await apiClient.post('/auth/admin/register', {
        location: location.trim(),
        apartmentName: apartmentName.trim(),
        fullName: fullName.trim(),
        email: trimmedEmail,
        password,
        confirmPassword,
      });

      setSuccessData(response.data.data);
    } catch (err: any) {
      const apiMsg =
        err.response?.data?.message ||
        err.response?.data?.errors?.[0]?.message ||
        'Registration failed. Please check your details and try again.';
      setError(apiMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center py-10 sm:px-6 lg:px-8 relative">
      {/* Top Floating Language Selector */}
      <div className="absolute top-4 right-4 sm:top-6 sm:right-8 z-20">
        <LanguageSelector variant="compact" />
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="flex justify-center">
          <div className="w-12 h-12 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-400">
            <ShieldCheck className="w-7 h-7" />
          </div>
        </div>
        <h2 className="mt-4 text-center text-2xl font-bold tracking-tight text-white">
          {t('auth.createAdminTitle', 'Create Admin Account')}
        </h2>
        <p className="mt-1 text-center text-sm text-slate-400">
          {t(
            'auth.createAdminSubtitle',
            'Register your apartment building and launch an isolated admin workspace'
          )}
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="bg-slate-800/90 border border-slate-700 py-8 px-6 shadow-xl rounded-2xl sm:px-10">
          {successData ? (
            <div className="space-y-5 text-center">
              <div className="mx-auto w-14 h-14 rounded-full bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div>
                <h3 className="text-lg font-bold text-white">
                  {t('auth.registerSuccessTitle', 'Registration Successful!')}
                </h3>
                <p className="mt-1.5 text-xs text-slate-300">
                  {t(
                    'auth.registerSuccessDesc',
                    'Your administrator account and dedicated apartment workspace have been created.'
                  )}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-700 text-left space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Apartment:</span>
                  <span className="font-semibold text-white">
                    {successData.user.building.name} ({successData.user.building.code})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Location:</span>
                  <span className="font-medium text-slate-200">
                    {successData.user.building.location}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Admin Name:</span>
                  <span className="font-medium text-slate-200">{successData.user.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Email:</span>
                  <span className="font-medium text-sky-400">{successData.user.email}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => navigate('/admin/login')}
                className="w-full flex justify-center items-center py-2.5 px-4 rounded-lg text-sm font-semibold text-white bg-sky-600 hover:bg-sky-500 transition-colors shadow-lg shadow-sky-600/20 cursor-pointer"
              >
                <span>{t('auth.goToAdminLogin', 'Proceed to Admin Login')}</span>
                <ArrowRight className="w-4 h-4 ml-2" />
              </button>
            </div>
          ) : (
            <>
              {error && (
                <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                  {error}
                </div>
              )}

              <form className="space-y-4" onSubmit={handleSubmit}>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    {t('auth.location', 'Location')}
                  </label>
                  <div className="mt-1.5 relative rounded-lg shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Indiranagar, Bengaluru"
                      className="block w-full pl-9 pr-3 py-2.5 bg-slate-900/60 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    {t('auth.apartmentName', 'Apartment / Building Name')}
                  </label>
                  <div className="mt-1.5 relative rounded-lg shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={apartmentName}
                      onChange={(e) => setApartmentName(e.target.value)}
                      placeholder="Blue Residency"
                      className="block w-full pl-9 pr-3 py-2.5 bg-slate-900/60 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    {t('auth.fullName', 'Admin Full Name')}
                  </label>
                  <div className="mt-1.5 relative rounded-lg shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                      <User className="w-4 h-4" />
                    </div>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ananya Sharma"
                      className="block w-full pl-9 pr-3 py-2.5 bg-slate-900/60 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    {t('common.email', 'Email Address')}
                  </label>
                  <div className="mt-1.5 relative rounded-lg shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                      <Mail className="w-4 h-4" />
                    </div>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@blueresidency.com"
                      className="block w-full pl-9 pr-3 py-2.5 bg-slate-900/60 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    {t('auth.password', 'Password')}
                  </label>
                  <div className="mt-1.5 relative rounded-lg shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="block w-full pl-9 pr-3 py-2.5 bg-slate-900/60 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    {t('auth.confirmPassword', 'Confirm Password')}
                  </label>
                  <div className="mt-1.5 relative rounded-lg shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="block w-full pl-9 pr-3 py-2.5 bg-slate-900/60 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex justify-center items-center py-2.5 px-4 rounded-lg text-sm font-semibold text-white bg-sky-600 hover:bg-sky-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-sky-500 disabled:opacity-50 transition-colors shadow-lg shadow-sky-600/20 cursor-pointer mt-2"
                >
                  {loading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                      <span>{t('auth.createAccount', 'Create Admin Account')}</span>
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-slate-700/80 text-center space-y-2">
                <div>
                  <Link
                    to="/admin/login"
                    className="text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors"
                  >
                    {t('auth.alreadyAdmin', 'Already have an Admin account? Sign In →')}
                  </Link>
                </div>
                <div>
                  <Link
                    to="/user/login"
                    className="text-xs text-slate-400 hover:text-sky-400 transition-colors"
                  >
                    Resident, Staff, or Security? Access User Login →
                  </Link>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminRegisterPage;
