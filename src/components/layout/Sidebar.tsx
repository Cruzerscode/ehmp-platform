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
import { Multiv8XLogo } from '../ui/Multiv8XLogo';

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
    description: 'Platform defaults, workspace controls, and architecture notes.',
    Icon: Settings,
  },
];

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
      <div className="flex flex-col h-full multiv8x-sidebar-surface text-slate-300 select-none">
        {/* Brand Header */}
        <div
          className={`flex items-center h-16 border-b border-white/[0.08] shrink-0 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => navigate('overview')}
            className="flex items-center text-left focus-visible:outline-white min-w-0"
            title="Multiv8X Technology"
          >
            <Multiv8XLogo
              variant="dark"
              size={collapsed ? 22 : 26}
              showWordmark={!collapsed}
              subtitle="Health Infrastructure"
            />
          </button>

          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          ) : null}
        </div>

        {/* Navigation Links */}
        <nav
          className="flex-1 overflow-y-auto sidebar-scroll py-4 px-3 space-y-1"
          aria-label="Main navigation"
        >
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
                className={`w-full flex items-center rounded-lg text-[13.5px] font-medium transition-all duration-150 ${
                  collapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2.5'
                } ${
                  active
                    ? 'bg-[#E52421] text-white shadow-sm shadow-[#E52421]/30'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 ${
                      active ? 'text-white' : 'text-slate-400'
                    }`}
                  />
                  {!collapsed ? <span className="truncate whitespace-nowrap">{label}</span> : null}
                </span>
                {showCount ? (
                  <span
                    className={`text-[11px] font-mono tabular-nums ${
                      active ? 'text-white/90' : 'text-slate-400'
                    }`}
                  >
                    {state.hospitals.length}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Platform Footer + Collapse Control */}
        <div className="border-t border-white/[0.08] p-3 space-y-2.5 shrink-0">
          {!collapsed ? (
            <div className="px-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08]">
              <p className="text-[11.5px] font-semibold text-white leading-tight">
                Multiv8X Command Plane
              </p>
              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                Enterprise multi-tenant health infrastructure.
              </p>
            </div>
          ) : null}

          {!isMobile ? (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors ${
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
        className={`hidden lg:block fixed inset-y-0 left-0 z-30 border-r border-white/[0.08] transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[256px]'
        }`}
      >
        {navContent(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0B0D10]/70 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-[268px] max-w-[82vw] h-full shadow-2xl border-r border-white/[0.08]">
            {navContent(true)}
          </aside>
        </div>
      ) : null}
    </>
  );
}
