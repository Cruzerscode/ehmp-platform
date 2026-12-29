import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  Camera,
  CheckCheck,
  ChevronRight,
  CreditCard,
  LogOut,
  Menu,
  Package,
  Search,
  Server,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { ADMIN_PROFILE } from '../../data/seedData';
import { useEHMP } from '../../context/EHMPContext';
import { formatRelativeTime, getInitials } from '../../services/formatters';
import { NAV_ITEMS } from './Sidebar';
import { NetworkSyncStatusPill } from '../ui/NetworkSyncStatusPill';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { Multiv8XLogo } from '../ui/Multiv8XLogo';
import { ProfileAvatarModal } from '../ui/ProfileAvatarModal';

export function TopBar() {
  const {
    state,
    activeSection,
    selectedHospitalId,
    navigate,
    setMobileMenuOpen,
    markAlertRead,
    markAllAlertsRead,
    updatePlatformUser,
    signOutSuperAdmin,
  } = useEHMP();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);

  const superAdmin = useMemo(() => {
    const found =
      state.users.find((u) => u.id === 'usr-super-admin') ??
      state.users.find((u) => u.role === 'Super Administrator');
    if (found) return found;
    return {
      id: 'usr-super-admin',
      name: ADMIN_PROFILE.name,
      email: ADMIN_PROFILE.email,
      role: 'Super Administrator' as const,
      department: 'Platform Operations',
      avatarUrl: ADMIN_PROFILE.avatarUrl,
      status: 'active' as const,
      mfaEnabled: true,
      lastActive: null,
      createdAt: new Date().toISOString().slice(0, 10),
    };
  }, [state.users]);

  const searchRef = useRef<HTMLDivElement>(null);
  const alertsRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setSearchOpen(false);
      if (alertsRef.current && !alertsRef.current.contains(e.target as Node)) setAlertsOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeSection) ?? NAV_ITEMS[0];
  const selectedHospital =
    activeSection === 'hospitals' && selectedHospitalId
      ? state.hospitals.find((h) => h.id === selectedHospitalId) ?? null
      : null;

  const unreadAlerts = state.alerts.filter((a) => !a.read).length;

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { hospitals: [], plans: [], modules: [], deployments: [], users: [] };
    return {
      hospitals: state.hospitals
        .filter(
          (h) =>
            h.name.toLowerCase().includes(q) ||
            h.city.toLowerCase().includes(q) ||
            h.country.toLowerCase().includes(q) ||
            h.tenantCode.toLowerCase().includes(q)
        )
        .slice(0, 4),
      plans: state.plans
        .filter((p) => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q))
        .slice(0, 3),
      modules: state.modules
        .filter((m) => m.name.toLowerCase().includes(q) || m.code.toLowerCase().includes(q))
        .slice(0, 3),
      deployments: state.deployments
        .filter((d) => d.environmentName.toLowerCase().includes(q) || d.regionOrSite.toLowerCase().includes(q))
        .slice(0, 3),
      users: state.users
        .filter((u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
        .slice(0, 3),
    };
  }, [searchQuery, state]);

  const totalResults =
    searchResults.hospitals.length +
    searchResults.plans.length +
    searchResults.modules.length +
    searchResults.deployments.length +
    searchResults.users.length;

  return (
    <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
      {/* Left: Mobile trigger + Breadcrumbs */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
          <button
            type="button"
            onClick={() => navigate('overview')}
            className="hidden sm:inline-flex items-center gap-2 text-slate-500 hover:text-[#14171D] transition-colors whitespace-nowrap shrink-0"
          >
            <Multiv8XLogo variant="light" size={16} />
            <span className="font-display font-bold tracking-tight text-[#14171D]">Multiv8X</span>
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:inline" />
          <button
            type="button"
            onClick={() => navigate(activeSection)}
            className={`whitespace-nowrap shrink-0 truncate ${
              selectedHospital
                ? 'text-slate-500 hover:text-[#14171D] transition-colors'
                : 'text-[#14171D] font-semibold'
            }`}
          >
            {currentNav.label}
          </button>
          {selectedHospital ? (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-[#14171D] font-semibold truncate max-w-[160px] sm:max-w-[260px]">
                {selectedHospital.name}
              </span>
            </>
          ) : null}
        </nav>
      </div>

      {/* Right: Global Search + Notifications + Admin Profile */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Global Search */}
        <div ref={searchRef} className="relative hidden md:block">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search hospitals, plans, modules..."
              aria-label="Global search"
              className="w-64 xl:w-80 pl-9 pr-8 py-1.5 text-sm bg-[#F8FAFC] border border-slate-200 rounded-lg placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#E52421] focus:ring-2 focus:ring-[#E52421]/15 transition-colors"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>

          {searchOpen && searchQuery.trim().length > 0 ? (
            <div className="absolute right-0 mt-2 w-96 bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden z-40">
              {totalResults === 0 ? (
                <div className="px-4 py-6 text-center text-sm text-slate-500">
                  No matches found for &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
                  {searchResults.hospitals.length > 0 ? (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-[11px] font-medium text-slate-400">Hospitals</p>
                      {searchResults.hospitals.map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => {
                            navigate('hospitals', h.id);
                            setSearchOpen(false);
                            setSearchQuery('');
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left rounded-md hover:bg-slate-50"
                        >
                          <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-medium text-[#0F172A] truncate">{h.name}</span>
                            <span className="block text-xs text-slate-500 truncate">
                              {h.city}, {h.country} · {h.tenantCode}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {searchResults.plans.length > 0 ? (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-[11px] font-medium text-slate-400">Plans</p>
                      {searchResults.plans.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            navigate('subscriptions');
                            setSearchOpen(false);
                            setSearchQuery('');
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left rounded-md hover:bg-slate-50"
                        >
                          <CreditCard className="w-4 h-4 text-slate-400 shrink-0" />
                          <span className="text-sm text-[#0F172A] truncate">{p.name}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {searchResults.modules.length > 0 ? (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-[11px] font-medium text-slate-400">Modules</p>
                      {searchResults.modules.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            navigate('modules');
                            setSearchOpen(false);
                            setSearchQuery('');
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left rounded-md hover:bg-slate-50"
                        >
                          <Package className="w-4 h-4 text-slate-400 shrink-0" />
                          <span className="text-sm text-[#0F172A] truncate">{m.name}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {searchResults.deployments.length > 0 ? (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-[11px] font-medium text-slate-400">Deployments</p>
                      {searchResults.deployments.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            navigate('deployments');
                            setSearchOpen(false);
                            setSearchQuery('');
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left rounded-md hover:bg-slate-50"
                        >
                          <Server className="w-4 h-4 text-slate-400 shrink-0" />
                          <span className="text-sm text-[#0F172A] font-mono truncate">{d.environmentName}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {searchResults.users.length > 0 ? (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-[11px] font-medium text-slate-400">Platform Users</p>
                      {searchResults.users.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            navigate('users');
                            setSearchOpen(false);
                            setSearchQuery('');
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left rounded-md hover:bg-slate-50"
                        >
                          <Users className="w-4 h-4 text-slate-400 shrink-0" />
                          <span className="text-sm text-[#0F172A] truncate">{u.name}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          ) : null}
        </div>

        <NetworkSyncStatusPill />
        <PWAInstallButton compact />

        {/* Notifications Popover */}
        <div ref={alertsRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setAlertsOpen(!alertsOpen);
              setProfileOpen(false);
            }}
            aria-label={`Notifications (${unreadAlerts} unread)`}
            className="relative p-2 rounded-md text-slate-600 hover:text-[#0F172A] hover:bg-slate-100 transition-colors"
          >
            <Bell className="w-[18px] h-[18px]" />
            {unreadAlerts > 0 ? (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#E52421] text-white text-[10px] font-mono font-semibold flex items-center justify-center leading-none">
                {unreadAlerts}
              </span>
            ) : null}
          </button>

          {alertsOpen ? (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-40">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
                <div>
                  <p className="text-sm font-semibold text-[#14171D]">Alerts</p>
                  <p className="text-xs text-slate-500">Subscription &amp; deployment notices</p>
                </div>
                {unreadAlerts > 0 ? (
                  <button
                    type="button"
                    onClick={markAllAlertsRead}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#E52421] hover:underline whitespace-nowrap"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Mark all read
                  </button>
                ) : null}
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                {state.alerts.length === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <p className="text-sm font-medium text-[#0F172A]">All clear</p>
                    <p className="mt-1 text-xs text-slate-500">
                      No billing, licence, or deployment alerts at the moment.
                    </p>
                  </div>
                ) : (
                  state.alerts.map((alert) => (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => {
                        markAlertRead(alert.id);
                        navigate(alert.targetSection, alert.targetSection === 'hospitals' ? alert.targetId : undefined);
                        setAlertsOpen(false);
                      }}
                      className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors ${
                        alert.read ? 'opacity-70' : 'bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-[#0F172A] leading-snug">{alert.title}</p>
                        <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap shrink-0">
                          {formatRelativeTime(alert.timestamp)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 leading-relaxed">{alert.description}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          ) : null}
        </div>

        <div className="w-px h-6 bg-slate-200 hidden sm:block" aria-hidden="true" />

        {/* Platform Administrator Profile */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen(!profileOpen);
              setAlertsOpen(false);
            }}
            className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-md hover:bg-slate-100 transition-colors"
            aria-label="Administrator profile menu"
          >
            <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-200 bg-[#0B0D10] shrink-0 flex items-center justify-center">
              {superAdmin.avatarUrl ? (
                <img
                  src={superAdmin.avatarUrl}
                  alt={superAdmin.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <span className="font-display text-[11px] font-bold text-white select-none">
                  {getInitials(superAdmin.name)}
                </span>
              )}
            </div>
            <div className="hidden sm:block text-left leading-tight">
              <p className="text-[13px] font-semibold text-[#14171D] whitespace-nowrap">
                {superAdmin.name}
              </p>
              <p className="text-[11px] text-slate-500 whitespace-nowrap">Super Admin</p>
            </div>
          </button>

          {profileOpen ? (
            <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-40">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full overflow-hidden border border-slate-200 bg-[#0B0D10] shrink-0 flex items-center justify-center">
                  {superAdmin.avatarUrl ? (
                    <img
                      src={superAdmin.avatarUrl}
                      alt={superAdmin.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <span className="font-display text-xs font-bold text-white select-none">
                      {getInitials(superAdmin.name)}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#14171D] truncate">{superAdmin.name}</p>
                  <p className="text-xs text-slate-500 truncate">{superAdmin.email}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{superAdmin.role}</p>
                </div>
              </div>
              <div className="p-1.5 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setAvatarModalOpen(true);
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 rounded-md text-left"
                >
                  <Camera className="w-4 h-4 text-[#E52421]" />
                  Update Profile Photo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigate('settings');
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 rounded-md text-left"
                >
                  <Settings className="w-4 h-4 text-slate-400" />
                  Platform Settings
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigate('users');
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 rounded-md text-left"
                >
                  <Users className="w-4 h-4 text-slate-400" />
                  Platform Users
                </button>
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    void signOutSuperAdmin();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-[#E52421] hover:bg-red-50 rounded-md text-left"
                >
                  <LogOut className="w-4 h-4 text-[#E52421]" />
                  Sign Out
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => void signOutSuperAdmin()}
          title="Sign out of Control Plane"
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:text-[#E52421] hover:border-red-200 hover:bg-red-50/60 transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>

      <ProfileAvatarModal
        open={avatarModalOpen}
        user={superAdmin}
        onClose={() => setAvatarModalOpen(false)}
        onSave={(userId, avatarUrl) => updatePlatformUser(userId, { avatarUrl })}
      />
    </header>
  );
}
