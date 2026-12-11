import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { TrainFront, ShieldAlert, BarChart3, LogOut, Radio, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

const Navbar = () => {
  const { user, logout } = useAuth();
  const { isConnected } = useSocket();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  if (!user) return null;

  const navLinks = [];
  if (user.role === 'passenger' || user.role === 'admin') {
    navLinks.push({ to: '/passenger', label: 'Passenger Desk', icon: TrainFront });
  }
  if (user.role === 'staff' || user.role === 'admin') {
    navLinks.push({ to: '/staff', label: 'Staff War Room', icon: ShieldAlert });
  }
  if (user.role === 'admin') {
    navLinks.push({ to: '/admin', label: 'Divisional Analytics', icon: BarChart3 });
  }

  return (
    <header className="bg-rail-navy text-white shadow-lg border-b border-white/10 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-lg bg-rail-orange flex items-center justify-center shadow-md group-hover:bg-rail-amber transition-colors">
              <TrainFront className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold tracking-tight text-base sm:text-lg leading-none">
                  RailMadad <span className="text-rail-orange">AI</span>
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-slate-200">
                  <Radio className={`w-2.5 h-2.5 ${isConnected ? 'text-emerald-400 animate-pulse' : 'text-slate-400'}`} />
                  {isConnected ? 'Live' : 'Offline'}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 hidden md:block">
                Next-Gen Railway Incident Command
              </p>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1.5">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? 'bg-rail-orange text-white shadow-sm'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2.5 bg-white/10 px-3 py-1.5 rounded-lg border border-white/10">
            <UserCheck className="w-4 h-4 text-rail-orange shrink-0" />
            <div className="text-right leading-tight">
              <p className="text-xs font-semibold text-white">{user.name}</p>
              <p className="text-[10px] text-slate-300 uppercase tracking-wide">
                {user.role}
                {user.role === 'staff' && user.department
                  ? ` • ${user.department} (${user.assignedStationCode})`
                  : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white/10 hover:bg-red-600/90 text-white transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>

      {/* Mobile navigation row */}
      {navLinks.length > 1 && (
        <div className="md:hidden border-t border-white/10 px-4 py-2 flex items-center gap-2 overflow-x-auto">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                  active ? 'bg-rail-orange text-white' : 'bg-white/10 text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </Link>
            );
          })}
        </div>
      )}
    </header>
  );
};

export default Navbar;
