import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { TrainFront, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getDefaultRouteForRole } from '../components/ProtectedRoute';

const DEPARTMENTS = ['Medical', 'Security', 'Electrical', 'Cleanliness', 'Catering'];
const LANGUAGES = ['English', 'Hindi', 'Tamil', 'Telugu', 'Malayalam'];

const RegisterPage = () => {
  const { register } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'passenger',
    department: 'Electrical',
    assignedStationCode: 'SA',
    preferredLanguage: 'English',
  });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        name: form.name,
        email: form.email,
        password: form.password,
        role: form.role,
        preferredLanguage: form.preferredLanguage,
      };
      if (form.role === 'staff') {
        payload.department = form.department;
        payload.assignedStationCode = form.assignedStationCode;
      }

      const createdUser = await register(payload);
      addToast({
        type: 'success',
        title: 'Account Created',
        message: `Welcome to RailMadad AI, ${createdUser.name}!`,
      });
      navigate(getDefaultRouteForRole(createdUser.role), { replace: true });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Registration Failed',
        message: err.response?.data?.message || 'Could not create account.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-rail-navy via-rail-slate to-rail-indigo flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
        <div className="bg-rail-navy text-white px-6 py-5 border-b border-white/10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rail-orange flex items-center justify-center">
            <TrainFront className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold">Register for RailMadad AI</h1>
            <p className="text-xs text-slate-300">Passenger, Station Staff & Divisional Admin Onboarding</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Priya Natarajan"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-rail-orange focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Preferred Language
              </label>
              <select
                value={form.preferredLanguage}
                onChange={(e) => setForm({ ...form, preferredLanguage: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-rail-orange focus:outline-none bg-white"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">Email Address</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="priya@example.com"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-rail-orange focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Min 6 characters"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-rail-orange focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">Role</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-rail-orange focus:outline-none bg-white"
              >
                <option value="passenger">Passenger</option>
                <option value="staff">Station / Dept Staff</option>
                <option value="admin">Divisional Admin</option>
              </select>
            </div>
          </div>

          {form.role === 'staff' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">Department</label>
                <select
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Assigned Station Code
                </label>
                <input
                  type="text"
                  required
                  value={form.assignedStationCode}
                  onChange={(e) => setForm({ ...form, assignedStationCode: e.target.value.toUpperCase() })}
                  placeholder="e.g. SA, BRC, NDLS"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg uppercase"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-rail-orange hover:bg-rail-amber text-white font-semibold text-sm shadow-md transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Creating Account...
              </>
            ) : (
              'Create Account'
            )}
          </button>

          <p className="text-center text-xs text-slate-600">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-rail-orange hover:underline">
              Sign in here
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
};

export default RegisterPage;
