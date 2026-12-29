import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { isValidHexColor } from '../../services/formatters';
import { ROLE_LABELS } from '../../services/hospitalOpsStorage';
import { HospitalRecord } from '../../types/ehmp';
import { HospitalMark } from '../ui/HospitalMark';
import { Multiv8XLogo } from '../ui/Multiv8XLogo';
import { NetworkSyncStatusPill } from '../ui/NetworkSyncStatusPill';
import { ToastContainer } from '../ui/ToastContainer';

interface HospitalLoginScreenProps {
  hospital: HospitalRecord;
}

export function HospitalLoginScreen({ hospital }: HospitalLoginScreenProps) {
  const { signInPortalStaff, activeData } = useHospitalOps();
  const [staffId, setStaffId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const activeStaffMembers = useMemo(() => {
    const list = activeData?.staff ?? [];
    return list
      .filter((member) => member.status === 'active')
      .sort((a, b) => {
        if (a.role === 'hospital_admin' && b.role !== 'hospital_admin') return -1;
        if (b.role === 'hospital_admin' && a.role !== 'hospital_admin') return 1;
        return a.employeeCode.localeCompare(b.employeeCode);
      });
  }, [activeData?.staff]);

  const hasCustomLogo = Boolean(hospital.branding.logoDataUrl);
  const secondary = isValidHexColor(hospital.branding.secondaryColor)
    ? hospital.branding.secondaryColor
    : '#1E222A';
  const displayName = hospital.branding.displayName?.trim() || hospital.name;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedId = staffId.trim();
    if (!cleanedId) {
      setError('Select your name from the staff list.');
      return;
    }
    if (!password) {
      setError('Enter your account password.');
      return;
    }
    const res = signInPortalStaff(cleanedId, password);
    if (!res.ok) {
      setError(res.error ?? 'Unable to sign in. Verify your selected account and password.');
      return;
    }
    setError('');
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-screen">
        {/* Left Atmospheric Obsidian-Crimson Brand Showcase */}
        <aside className="lg:col-span-5 multiv8x-obsidian-hero text-white p-8 sm:p-12 lg:p-14 flex flex-col justify-between relative overflow-hidden border-r border-white/[0.08]">
          <div
            className="absolute inset-0 multiv8x-grid-pattern opacity-80 pointer-events-none"
            aria-hidden="true"
          />

          {/* Top Brand Lockup */}
          <div className="relative z-10 flex items-center gap-3.5">
            {hasCustomLogo ? (
              <HospitalMark
                name={displayName}
                logoDataUrl={hospital.branding.logoDataUrl}
                primaryColor={secondary}
                size="lg"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-white/[0.06] border border-white/[0.1] flex items-center justify-center shrink-0">
                <Multiv8XLogo variant="dark" size={26} />
              </div>
            )}
            <div className="min-w-0">
              <p className="font-display font-bold text-base sm:text-lg leading-tight tracking-tight truncate">
                {displayName}
              </p>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                {hospital.branding.tagline || `${hospital.city}, ${hospital.country}`}
              </p>
            </div>
          </div>

          {/* Editorial Headline Showcase */}
          <div className="relative z-10 my-12 lg:my-0 space-y-6 max-w-md">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
              <ShieldCheck className="w-4 h-4 text-[#E52421] shrink-0" />
              <span className="font-mono">{hospital.tenantCode}</span>
              <span className="text-white/30" aria-hidden="true">·</span>
              <span>
                {hospital.city}, {hospital.country}
              </span>
            </div>

            <h1 className="font-display font-bold text-3xl sm:text-[40px] leading-[1.08] tracking-tight text-white [text-wrap:balance]">
              {hospital.branding.loginHeadline || 'Precision Clinical Infrastructure.'}
            </h1>

            <p className="text-sm sm:text-[15px] text-slate-300 leading-relaxed">
              {hospital.branding.loginSubtext ||
                'Unified clinical care, diagnostics, dispensary, POS billing, and emergency workflows engineered for zero-latency hospital operations.'}
            </p>

            <div className="pt-2 border-t border-white/[0.08] flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
              <span>Role-scoped access</span>
              <span className="text-white/25" aria-hidden="true">·</span>
              <span>Offline-ready sync</span>
              <span className="text-white/25" aria-hidden="true">·</span>
              <span className="font-mono">{hospital.currency} billing</span>
            </div>
          </div>

          {/* Powered By Multiv8X Footer */}
          <div className="relative z-10 pt-6 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs text-slate-300">
              <Multiv8XLogo variant="dark" size={16} />
              <span className="font-medium">Powered by Multiv8X Technology</span>
            </div>
            <span className="text-xs text-slate-400 truncate">
              {hospital.branding.supportEmail || hospital.email}
            </span>
          </div>
        </aside>

        {/* Right High-Contrast Staff Authentication Surface */}
        <main className="lg:col-span-7 bg-[#F8FAFC] flex flex-col">
          <div className="px-6 sm:px-10 py-5 flex items-center justify-between bg-white border-b border-slate-200/80">
            <p className="text-xs font-medium text-slate-500">
              Authorized Staff Access
              <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
              <span className="font-mono text-[#14171D]">{hospital.tenantCode}</span>
            </p>
            <NetworkSyncStatusPill />
          </div>

          <div className="flex-1 flex items-center justify-center px-6 sm:px-10 py-12">
            <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 sm:p-9 shadow-sm space-y-7">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <h2 className="font-display text-2xl font-bold text-[#14171D] tracking-tight">
                    Staff Sign In
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Select your name and enter your password to enter{' '}
                    <strong className="font-semibold text-[#14171D]">{displayName}</strong>.
                  </p>
                </div>
                {hasCustomLogo ? (
                  <HospitalMark
                    name={displayName}
                    logoDataUrl={hospital.branding.logoDataUrl}
                    primaryColor="#14171D"
                    size="md"
                  />
                ) : (
                  <Multiv8XLogo variant="light" size={24} className="mt-1" />
                )}
              </div>

              {hospital.status === 'suspended' ? (
                <div
                  role="alert"
                  className="p-5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900"
                >
                  <p className="font-semibold">Portal Temporarily Suspended</p>
                  <p className="mt-1.5 text-xs text-red-800 leading-relaxed">
                    Access to this hospital workspace is currently paused. Please contact your hospital administrator or support at{' '}
                    <strong>{hospital.branding.supportEmail || hospital.email}</strong>.
                  </p>
                </div>
              ) : (
                <>
                  <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="portal-staff-id"
                        className="block text-sm font-semibold text-[#14171D]"
                      >
                        Select Staff Member
                      </label>
                      <div className="relative">
                        <UserCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <select
                          id="portal-staff-id"
                          value={staffId}
                          onChange={(e) => {
                            setStaffId(e.target.value);
                            if (error) setError('');
                          }}
                          autoComplete="username"
                          autoFocus
                          aria-required="true"
                          className={`w-full appearance-none pl-10 pr-9 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#E52421] focus:ring-2 focus:ring-[#E52421]/15 transition-colors ${
                            staffId ? 'text-[#14171D] font-medium' : 'text-slate-500'
                          }`}
                        >
                          <option value="">Select your name...</option>
                          {activeStaffMembers.map((member) => (
                            <option
                              key={member.id}
                              value={member.employeeCode}
                              className="text-[#14171D]"
                            >
                              {member.name} — {ROLE_LABELS[member.role] ?? member.role}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                      {activeStaffMembers.length === 0 ? (
                        <p className="text-xs text-amber-700">
                          No active staff accounts are registered for this hospital yet.
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          {activeStaffMembers.length} active staff{' '}
                          {activeStaffMembers.length === 1 ? 'account' : 'accounts'} available
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="portal-staff-password"
                        className="block text-sm font-semibold text-[#14171D]"
                      >
                        Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="portal-staff-password"
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (error) setError('');
                          }}
                          placeholder="Enter your password"
                          autoComplete="current-password"
                          className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-lg placeholder:text-slate-400 focus:outline-none focus:border-[#E52421] focus:ring-2 focus:ring-[#E52421]/15 transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#14171D] rounded"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {error ? (
                      <div
                        role="alert"
                        className="text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 leading-relaxed"
                      >
                        {error}
                      </div>
                    ) : null}

                    <button
                      type="submit"
                      className="group w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-semibold text-white bg-[#E52421] hover:bg-[#C81D1A] multiv8x-crimson-glow transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E52421] active:scale-[0.99]"
                    >
                      <span>Sign In to Hospital Workspace</span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 shrink-0" />
                    </button>
                  </form>

                  <div className="pt-5 border-t border-slate-200">
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Hospital Administrators sign in with their default administrator password. Forgot your password? Contact your hospital administrator to issue a reset.
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        </main>
      </div>

      <ToastContainer />
    </div>
  );
}
