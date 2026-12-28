import React from 'react';
import {
  Calendar,
  FileText,
  FlaskConical,
  LayoutDashboard,
  Lock,
  Pill,
  Receipt,
  Users,
} from 'lucide-react';
import { getContrastText, isValidHexColor } from '../../services/formatters';
import { HospitalBranding } from '../../types/ehmp';
import { HospitalMark } from '../ui/HospitalMark';

interface BrandingPreviewProps {
  hospitalName: string;
  branding: HospitalBranding;
  mode: 'login' | 'dashboard';
}

export function BrandingPreview({ hospitalName, branding, mode }: BrandingPreviewProps) {
  const primary = isValidHexColor(branding.primaryColor) ? branding.primaryColor : '#0B1628';
  const secondary = isValidHexColor(branding.secondaryColor) ? branding.secondaryColor : '#1E3A5F';
  const accent = isValidHexColor(branding.accentColor) ? branding.accentColor : '#1D4ED8';
  const primaryText = getContrastText(primary);
  const accentText = getContrastText(accent);
  const displayName = branding.displayName.trim() || hospitalName;

  if (mode === 'login') {
    return (
      <div className="rounded-lg border border-slate-200 overflow-hidden bg-white">
        {/* Mock Browser Chrome */}
        <div className="flex items-center justify-between px-3.5 py-2 bg-slate-100 border-b border-slate-200 text-[11px] text-slate-500">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
          </div>
          <span className="font-mono text-slate-600 truncate max-w-[260px]">
            https://portal.{displayName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'hospital'}.ehmp.app/login
          </span>
          <span className="text-[10px] text-slate-400">Preview</span>
        </div>

        {/* Split White-Label Login Screen */}
        <div className="grid grid-cols-1 md:grid-cols-12 min-h-[380px]">
          <div
            className="md:col-span-5 p-7 flex flex-col justify-between"
            style={{ backgroundColor: primary, color: primaryText }}
          >
            <div className="flex items-center gap-3">
              <HospitalMark
                name={displayName}
                logoDataUrl={branding.logoDataUrl}
                primaryColor={secondary}
                size="md"
              />
              <div className="min-w-0">
                <p className="font-display font-semibold text-sm leading-tight truncate">
                  {displayName}
                </p>
                <p className="text-[11px] opacity-75 truncate mt-0.5">
                  {branding.tagline || 'Healthcare Portal'}
                </p>
              </div>
            </div>

            <div className="my-8 space-y-2.5">
              <div
                className="w-9 h-1 rounded-full"
                style={{ backgroundColor: accent }}
              />
              <h4 className="font-display font-semibold text-lg leading-snug">
                {branding.loginHeadline || 'Hospital Staff Workspace'}
              </h4>
              <p className="text-xs opacity-80 leading-relaxed">
                {branding.loginSubtext || 'Sign in with your authorized institutional account.'}
              </p>
            </div>

            <p className="text-[11px] opacity-65 truncate">
              Support: {branding.supportEmail || 'helpdesk@hospital.example'}
            </p>
          </div>

          <div className="md:col-span-7 p-7 flex flex-col justify-center bg-white">
            <div className="max-w-xs w-full mx-auto space-y-4">
              <div>
                <h5 className="font-display font-semibold text-base text-[#0F172A]">Sign in</h5>
                <p className="text-xs text-slate-500 mt-0.5">Enter your institutional credentials</p>
              </div>

              <div className="space-y-3">
                <div>
                  <span className="block text-[11px] font-medium text-slate-700 mb-1">
                    Staff email
                  </span>
                  <div className="h-9 px-3 rounded border border-slate-300 bg-slate-50 flex items-center text-xs text-slate-400">
                    clinician@hospital.example
                  </div>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-slate-700 mb-1">
                    Password
                  </span>
                  <div className="h-9 px-3 rounded border border-slate-300 bg-slate-50 flex items-center justify-between text-xs text-slate-400">
                    <span>••••••••••••</span>
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </div>
              </div>

              <div
                className="h-9 rounded-md flex items-center justify-center text-xs font-medium select-none"
                style={{ backgroundColor: accent, color: accentText }}
              >
                Continue to {displayName.split(' ')[0]}
              </div>

              <p className="text-[11px] text-slate-400 text-center pt-1">
                Powered by EHMP · Preview only
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Dashboard branding preview
  const navItems = [
    { label: 'Dashboard', Icon: LayoutDashboard, active: true },
    { label: 'Patients', Icon: Users, active: false },
    { label: 'Appointments', Icon: Calendar, active: false },
    { label: 'Clinical Records', Icon: FileText, active: false },
    { label: 'Pharmacy', Icon: Pill, active: false },
    { label: 'Laboratory', Icon: FlaskConical, active: false },
    { label: 'Billing', Icon: Receipt, active: false },
  ];

  return (
    <div className="rounded-lg border border-slate-200 overflow-hidden bg-white">
      <div className="flex items-center justify-between px-3.5 py-2 bg-slate-100 border-b border-slate-200 text-[11px] text-slate-500">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
          <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
          <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
        </div>
        <span className="font-mono text-slate-600 truncate">
          Hospital Application Shell · Brand Preview
        </span>
        <span className="text-[10px] text-slate-400">Preview</span>
      </div>

      <div className="grid grid-cols-12 min-h-[380px]">
        {/* Tenant Sidebar */}
        <div
          className="col-span-4 sm:col-span-3 p-3.5 flex flex-col gap-4"
          style={{ backgroundColor: primary, color: primaryText }}
        >
          <div className="flex items-center gap-2 pb-3 border-b border-white/15">
            <HospitalMark
              name={displayName}
              logoDataUrl={branding.logoDataUrl}
              primaryColor={secondary}
              size="sm"
            />
            <span className="text-xs font-display font-semibold truncate">{displayName}</span>
          </div>

          <div className="space-y-1">
            {navItems.map(({ label, Icon, active }) => (
              <div
                key={label}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded text-[11px] font-medium"
                style={{
                  backgroundColor: active ? secondary : 'transparent',
                  opacity: active ? 1 : 0.75,
                }}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Tenant Main Area */}
        <div className="col-span-8 sm:col-span-9 bg-[#F5F7FA] flex flex-col">
          <div className="h-12 bg-white border-b border-slate-200 px-4 flex items-center justify-between">
            <span className="text-xs font-medium text-[#0F172A] truncate">
              {branding.tagline || displayName}
            </span>
            <div
              className="px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap"
              style={{ backgroundColor: accent, color: accentText }}
            >
              New Patient
            </div>
          </div>

          <div className="p-4 space-y-4 flex-1">
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: 'Admissions', value: '142' },
                { label: 'Outpatients', value: '386' },
                { label: 'Pending Labs', value: '29' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="bg-white border border-slate-200 rounded-md p-3"
                >
                  <p className="text-[11px] text-slate-500">{stat.label}</p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-[#0F172A] mt-0.5">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
              <div className="px-3.5 py-2 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#0F172A]">Sample Department Queue</span>
                <span
                  className="text-[10px] font-medium"
                  style={{ color: accent }}
                >
                  View schedule
                </span>
              </div>
              <div className="divide-y divide-slate-100 text-[11px]">
                {[
                  { ward: 'Cardiology Clinic', next: '09:30', state: 'In progress' },
                  { ward: 'Orthopaedics OPD', next: '10:00', state: 'Checked in' },
                  { ward: 'Radiology Suite B', next: '10:15', state: 'Scheduled' },
                ].map((row) => (
                  <div key={row.ward} className="px-3.5 py-2 flex items-center justify-between">
                    <span className="text-[#0F172A] font-medium truncate">{row.ward}</span>
                    <span className="font-mono text-slate-500 tabular-nums">{row.next}</span>
                    <span className="text-slate-600 hidden sm:inline">{row.state}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <span className="text-[11px] text-slate-500">Palette tokens:</span>
              {[
                { label: 'Primary', hex: primary },
                { label: 'Secondary', hex: secondary },
                { label: 'Accent', hex: accent },
              ].map((sw) => (
                <span key={sw.label} className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-600">
                  <span
                    className="w-3 h-3 rounded-sm border border-black/10"
                    style={{ backgroundColor: sw.hex }}
                  />
                  {sw.hex}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
