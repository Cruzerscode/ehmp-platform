import React from 'react';
import {
  Activity,
  Building2,
  CreditCard,
  KeyRound,
  LayoutDashboard,
  Package,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Server,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { useEHMP } from '../../context/EHMPContext';
import { NavSection } from '../../types/ehmp';

export const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  description: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'overview',
    label: 'Overview',
    description: 'Platform metrics, trends, and operational alerts.',
    Icon: LayoutDashboard,
  },
  {
    id: 'hospitals',
    label: 'Hospitals',
    description: 'Subscribed hospital tenants, onboarding, and configuration.',
    Icon: Building2,
  },
  {
    id: 'subscriptions',
    label: 'Subscriptions',
    description: 'Commercial plans, pricing tiers, limits, and renewals.',
    Icon: CreditCard,
  },
  {
    id: 'licenses',
    label: 'Licenses',
    description: 'Software licence keys, seat capacity, and expirations.',
    Icon: KeyRound,
  },
  {
    id: 'deployments',
    label: 'Deployments',
    description: 'Cloud, on-premise, and hybrid tenant environment records.',
    Icon: Server,
  },
  {
    id: 'modules',
    label: 'Modules',
    description: 'Clinical and operational module catalogue and availability.',
    Icon: Package,
  },
  {
    id: 'branding',
    label: 'Branding',
    description: 'Per-hospital white-label identity, colors, and portal preview.',
    Icon: Palette,
  },
  {
    id: 'users',
    label: 'Platform Users',
    description: 'Internal platform owner staff and role-based permissions.',
    Icon: Users,
  },
  {
    id: 'activity',
    label: 'Activity Logs',
    description: 'Audit trail of administrative actions across the console.',
    Icon: Activity,
  },
  {
    id: 'settings',
    label: 'Settings',
    description: 'Platform defaults, local sandbox controls, and architecture notes.',
    Icon: Settings,
  },
];

function EHMPLogoMark() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      <rect width="28" height="28" rx="6" fill="#1D4ED8" />
      <path d="M12.25 7H15.75V12.25H21V15.75H15.75V21H12.25V15.75H7V12.25H12.25V7Z" fill="white" />
      <rect x="6" y="6" width="16" height="16" rx="3" stroke="white" strokeOpacity="0.28" strokeWidth="1" />
    </svg>
  );
}

export function Sidebar() {
  const {
    activeSection,
    navigate,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileMenuOpen,
    setMobileMenuOpen,
    state,
  } = useEHMP();

  const navContent = (isMobile: boolean) => {
    const collapsed = isMobile ? false : sidebarCollapsed;
    return (
      <div className="flex flex-col h-full bg-[#0B1628] text-slate-300 select-none">
        {/* Brand Header */}
        <div
          className={`flex items-center h-16 border-b border-white/10 shrink-0 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => navigate('overview')}
            className="flex items-center gap-3 text-left focus-visible:outline-white min-w-0"
            title="EHMP Control Centre"
          >
            <EHMPLogoMark />
            {!collapsed ? (
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold text-white font-display tracking-tight leading-none whitespace-nowrap">
                  EHMP
                </span>
                <span className="block text-[11px] text-slate-400 mt-1 leading-none whitespace-nowrap truncate">
                  Control Centre
                </span>
              </span>
            ) : null}
          </button>

          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          ) : null}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto sidebar-scroll py-4 px-2.5 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeSection === id;
            const showCount = id === 'hospitals' && !collapsed;
            return (
              <button
                key={id}
                type="button"
                onClick={() => navigate(id)}
                title={collapsed ? label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center rounded-md text-[13.5px] font-medium transition-colors duration-150 ${
                  collapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2'
                } ${
                  active
                    ? 'bg-[#1A2D4A] text-white'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 ${
                      active ? 'text-[#60A5FA]' : 'text-slate-400'
                    }`}
                  />
                  {!collapsed ? <span className="truncate whitespace-nowrap">{label}</span> : null}
                </span>
                {showCount ? (
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {state.hospitals.length}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Demo Environment Notice + Collapse Control */}
        <div className="border-t border-white/10 p-3 space-y-2.5 shrink-0">
          {!collapsed ? (
            <div className="px-2.5 py-2 rounded-md bg-white/[0.05] border border-white/10">
              <p className="text-[11px] font-medium text-amber-300 leading-tight">
                Demonstration Data
              </p>
              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                Local browser state only. Non-production environment.
              </p>
            </div>
          ) : null}

          {!isMobile ? (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors ${
                collapsed ? 'justify-center' : ''
              }`}
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4 shrink-0" />
              ) : (
                <>
                  <PanelLeftClose className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">Collapse sidebar</span>
                </>
              )}
            </button>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        className={`hidden lg:block fixed inset-y-0 left-0 z-30 border-r border-[#08101E] transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[248px]'
        }`}
      >
        {navContent(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#08101E]/60"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-[264px] max-w-[82vw] h-full shadow-2xl">
            {navContent(true)}
          </aside>
        </div>
      ) : null}
    </>
  );
}
