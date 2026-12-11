import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { TrainFront, Lock, Mail, Loader2, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getDefaultRouteForRole } from '../components/ProtectedRoute';

const DEMO_ACCOUNTS = [
  { label: 'Passenger', email: 'passenger@railmadad.in', password: 'Password123!' },
  { label: 'Staff (Electrical • SA)', email: 'electrical.sa@railmadad.in', password: 'Password123!' },
  { label: 'Staff (Cleanliness • SA)', email: 'cleanliness.sa@railmadad.in', password: 'Password123!' },
  { label: 'Divisional Admin', email: 'admin@railmadad.in', password: 'Password123!' },
];

const LoginPage = () => {
  const { login } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const loggedInUser = await login(email, password);
      addToast({
        type: 'success',
        title: `Welcome, ${loggedInUser.name}`,
        message: `Signed in to RailMadad AI (${loggedInUser.role.toUpperCase()} portal).`,
      });
      navigate(getDefaultRouteForRole(loggedInUser.role), { replace: true });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Sign In Failed',
        message: err.response?.data?.message || 'Invalid credentials or server unreachable.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-rail-navy via-rail-slate to-rail-indigo flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
        <div className="bg-rail-navy text-white px-6 py-6 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-rail-orange flex items-center justify-center shadow-lg">
              <TrainFront className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">
                RailMadad <span className="text-rail-orange">AI</span>
              </h1>
              <p className="text-xs text-slate-300">Next-Gen Railway Incident Command System</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@railmadad.in"
                className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rail-orange focus:border-rail-orange"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rail-orange focus:border-rail-orange"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-rail-orange hover:bg-rail-amber text-white font-semibold text-sm shadow-md transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Signing In...
              </>
            ) : (
              'Sign In to Command Portal'
            )}
          </button>

          <div className="pt-3 border-t border-slate-100">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-2">
              <Sparkles className="w-3.5 h-3.5 text-rail-orange" />
              Quick-Fill Seeded RBAC Accounts
            </p>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.password);
                  }}
                  className="text-left px-2.5 py-2 rounded-lg border border-slate-200 hover:border-rail-orange hover:bg-orange-50/50 transition-colors"
                >
                  <p className="text-xs font-semibold text-slate-800">{acc.label}</p>
                  <p className="text-[10px] text-slate-500 truncate">{acc.email}</p>
                </button>
              ))}
            </div>
          </div>

          <p className="text-center text-xs text-slate-600 pt-2">
            New passenger or staff member?{' '}
            <Link to="/register" className="font-semibold text-rail-orange hover:underline">
              Create an account
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
};

export default LoginPage;
