import React, { useState } from 'react';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { useEHMP } from '../../context/EHMPContext';
import { Multiv8XLogo } from '../ui/Multiv8XLogo';

export function SuperAdminLoginScreen() {
  const { signInSuperAdmin, state } = useEHMP();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!password) {
      setError('Enter the super-admin password to continue.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await signInSuperAdmin(password);
      if (!result.ok) {
        setError(result.error || 'Invalid password. Access denied.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen multiv8x-obsidian-hero relative overflow-hidden flex items-center justify-center p-4 sm:p-6">
      <div className="absolute inset-0 multiv8x-grid-pattern pointer-events-none" aria-hidden="true" />

      <div className="relative z-10 w-full max-w-[440px]">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mb-7">
          <div className="w-14 h-14 rounded-2xl bg-[#14171D] border border-white/12 shadow-2xl flex items-center justify-center mb-4">
            <Multiv8XLogo variant="dark" size={30} />
          </div>
          <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-white">
            {state.settings.platformName || 'Multiv8X Technology'}
          </h1>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-slate-400 mt-1.5">
            Executive Control Plane
          </p>
        </div>

        {/* Sign-In Card */}
        <div className="bg-[#14171D]/95 border border-white/12 rounded-2xl shadow-2xl backdrop-blur-md p-6 sm:p-8">
          <div className="flex items-start justify-between gap-3 mb-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-white tracking-tight">
                Super-Admin Sign In
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Authorized platform operators only.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.06] border border-white/10 text-[11px] font-medium text-slate-300 whitespace-nowrap shrink-0">
              <ShieldCheck className="w-3.5 h-3.5 text-[#E52421]" />
              Operator Gate
            </span>
          </div>

          {error ? (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-500/35 bg-red-950/50 px-3.5 py-3 text-xs text-red-200"
            >
              <AlertCircle className="w-4 h-4 text-[#E52421] shrink-0 mt-0.5" />
              <span className="leading-relaxed">{error}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="super-admin-password"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Super-Admin Password
              </label>
              <div className="relative flex items-center">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 pointer-events-none" />
                <input
                  id="super-admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter operator password"
                  className="w-full pl-10 pr-11 py-2.5 rounded-lg bg-[#0B0D10] border border-white/12 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E52421] focus:ring-2 focus:ring-[#E52421]/25 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 text-slate-500 hover:text-slate-200 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#E52421] hover:bg-[#C81D1A] disabled:opacity-60 disabled:cursor-not-allowed px-4 py-2.5 text-sm font-semibold text-white transition-colors multiv8x-crimson-glow"
            >
              <span>{submitting ? 'Verifying access...' : 'Sign In to Control Plane'}</span>
              {!submitting ? <ArrowRight className="w-4 h-4" /> : null}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-white/10 flex items-center justify-between gap-3 text-[11px] text-slate-400">
            <span>Enterprise Health Infrastructure</span>
            <span className="font-mono text-slate-500">v{state.settings.defaultAppVersion}</span>
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-500 mt-5">
          Protected administrative console · Need access? Contact{' '}
          <span className="text-slate-400 font-medium">
            {state.settings.supportEmail || 'ops@multiv8x.com'}
          </span>
        </p>
      </div>
    </div>
  );
}
