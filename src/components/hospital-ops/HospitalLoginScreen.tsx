import React, { useMemo, useState } from 'react';
import { ChevronDown, Eye, EyeOff, KeyRound, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { getContrastText, isValidHexColor } from '../../services/formatters';
import { ROLE_LABELS } from '../../services/hospitalOpsStorage';
import { HospitalRecord } from '../../types/ehmp';
import { HospitalMark } from '../ui/HospitalMark';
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

  const primary = isValidHexColor(hospital.branding.primaryColor)
    ? hospital.branding.primaryColor
    : '#0B1628';
  const secondary = isValidHexColor(hospital.branding.secondaryColor)
    ? hospital.branding.secondaryColor
    : '#1E3A5F';
  const accent = isValidHexColor(hospital.branding.accentColor)
    ? hospital.branding.accentColor
    : '#1D4ED8';
  const primaryText = getContrastText(primary);
  const accentText = getContrastText(accent);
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
    <div className="min-h-screen bg-[#F5F7FA] flex flex-col">
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-screen">
        {/* Left White-Label Brand Panel */}
        <aside
          className="lg:col-span-5 p-8 sm:p-12 lg:p-14 flex flex-col justify-between relative overflow-hidden"
          style={{ backgroundColor: primary, color: primaryText }}
        >
          <div className="relative z-10 flex items-center gap-3.5">
            <HospitalMark
              name={displayName}
              logoDataUrl={hospital.branding.logoDataUrl}
              primaryColor={secondary}
              size="lg"
            />
            <div className="min-w-0">
              <p className="font-display font-semibold text-base sm:text-lg leading-tight truncate">
                {displayName}
              </p>
              <p className="text-xs opacity-75 truncate mt-0.5">
                {hospital.branding.tagline || `${hospital.city}, ${hospital.country}`}
              </p>
            </div>
          </div>

          <div className="relative z-10 my-12 lg:my-0 space-y-5 max-w-md">
            <div className="w-10 h-0.5 rounded-full" style={{ backgroundColor: accent }} />
            <h1 className="font-display font-semibold text-2xl sm:text-3xl leading-tight tracking-tight [text-wrap:balance]">
              {hospital.branding.loginHeadline || `${displayName} Staff Portal`}
            </h1>
            <p className="text-sm sm:text-[15px] opacity-80 leading-relaxed">
              {hospital.branding.loginSubtext ||
                'Sign in with your assigned Staff ID and password to access authorized clinical, diagnostic, pharmacy, and billing operations.'}
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs opacity-80">
              <span className="inline-flex items-center gap-1.5 font-mono">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                {hospital.tenantCode}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {hospital.city}, {hospital.country}
              </span>
            </div>
          </div>

          <div className="relative z-10 pt-6 border-t border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs opacity-75">
            <span className="truncate">
              Support: {hospital.branding.supportEmail || hospital.email}
            </span>
            <span className="font-mono shrink-0">{hospital.currency} Portal</span>
          </div>
        </aside>

        {/* Right Staff Authentication Form */}
        <main className="lg:col-span-7 bg-white flex flex-col">
          <div className="px-6 sm:px-10 py-5 flex items-center justify-between border-b border-slate-100">
            <p className="text-xs font-medium text-slate-500">
              Authorized Staff Access · <span className="font-mono text-slate-700">{hospital.tenantCode}</span>
            </p>
            <NetworkSyncStatusPill />
          </div>

          <div className="flex-1 flex items-center justify-center px-6 sm:px-10 py-12">
            <div className="w-full max-w-md space-y-8">
              <div className="space-y-2">
                <h2 className="font-display text-2xl font-semibold text-[#0F172A] tracking-tight">
                  Staff Sign In
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Select your name and enter your password to access your role-scoped workspace at{' '}
                  <strong className="font-medium text-[#0F172A]">{displayName}</strong>.
                </p>
              </div>

              {hospital.status === 'suspended' ? (
                <div
                  role="alert"
                  className="p-5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-900"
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
                        className="block text-sm font-medium text-slate-700"
                      >
                        Select Staff Member
                      </label>
                      <div className="relative">
                        <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                          className={`w-full appearance-none pl-9 pr-9 py-2.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 ${
                            staffId ? 'text-[#0F172A] font-medium' : 'text-slate-500'
                          }`}
                        >
                          <option value="">Select your name...</option>
                          {activeStaffMembers.map((member) => (
                            <option
                              key={member.id}
                              value={member.employeeCode}
                              className="text-[#0F172A]"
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
                        className="block text-sm font-medium text-slate-700"
                      >
                        Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                          className="w-full pl-9 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-md placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {error ? (
                      <div
                        role="alert"
                        className="text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-md px-3.5 py-2.5 leading-relaxed"
                      >
                        {error}
                      </div>
                    ) : null}

                    <button
                      type="submit"
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-sm font-medium transition-opacity hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-offset-2"
                      style={{
                        backgroundColor: accent,
                        color: accentText,
                      }}
                    >
                      <KeyRound className="w-4 h-4 shrink-0" />
                      <span>Sign In to Hospital Workspace</span>
                    </button>
                  </form>

                  <div className="pt-5 border-t border-slate-200">
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Hospital Administrators: Select your name and sign in with your default administrator password. Forgot your password? Contact your hospital administrator to issue a reset.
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
