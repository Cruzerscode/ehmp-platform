import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Baby,
  BedDouble,
  CalendarClock,
  FlaskConical,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Pill,
  Receipt,
  ScanLine,
  Scissors,
  ShieldCheck,
  Siren,
  Stethoscope,
  Tags,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { ROLE_LABELS } from '../../services/hospitalOpsStorage';
import { ROLE_PERMISSIONS } from '../../services/clinicalSafety';
import { getContrastText, isValidHexColor } from '../../services/formatters';
import { HospitalNavPage, HospitalStaffRole } from '../../types/hospitalOps';
import { HospitalMark } from '../ui/HospitalMark';
import { Multiv8XLogo } from '../ui/Multiv8XLogo';
import { ToastContainer } from '../ui/ToastContainer';
import { NetworkSyncStatusPill } from '../ui/NetworkSyncStatusPill';
import { HospitalGlobalSearch } from './HospitalGlobalSearch';

export const HOSPITAL_NAV_ITEMS: Array<{
  id: HospitalNavPage;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  allowedRoles: HospitalStaffRole[];
}> = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    Icon: LayoutDashboard,
    allowedRoles: ['hospital_admin', 'doctor', 'nurse', 'pharmacist', 'lab_scientist', 'receptionist_cashier'],
  },
  {
    id: 'patients',
    label: 'Patients & EHR',
    Icon: Users,
    allowedRoles: ['hospital_admin', 'doctor', 'nurse', 'pharmacist', 'lab_scientist', 'receptionist_cashier'],
  },
  {
    id: 'appointments',
    label: 'Queue & Bookings',
    Icon: CalendarClock,
    allowedRoles: ['hospital_admin', 'doctor', 'nurse', 'receptionist_cashier'],
  },
  {
    id: 'emergency',
    label: 'Emergency Cases',
    Icon: Siren,
    allowedRoles: ['hospital_admin', 'doctor', 'nurse', 'receptionist_cashier'],
  },
  {
    id: 'clinical',
    label: 'Clinical EMR',
    Icon: Stethoscope,
    allowedRoles: ['hospital_admin', 'doctor', 'nurse'],
  },
  {
    id: 'lab',
    label: 'Laboratory',
    Icon: FlaskConical,
    allowedRoles: ['hospital_admin', 'doctor', 'lab_scientist', 'nurse'],
  },
  {
    id: 'radiology',
    label: 'Radiology',
    Icon: ScanLine,
    allowedRoles: ['hospital_admin', 'doctor', 'nurse', 'lab_scientist'],
  },
  {
    id: 'pharmacy',
    label: 'Pharmacy & Dispensary',
    Icon: Pill,
    allowedRoles: ['hospital_admin', 'doctor', 'nurse', 'pharmacist', 'lab_scientist', 'receptionist_cashier'],
  },
  {
    id: 'antenatal',
    label: 'Antenatal / ANC',
    Icon: Baby,
    allowedRoles: ['hospital_admin', 'doctor', 'nurse'],
  },
  {
    id: 'theater',
    label: 'Surgical Theater',
    Icon: Scissors,
    allowedRoles: ['hospital_admin', 'doctor', 'nurse'],
  },
  {
    id: 'wards',
    label: 'Wards & Beds',
    Icon: BedDouble,
    allowedRoles: ['hospital_admin', 'doctor', 'nurse'],
  },
  {
    id: 'billing',
    label: 'Billing & HMO',
    Icon: Receipt,
    allowedRoles: ['hospital_admin', 'doctor', 'receptionist_cashier'],
  },
  {
    id: 'catalog',
    label: 'Catalog & Prices',
    Icon: Tags,
    allowedRoles: ['hospital_admin'],
  },
  {
    id: 'staff',
    label: 'My Shift & Staff',
    Icon: UserCog,
    allowedRoles: ['hospital_admin', 'doctor', 'nurse', 'pharmacist', 'lab_scientist', 'receptionist_cashier'],
  },
];

export function HospitalWorkspaceShell({ children }: { children: React.ReactNode }) {
  const {
    activeHospital,
    activeData,
    activePage,
    activeRole,
    activeStaff,
    isStandalonePortal,
    setActivePage,
    exitHospital,
    signOutPortalStaff,
    isPageModuleEnabled,
  } = useHospitalOps();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const pendingCounts = useMemo(() => {
    if (!activeData) {
      return { appointments: 0, emergency: 0, lab: 0, radiology: 0, pharmacy: 0, antenatal: 0, theater: 0, billing: 0 };
    }
    return {
      appointments: activeData.appointments.filter((a) => a.status !== 'completed').length,
      emergency: (activeData.emergencyCases ?? []).filter((e) => e.status === 'active').length,
      lab: activeData.labOrders.filter((l) => l.status !== 'completed').length,
      radiology: (activeData.radiologyOrders ?? []).filter((r) => r.status !== 'reported').length,
      pharmacy: activeData.prescriptions.filter((p) => p.status === 'pending').length,
      antenatal: (activeData.ancEnrollments ?? []).filter((e) => e.status === 'active').length,
      theater: (activeData.surgeries ?? []).filter((s) => s.status !== 'completed').length,
      billing: activeData.invoices.filter((i) => i.status !== 'paid').length,
    };
  }, [activeData]);

  if (!activeHospital || !activeData) return null;

  const primary = isValidHexColor(activeHospital.branding.primaryColor)
    ? activeHospital.branding.primaryColor
    : '#0B0D10';
  const secondary = isValidHexColor(activeHospital.branding.secondaryColor)
    ? activeHospital.branding.secondaryColor
    : '#14171D';
  const accent = isValidHexColor(activeHospital.branding.accentColor)
    ? activeHospital.branding.accentColor
    : '#E52421';
  const primaryText = getContrastText(primary);
  const accentText = getContrastText(accent);
  const displayName = activeHospital.branding.displayName || activeHospital.name;

  const visibleNavItems = HOSPITAL_NAV_ITEMS.filter((item) => {
    const enabled = isPageModuleEnabled(item.id);
    if (activeRole === 'hospital_admin') return true;
    return enabled && item.allowedRoles.includes(activeRole);
  });

  const currentNav = HOSPITAL_NAV_ITEMS.find((i) => i.id === activePage) ?? HOSPITAL_NAV_ITEMS[0];
  const currentModuleEnabled = isPageModuleEnabled(activePage);

  const renderSidebarContent = (isMobile: boolean) => {
    const isCollapsed = isMobile ? false : collapsed;
    return (
      <div
        className="flex flex-col h-full select-none"
        style={{ backgroundColor: primary, color: primaryText }}
      >
        <div
          className={`flex items-center h-16 border-b border-white/12 shrink-0 ${
            isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setActivePage('dashboard');
              setMobileOpen(false);
            }}
            className="flex items-center gap-3 text-left min-w-0"
            title={displayName}
          >
            {activeHospital.branding.logoDataUrl ? (
              <HospitalMark
                name={displayName}
                logoDataUrl={activeHospital.branding.logoDataUrl}
                primaryColor={secondary}
                size="sm"
              />
            ) : (
              <span className="w-8 h-8 rounded-lg bg-white/[0.08] border border-white/[0.1] flex items-center justify-center shrink-0">
                <Multiv8XLogo variant={primaryText === '#FFFFFF' ? 'dark' : 'light'} size={18} />
              </span>
            )}
            {!isCollapsed ? (
              <span className="min-w-0">
                <span className="block text-[14px] font-semibold font-display leading-tight truncate">
                  {displayName}
                </span>
                <span className="block text-[11px] opacity-70 truncate mt-0.5">
                  {activeHospital.tenantCode}
                </span>
              </span>
            ) : null}
          </button>

          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close hospital navigation"
              className="p-1.5 rounded-md opacity-75 hover:opacity-100 hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          ) : null}
        </div>

        <nav className="flex-1 overflow-y-auto sidebar-scroll py-4 px-2.5 space-y-1" aria-label="Hospital navigation">
          {visibleNavItems.map(({ id, label, Icon }) => {
            const active = activePage === id;
            const enabled = isPageModuleEnabled(id);
            const badgeCount =
              id === 'appointments'
                ? pendingCounts.appointments
                : id === 'emergency'
                ? pendingCounts.emergency
                : id === 'lab'
                ? pendingCounts.lab
                : id === 'radiology'
                ? pendingCounts.radiology
                : id === 'pharmacy'
                ? pendingCounts.pharmacy
                : id === 'antenatal'
                ? pendingCounts.antenatal
                : id === 'theater'
                ? pendingCounts.theater
                : id === 'billing'
                ? pendingCounts.billing
                : 0;

            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActivePage(id);
                  setMobileOpen(false);
                }}
                title={isCollapsed ? label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center rounded-md text-[13.5px] font-medium transition-colors duration-150 ${
                  isCollapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2'
                } ${active ? 'opacity-100' : 'opacity-80 hover:opacity-100 hover:bg-white/[0.08]'}`}
                style={active ? { backgroundColor: secondary } : undefined}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  {!isCollapsed ? (
                    <span className="truncate whitespace-nowrap">{label}</span>
                  ) : null}
                </span>
                {!isCollapsed ? (
                  !enabled ? (
                    <Lock className="w-3.5 h-3.5 opacity-60 shrink-0" aria-label="Module disabled" />
                  ) : badgeCount > 0 ? (
                    <span
                      className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded"
                      style={
                        active
                          ? { backgroundColor: accent, color: accentText }
                          : { backgroundColor: 'rgba(255,255,255,0.14)' }
                      }
                    >
                      {badgeCount}
                    </span>
                  ) : null
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/12 p-3 space-y-2 shrink-0">
          {!isCollapsed ? (
            <div className="px-2.5 py-2 rounded-md bg-white/[0.07]">
              <p className="text-[11px] font-medium leading-tight truncate">
                {activeStaff?.name ?? displayName}
              </p>
              <p className="text-[11px] opacity-70 truncate mt-0.5">
                {ROLE_LABELS[activeRole]} · {activeHospital.currency}
              </p>
            </div>
          ) : null}
          {!isMobile ? (
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium opacity-75 hover:opacity-100 hover:bg-white/[0.08] transition-colors ${
                collapsed ? 'justify-center' : ''
              }`}
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4 shrink-0" />
              ) : (
                <>
                  <PanelLeftClose className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">Collapse menu</span>
                </>
              )}
            </button>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#0F172A]">
      {/* Branded Desktop Sidebar */}
      <aside
        className={`hidden lg:block fixed inset-y-0 left-0 z-30 transition-[width] duration-200 ${
          collapsed ? 'w-[68px]' : 'w-[252px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#08101E]/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-[264px] max-w-[82vw] h-full shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      ) : null}

      <div
        className={`flex flex-col min-h-screen transition-[padding-left] duration-200 ${
          collapsed ? 'lg:pl-[68px]' : 'lg:pl-[252px]'
        }`}
      >
        {/* Branded Top Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open hospital menu"
              className="lg:hidden p-2 -ml-2 rounded-md text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="font-display font-semibold text-[#0F172A] truncate max-w-[160px] sm:max-w-[220px]">
                  {displayName}
                </span>
                <span className="text-slate-300 hidden xl:inline">/</span>
                <span className="text-slate-600 hidden xl:inline whitespace-nowrap">
                  {currentNav.label}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 truncate hidden md:block">
                {activeHospital.branding.tagline || activeHospital.type} · {activeHospital.city}, {activeHospital.country}
              </p>
            </div>
          </div>

          <HospitalGlobalSearch />

          <div className="flex items-center gap-3 shrink-0">
            <NetworkSyncStatusPill />

            {/* Authenticated Staff Identity */}
            <div
              title={ROLE_PERMISSIONS[activeRole].description}
              className="hidden sm:flex items-center gap-3 pl-1 pr-2 py-1 min-w-0"
            >
              <div className="text-right min-w-0 leading-tight">
                <p className="text-[13px] font-medium text-[#0F172A] truncate max-w-[160px]">
                  {activeStaff?.name ?? 'Authorized Staff'}
                </p>
                <p className="text-[11px] text-slate-500 font-mono truncate">
                  {activeStaff?.employeeCode ?? activeHospital.tenantCode}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium text-slate-700 bg-slate-100 border border-slate-200 whitespace-nowrap shrink-0">
                <ShieldCheck className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                {ROLE_LABELS[activeRole]}
              </span>
            </div>

            <div className="w-px h-6 bg-slate-200 hidden sm:block" aria-hidden="true" />

            {isStandalonePortal ? (
              <button
                type="button"
                onClick={signOutPortalStaff}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-[13px] font-medium rounded-md border border-slate-300 bg-white text-[#0F172A] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={exitHospital}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-[13px] font-medium rounded-md border border-slate-300 bg-white text-[#0F172A] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Back to Control Plane</span>
                <span className="sm:hidden">Exit</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {!currentModuleEnabled ? (
            <div className="bg-white border border-slate-200 rounded-lg p-10 text-center max-w-xl mx-auto mt-10">
              <div className="w-12 h-12 rounded-md bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-4">
                <Lock className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-semibold font-display text-[#0F172A]">
                {currentNav.label} Module Not Enabled
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                {isStandalonePortal ? (
                  <>
                    This module is currently turned off in <strong>{displayName}</strong>&apos;s active subscription. Contact your hospital administrator to request access.
                  </>
                ) : (
                  <>
                    This module is currently turned off in <strong>{displayName}</strong>&apos;s subscription entitlements. Enable it in the Multiv8X Control Plane under <strong>Hospitals → Modules</strong> to unlock operational workflows.
                  </>
                )}
              </p>
              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setActivePage('dashboard')}
                  className="px-4 py-2 text-sm font-medium rounded-md bg-white border border-slate-300 text-[#0F172A] hover:bg-slate-50"
                >
                  Return to Dashboard
                </button>
                {!isStandalonePortal ? (
                  <button
                    type="button"
                    onClick={exitHospital}
                    className="px-4 py-2 text-sm font-medium rounded-md"
                    style={{ backgroundColor: accent, color: accentText }}
                  >
                    Open Control Plane
                  </button>
                ) : null}
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      <ToastContainer />
    </div>
  );
}
