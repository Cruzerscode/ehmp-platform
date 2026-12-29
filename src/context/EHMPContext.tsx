import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ADMIN_PROFILE } from '../data/seedData';
import {
  generateId,
  generateLicenseKey,
  generateTenantCode,
} from '../services/formatters';
import { EHMP_STORAGE_KEY, loadEHMPState, saveEHMPState } from '../services/storageService';
import {
  fetchAllHospitalsFromSupabase,
  fetchControlPlaneStateFromSupabase,
  isSupabaseConfigured,
} from '../services/opsRepository';
import { getSupabaseClient } from '../services/supabaseClient';
import {
  enqueueControlPlaneSync,
  hasPendingControlPlaneSync,
} from '../services/offlineSyncManager';
import {
  pushControlPlaneToLan,
  registerLanControlPlanePull,
} from '../services/lanSyncClient';
import {
  ActivityCategory,
  ActivityLogEntry,
  DeploymentRecord,
  EHMPState,
  HospitalAdministrator,
  HospitalBranding,
  HospitalFormValues,
  HospitalRecord,
  HospitalStatus,
  LicenseRecord,
  LicenseStatus,
  NavSection,
  PlatformRole,
  PlatformSettings,
  PlatformUser,
  SubscriptionPlan,
  ToastMessage,
} from '../types/ehmp';

interface EHMPContextValue {
  state: EHMPState;
  activeSection: NavSection;
  selectedHospitalId: string | null;
  selectedBrandingHospitalId: string | null;
  sidebarCollapsed: boolean;
  mobileMenuOpen: boolean;
  toasts: ToastMessage[];
  isSuperAdminAuthenticated: boolean;
  superAdminEmail: string | null;
  signInSuperAdmin: (password: string) => Promise<{ ok: boolean; error?: string }>;
  signOutSuperAdmin: () => Promise<void>;
  navigate: (section: NavSection, hospitalId?: string | null) => void;
  setSelectedHospitalId: (id: string | null) => void;
  setSelectedBrandingHospitalId: (id: string | null) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMobileMenuOpen: (open: boolean) => void;
  notify: (type: ToastMessage['type'], title: string, description?: string) => void;
  dismissToast: (id: string) => void;

  // Hospitals
  addHospital: (values: HospitalFormValues) => HospitalRecord;
  updateHospital: (id: string, updates: Partial<HospitalRecord>, summary?: string) => void;
  updateHospitalStatus: (id: string, status: HospitalStatus) => void;
  updateHospitalBranding: (id: string, branding: HospitalBranding) => void;
  toggleHospitalModule: (hospitalId: string, moduleId: string) => void;
  addHospitalAdmin: (hospitalId: string, admin: Omit<HospitalAdministrator, 'id' | 'lastLogin'>) => void;
  updateHospitalAdminStatus: (
    hospitalId: string,
    adminId: string,
    status: HospitalAdministrator['status']
  ) => void;
  deleteHospital: (id: string) => void;
  syncHospitalTelemetry: (
    hospitalId: string,
    metrics: { activeUsersCount: number; bedCapacity: number; occupiedBedsCount: number }
  ) => void;

  // Plans
  addPlan: (plan: Omit<SubscriptionPlan, 'id'>) => SubscriptionPlan;
  updatePlan: (id: string, updates: Partial<SubscriptionPlan>) => void;

  // Modules
  toggleGlobalModule: (moduleId: string) => void;

  // Licenses
  issueLicense: (input: {
    hospitalId: string;
    planId: string;
    expiryDate: string;
    maxSeats: number;
    notes: string;
  }) => LicenseRecord;
  updateLicenseStatus: (id: string, status: LicenseStatus) => void;

  // Deployments
  updateDeployment: (id: string, updates: Partial<DeploymentRecord>) => void;

  // Platform Users
  addPlatformUser: (user: {
    name: string;
    email: string;
    role: PlatformRole;
    department: string;
  }) => PlatformUser;
  updatePlatformUser: (id: string, updates: Partial<PlatformUser>) => void;
  removePlatformUser: (id: string) => void;

  // Alerts & Settings
  markAlertRead: (id: string) => void;
  markAllAlertsRead: () => void;
  updateSettings: (updates: Partial<PlatformSettings>) => void;
  restoreState: (snapshot: EHMPState) => void;
  refreshStateFromStorage: () => EHMPState;
  hydrateHospitalRecord: (record: HospitalRecord) => void;
}

const EHMPContext = createContext<EHMPContextValue | null>(null);
const SUPER_ADMIN_SESSION_KEY = 'multiv8x_super_admin_session_v1';

interface StoredAdminSession {
  email: string;
  mode: 'supabase' | 'local';
  signedInAt: string;
}

function readStoredAdminSession(): StoredAdminSession | null {
  try {
    const raw = window.sessionStorage.getItem(SUPER_ADMIN_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAdminSession>;
    if (
      typeof parsed?.email === 'string' &&
      parsed.email.trim().length > 0 &&
      (parsed.mode === 'supabase' || parsed.mode === 'local')
    ) {
      return {
        email: parsed.email.trim(),
        mode: parsed.mode,
        signedInAt: typeof parsed.signedInAt === 'string' ? parsed.signedInAt : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredAdminSession(session: StoredAdminSession | null): void {
  try {
    if (!session) {
      window.sessionStorage.removeItem(SUPER_ADMIN_SESSION_KEY);
      return;
    }
    window.sessionStorage.setItem(SUPER_ADMIN_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore sessionStorage restrictions in private browser modes
  }
}

function makeLogEntry(
  category: ActivityCategory,
  action: string,
  targetName: string,
  details: string,
  severity: ActivityLogEntry['severity'] = 'info',
  targetId?: string
): ActivityLogEntry {
  return {
    id: generateId('LOG'),
    timestamp: new Date().toISOString(),
    actorName: ADMIN_PROFILE.name,
    actorRole: ADMIN_PROFILE.role,
    category,
    action,
    targetName,
    targetId,
    details,
    severity,
  };
}

export function EHMPProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<EHMPState>(() => loadEHMPState());
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [selectedHospitalId, setSelectedHospitalId] = useState<string | null>(null);
  const [selectedBrandingHospitalId, setSelectedBrandingHospitalId] = useState<string | null>(
    () => state.hospitals[0]?.id ?? null
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [adminSession, setAdminSession] = useState<StoredAdminSession | null>(() =>
    readStoredAdminSession()
  );

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let active = true;

    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        const email = data.session?.user?.email;
        if (email) {
          setAdminSession({
            email,
            mode: 'supabase',
            signedInAt: new Date().toISOString(),
          });
        }
      })
      .catch(() => {
        // Ignore auth check failures when operating with password-only operator gate
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const email = session?.user?.email;
      if (email) {
        setAdminSession({
          email,
          mode: 'supabase',
          signedInAt: new Date().toISOString(),
        });
      } else {
        setAdminSession((prev) => (prev?.mode === 'local' ? prev : null));
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const hasHydratedRef = React.useRef(false);
  const skipNextCloudSyncRef = React.useRef(false);
  const skipNextLanPushRef = React.useRef(false);
  const deletedHospitalIdsRef = React.useRef<string[]>([]);

  useEffect(() => {
    saveEHMPState(state);
    if (!hasHydratedRef.current) {
      hasHydratedRef.current = true;
      return;
    }
    if (skipNextLanPushRef.current) {
      skipNextLanPushRef.current = false;
    } else {
      pushControlPlaneToLan(state);
    }
    if (skipNextCloudSyncRef.current) {
      skipNextCloudSyncRef.current = false;
      return;
    }
    if (isSupabaseConfigured()) {
      const pendingDelete = deletedHospitalIdsRef.current.shift();
      enqueueControlPlaneSync(state, pendingDelete);
    }
  }, [state]);

  // Local Hospital LAN multi-computer sync subscription
  useEffect(() => {
    return registerLanControlPlanePull((remote) => {
      if (!remote || !Array.isArray(remote.hospitals)) return;
      skipNextLanPushRef.current = true;
      skipNextCloudSyncRef.current = true;
      saveEHMPState(remote);
      setState((prev) => ({
        ...prev,
        ...remote,
        settings: {
          ...prev.settings,
          ...(remote.settings ?? {}),
        },
      }));
    });
  }, []);

  // Live Supabase hydration for Control Plane (Plans, Hospitals, Licenses, Deployments, Branding, Logs)
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;

    const hydrateFromCloud = async () => {
      if (hasPendingControlPlaneSync()) return;
      const [remoteState, remoteHospitals] = await Promise.all([
        fetchControlPlaneStateFromSupabase(),
        fetchAllHospitalsFromSupabase(),
      ]);
      if (cancelled || hasPendingControlPlaneSync()) return;
      if (!remoteState && (!remoteHospitals || remoteHospitals.length === 0)) return;

      skipNextCloudSyncRef.current = true;
      setState((prev) => {
        const base = remoteState ?? prev;
        let mergedHospitals = Array.isArray(base.hospitals) ? [...base.hospitals] : [];
        if (remoteHospitals && remoteHospitals.length > 0) {
          for (const remote of remoteHospitals) {
            const idx = mergedHospitals.findIndex(
              (h) =>
                h.id === remote.id ||
                h.tenantCode.trim().toUpperCase() === remote.tenantCode.trim().toUpperCase()
            );
            if (idx >= 0) {
              mergedHospitals[idx] = {
                ...mergedHospitals[idx],
                ...remote,
                administrators:
                  remote.administrators.length > 0
                    ? remote.administrators
                    : mergedHospitals[idx].administrators,
                branding: remote.branding?.displayName
                  ? remote.branding
                  : mergedHospitals[idx].branding,
              };
            } else {
              mergedHospitals.unshift(remote);
            }
          }
        }
        const next: EHMPState = {
          ...prev,
          ...base,
          hospitals: mergedHospitals,
          settings: {
            ...prev.settings,
            ...(base.settings ?? {}),
          },
        };
        saveEHMPState(next);
        return next;
      });
    };

    void hydrateFromCloud();
    const handleOnline = () => {
      void hydrateFromCloud();
    };
    window.addEventListener('online', handleOnline);
    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Cross-tab synchronization so newly registered hospitals appear immediately in other tabs
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === EHMP_STORAGE_KEY) {
        skipNextCloudSyncRef.current = true;
        setState(loadEHMPState());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const refreshStateFromStorage = useCallback((): EHMPState => {
    const latest = loadEHMPState();
    setState(latest);
    return latest;
  }, []);

  const hydrateHospitalRecord = useCallback((record: HospitalRecord) => {
    skipNextCloudSyncRef.current = true;
    setState((prev) => {
      const normCode = record.tenantCode.trim().toUpperCase();
      const idx = prev.hospitals.findIndex(
        (h) => h.id === record.id || h.tenantCode.trim().toUpperCase() === normCode
      );
      let nextHospitals: HospitalRecord[];
      if (idx >= 0) {
        const existing = prev.hospitals[idx];
        const merged: HospitalRecord = {
          ...existing,
          ...record,
          administrators:
            record.administrators.length > 0 ? record.administrators : existing.administrators,
          branding: record.branding?.displayName ? record.branding : existing.branding,
          customBillingAmount:
            typeof record.customBillingAmount === 'number' && record.customBillingAmount > 0
              ? record.customBillingAmount
              : existing.customBillingAmount,
        };
        nextHospitals = [...prev.hospitals];
        nextHospitals[idx] = merged;
      } else {
        nextHospitals = [record, ...prev.hospitals];
      }
      const next: EHMPState = { ...prev, hospitals: nextHospitals };
      saveEHMPState(next);
      return next;
    });
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = generateId('TST');
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4500);
    },
    []
  );

  const signInSuperAdmin = useCallback(
    async (passwordInput: string): Promise<{ ok: boolean; error?: string }> => {
      if (!passwordInput) {
        return { ok: false, error: 'Password is required.' };
      }

      const configuredEmail = (
        (import.meta.env.VITE_SUPER_ADMIN_EMAIL as string | undefined)?.trim() ||
        'admin@multiv8x.com'
      ).toLowerCase();
      const configuredPassword =
        (import.meta.env.VITE_SUPER_ADMIN_PASSWORD as string | undefined) || 'superadmin';

      if (passwordInput === configuredPassword) {
        const localSession: StoredAdminSession = {
          email: configuredEmail,
          mode: 'local',
          signedInAt: new Date().toISOString(),
        };
        saveStoredAdminSession(localSession);
        setAdminSession(localSession);
        notify('success', 'Signed in', 'Welcome back to Multiv8X Control Plane.');
        return { ok: true };
      }

      return { ok: false, error: 'Invalid password.' };
    },
    [notify]
  );

  const signOutSuperAdmin = useCallback(async () => {
    const currentMode = adminSession?.mode;
    if (currentMode === 'supabase' && isSupabaseConfigured()) {
      const supabase = getSupabaseClient();
      if (supabase) {
        try {
          await supabase.auth.signOut();
        } catch {
          // Proceed with local session teardown even if offline
        }
      }
    }
    saveStoredAdminSession(null);
    setAdminSession(null);
    setMobileMenuOpen(false);
    notify('info', 'Signed out', 'Your Control Plane session has been ended.');
  }, [adminSession?.mode, notify]);

  const navigate = useCallback((section: NavSection, hospitalId?: string | null) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
    if (section === 'hospitals') {
      setSelectedHospitalId(hospitalId ?? null);
    } else if (section === 'branding' && hospitalId) {
      setSelectedBrandingHospitalId(hospitalId);
    }
  }, []);

  const addHospital = useCallback(
    (values: HospitalFormValues): HospitalRecord => {
      const id = generateId('hosp').toLowerCase();
      const tenantCode = generateTenantCode(values.name);
      const plan = state.plans.find((p) => p.id === values.planId) ?? state.plans[0];
      const todayIso = new Date().toISOString().slice(0, 10);
      const renewal = new Date();
      renewal.setDate(renewal.getDate() + (values.status === 'active' ? 365 : plan.trialDays || 21));
      const renewalIso = renewal.toISOString().slice(0, 10);
      const initialStatus: HospitalStatus = values.status ?? 'trial';

      const newHospital: HospitalRecord = {
        id,
        tenantCode,
        name: values.name.trim(),
        type: values.type,
        email: values.email.trim(),
        telephone: values.telephone.trim(),
        address: values.address.trim(),
        country: values.country.trim(),
        state: values.state.trim(),
        city: values.city.trim(),
        currency: values.currency,
        timezone: values.timezone,
        website: values.website.trim(),
        status: initialStatus,
        deploymentType: values.deploymentType,
        planId: plan.id,
        billingCycle: values.billingCycle,
        customBillingAmount:
          typeof values.customBillingAmount === 'number' &&
          Number.isFinite(values.customBillingAmount) &&
          values.customBillingAmount > 0
            ? Math.round(values.customBillingAmount)
            : undefined,
        subscriptionStatus: initialStatus === 'active' ? 'active' : 'trial',
        registrationDate: todayIso,
        renewalDate: renewalIso,
        enabledModuleIds: values.enabledModuleIds.length > 0 ? values.enabledModuleIds : plan.entitledModuleIds,
        bedCapacity: Number(values.bedCapacity) || 0,
        activeUsersCount: 1,
        storageUsedGb: 2,
        branding: {
          displayName: values.name.trim(),
          tagline: values.type,
          logoDataUrl: values.logoDataUrl,
          primaryColor: '#0B0D10',
          secondaryColor: '#14171D',
          accentColor: '#E52421',
          supportEmail: values.email.trim(),
          loginHeadline: `${values.name.trim()} Staff Portal`,
          loginSubtext: 'Sign in with your hospital account to continue.',
        },
        administrators: [
          {
            id: generateId('adm').toLowerCase(),
            name: values.initialAdminName.trim(),
            email: values.initialAdminEmail.trim(),
            role: 'Primary Administrator',
            status: 'invited',
            lastLogin: null,
            phone: values.telephone.trim(),
          },
        ],
      };

      const newDeployment: DeploymentRecord = {
        id: generateId('dep').toLowerCase(),
        hospitalId: id,
        environmentName: `${values.deploymentType === 'cloud' ? 'prod' : values.deploymentType === 'hybrid' ? 'hyb' : 'onprem'}-${tenantCode.toLowerCase()}`,
        type: values.deploymentType,
        regionOrSite:
          values.deploymentType === 'on-premise'
            ? `${values.city || values.country} Data Centre`
            : `${values.country} Primary Region`,
        appVersion: state.settings.defaultAppVersion,
        health: 'healthy',
        connectionStatus: values.deploymentType === 'on-premise' ? 'pending_setup' : 'connected',
        lastSyncAt: new Date().toISOString(),
        uptimePercent: 100,
        databaseSchemaVersion: '20261218_04',
        notes: 'Initial deployment record created during onboarding.',
      };

      const newLicense: LicenseRecord = {
        id: generateId('lic').toLowerCase(),
        licenseKey: generateLicenseKey(tenantCode),
        hospitalId: id,
        planId: plan.id,
        deploymentType: values.deploymentType,
        issuedDate: todayIso,
        expiryDate: renewalIso,
        maxSeats: plan.maxUsers,
        usedSeats: 1,
        status: 'active',
        notes: 'Auto-generated licence key issued on tenant registration.',
      };

      const log = makeLogEntry(
        'hospital',
        'Registered hospital tenant',
        newHospital.name,
        `Created ${newHospital.type} (${tenantCode}) on ${plan.name} with ${values.deploymentType} deployment.`,
        'info',
        id
      );

      setState((prev) => {
        const next: EHMPState = {
          ...prev,
          hospitals: [newHospital, ...prev.hospitals],
          deployments: [newDeployment, ...prev.deployments],
          licenses: [newLicense, ...prev.licenses],
          activityLogs: [log, ...prev.activityLogs],
        };
        saveEHMPState(next);
        return next;
      });

      notify('success', 'Hospital registered', `${newHospital.name} is ready for workspace launch.`);
      return newHospital;
    },
    [notify, state.plans, state.settings.defaultAppVersion]
  );

  const updateHospital = useCallback(
    (id: string, updates: Partial<HospitalRecord>, summary?: string) => {
      setState((prev) => {
        const target = prev.hospitals.find((h) => h.id === id);
        if (!target) return prev;
        const updatedHospitals = prev.hospitals.map((h) => (h.id === id ? { ...h, ...updates } : h));
        const log = makeLogEntry(
          'hospital',
          'Updated hospital profile',
          updates.name ?? target.name,
          summary ?? 'Saved updated organization, subscription, or deployment details.',
          'info',
          id
        );
        return {
          ...prev,
          hospitals: updatedHospitals,
          activityLogs: [log, ...prev.activityLogs],
        };
      });
      notify('success', 'Changes saved', summary ?? 'Hospital record updated successfully.');
    },
    [notify]
  );

  const updateHospitalStatus = useCallback(
    (id: string, status: HospitalStatus) => {
      setState((prev) => {
        const target = prev.hospitals.find((h) => h.id === id);
        if (!target) return prev;
        const subStatus =
          status === 'suspended'
            ? 'past_due'
            : status === 'trial'
            ? 'trial'
            : status === 'active'
            ? 'active'
            : target.subscriptionStatus;
        const log = makeLogEntry(
          'hospital',
          `Changed status to ${status}`,
          target.name,
          `Tenant operational status transitioned from ${target.status} to ${status}.`,
          status === 'suspended' ? 'warning' : 'info',
          id
        );
        return {
          ...prev,
          hospitals: prev.hospitals.map((h) =>
            h.id === id ? { ...h, status, subscriptionStatus: subStatus } : h
          ),
          activityLogs: [log, ...prev.activityLogs],
        };
      });
      notify('success', 'Hospital status updated', `Status changed to ${status}.`);
    },
    [notify]
  );

  const updateHospitalBranding = useCallback(
    (id: string, branding: HospitalBranding) => {
      setState((prev) => {
        const target = prev.hospitals.find((h) => h.id === id);
        if (!target) return prev;
        const log = makeLogEntry(
          'branding',
          'Saved white-label branding',
          target.name,
          `Updated brand palette (${branding.primaryColor} / ${branding.secondaryColor} / ${branding.accentColor}) and portal copy.`,
          'info',
          id
        );
        return {
          ...prev,
          hospitals: prev.hospitals.map((h) => (h.id === id ? { ...h, branding } : h)),
          activityLogs: [log, ...prev.activityLogs],
        };
      });
      notify('success', 'Branding saved', 'White-label preview and tenant identity updated.');
    },
    [notify]
  );

  const toggleHospitalModule = useCallback(
    (hospitalId: string, moduleId: string) => {
      setState((prev) => {
        const target = prev.hospitals.find((h) => h.id === hospitalId);
        const mod = prev.modules.find((m) => m.id === moduleId);
        if (!target || !mod) return prev;
        const exists = target.enabledModuleIds.includes(moduleId);
        const nextIds = exists
          ? target.enabledModuleIds.filter((m) => m !== moduleId)
          : [...target.enabledModuleIds, moduleId];
        const log = makeLogEntry(
          'module',
          exists ? `Disabled ${mod.name}` : `Enabled ${mod.name}`,
          target.name,
          `Updated module entitlement for ${mod.code} (${mod.name}).`,
          'info',
          hospitalId
        );
        return {
          ...prev,
          hospitals: prev.hospitals.map((h) =>
            h.id === hospitalId ? { ...h, enabledModuleIds: nextIds } : h
          ),
          activityLogs: [log, ...prev.activityLogs],
        };
      });
    },
    []
  );

  const addHospitalAdmin = useCallback(
    (hospitalId: string, admin: Omit<HospitalAdministrator, 'id' | 'lastLogin'>) => {
      setState((prev) => {
        const target = prev.hospitals.find((h) => h.id === hospitalId);
        if (!target) return prev;
        const newAdmin: HospitalAdministrator = {
          ...admin,
          id: generateId('adm').toLowerCase(),
          lastLogin: null,
        };
        const log = makeLogEntry(
          'user',
          'Added hospital administrator',
          target.name,
          `Assigned ${newAdmin.name} (${newAdmin.role}) to tenant.`,
          'info',
          hospitalId
        );
        return {
          ...prev,
          hospitals: prev.hospitals.map((h) =>
            h.id === hospitalId
              ? { ...h, administrators: [...h.administrators, newAdmin] }
              : h
          ),
          activityLogs: [log, ...prev.activityLogs],
        };
      });
      notify('success', 'Administrator added', `${admin.name} added to hospital account.`);
    },
    [notify]
  );

  const updateHospitalAdminStatus = useCallback(
    (hospitalId: string, adminId: string, status: HospitalAdministrator['status']) => {
      setState((prev) => {
        const target = prev.hospitals.find((h) => h.id === hospitalId);
        if (!target) return prev;
        return {
          ...prev,
          hospitals: prev.hospitals.map((h) =>
            h.id === hospitalId
              ? {
                  ...h,
                  administrators: h.administrators.map((a) =>
                    a.id === adminId ? { ...a, status } : a
                  ),
                }
              : h
          ),
          activityLogs: [
            makeLogEntry(
              'user',
              `Administrator marked ${status}`,
              target.name,
              `Updated administrator access state to ${status}.`,
              status === 'disabled' ? 'warning' : 'info',
              hospitalId
            ),
            ...prev.activityLogs,
          ],
        };
      });
      notify('success', 'Administrator updated', `Access status changed to ${status}.`);
    },
    [notify]
  );

  const deleteHospital = useCallback(
    (id: string) => {
      deletedHospitalIdsRef.current.push(id);
      setState((prev) => {
        const target = prev.hospitals.find((h) => h.id === id);
        if (!target) return prev;
        const remainingHospitals = prev.hospitals.filter((h) => h.id !== id);
        return {
          ...prev,
          hospitals: remainingHospitals,
          deployments: prev.deployments.filter((d) => d.hospitalId !== id),
          licenses: prev.licenses.filter((l) => l.hospitalId !== id),
          activityLogs: [
            makeLogEntry(
              'hospital',
              'Removed hospital record',
              target.name,
              `Deleted tenant record ${target.tenantCode}.`,
              'critical'
            ),
            ...prev.activityLogs,
          ],
        };
      });
      setSelectedHospitalId((prev) => (prev === id ? null : prev));
      notify('info', 'Hospital record removed', 'Tenant record removed from directory.');
    },
    [notify]
  );

  const syncHospitalTelemetry = useCallback(
    (
      hospitalId: string,
      metrics: { activeUsersCount: number; bedCapacity: number; occupiedBedsCount: number }
    ) => {
      setState((prev) => {
        const target = prev.hospitals.find((h) => h.id === hospitalId);
        if (!target) return prev;
        if (
          target.activeUsersCount === metrics.activeUsersCount &&
          target.bedCapacity === metrics.bedCapacity &&
          target.occupiedBedsCount === metrics.occupiedBedsCount
        ) {
          return prev;
        }
        return {
          ...prev,
          hospitals: prev.hospitals.map((h) =>
            h.id === hospitalId
              ? {
                  ...h,
                  activeUsersCount: metrics.activeUsersCount,
                  bedCapacity: metrics.bedCapacity,
                  occupiedBedsCount: metrics.occupiedBedsCount,
                }
              : h
          ),
        };
      });
    },
    []
  );

  const addPlan = useCallback(
    (planInput: Omit<SubscriptionPlan, 'id'>): SubscriptionPlan => {
      const plan: SubscriptionPlan = { ...planInput, id: generateId('plan').toLowerCase() };
      setState((prev) => ({
        ...prev,
        plans: [...prev.plans, plan],
        activityLogs: [
          makeLogEntry(
            'subscription',
            'Created subscription plan',
            plan.name,
            `Configured ${plan.code} at ₦${plan.monthlyPrice.toLocaleString('en-NG')}/mo with ${plan.entitledModuleIds.length} modules.`,
            'info',
            plan.id
          ),
          ...prev.activityLogs,
        ],
      }));
      notify('success', 'Plan created', `${plan.name} is now available for assignment.`);
      return plan;
    },
    [notify]
  );

  const updatePlan = useCallback(
    (id: string, updates: Partial<SubscriptionPlan>) => {
      setState((prev) => {
        const target = prev.plans.find((p) => p.id === id);
        if (!target) return prev;
        return {
          ...prev,
          plans: prev.plans.map((p) => (p.id === id ? { ...p, ...updates } : p)),
          activityLogs: [
            makeLogEntry(
              'subscription',
              'Updated subscription plan',
              updates.name ?? target.name,
              'Updated pricing, quotas, or module entitlements.',
              'info',
              id
            ),
            ...prev.activityLogs,
          ],
        };
      });
      notify('success', 'Plan updated', 'Subscription plan changes saved locally.');
    },
    [notify]
  );

  const toggleGlobalModule = useCallback(
    (moduleId: string) => {
      setState((prev) => {
        const mod = prev.modules.find((m) => m.id === moduleId);
        if (!mod) return prev;
        const nextEnabled = !mod.globallyEnabled;
        return {
          ...prev,
          modules: prev.modules.map((m) =>
            m.id === moduleId ? { ...m, globallyEnabled: nextEnabled } : m
          ),
          activityLogs: [
            makeLogEntry(
              'module',
              nextEnabled ? 'Activated module in catalogue' : 'Deactivated module in catalogue',
              mod.name,
              `Global catalogue availability for ${mod.code} set to ${nextEnabled ? 'active' : 'inactive'}.`,
              nextEnabled ? 'info' : 'warning'
            ),
            ...prev.activityLogs,
          ],
        };
      });
      notify('success', 'Module catalogue updated', 'Availability changes saved.');
    },
    [notify]
  );

  const issueLicense = useCallback(
    (input: {
      hospitalId: string;
      planId: string;
      expiryDate: string;
      maxSeats: number;
      notes: string;
    }): LicenseRecord => {
      const hospital = state.hospitals.find((h) => h.id === input.hospitalId);
      const lic: LicenseRecord = {
        id: generateId('lic').toLowerCase(),
        licenseKey: generateLicenseKey(hospital?.tenantCode ?? 'EHMP-LIVE'),
        hospitalId: input.hospitalId,
        planId: input.planId,
        deploymentType: hospital?.deploymentType ?? 'cloud',
        issuedDate: new Date().toISOString().slice(0, 10),
        expiryDate: input.expiryDate,
        maxSeats: input.maxSeats,
        usedSeats: hospital?.activeUsersCount ?? 1,
        status: 'active',
        notes: input.notes,
      };
      setState((prev) => ({
        ...prev,
        licenses: [lic, ...prev.licenses],
        activityLogs: [
          makeLogEntry(
            'license',
            'Issued licence key',
            hospital?.name ?? 'Unknown Hospital',
            `Generated key ${lic.licenseKey} (${lic.maxSeats} seats, expires ${lic.expiryDate}).`,
            'info',
            input.hospitalId
          ),
          ...prev.activityLogs,
        ],
      }));
      notify('success', 'Licence issued', lic.licenseKey);
      return lic;
    },
    [notify, state.hospitals]
  );

  const updateLicenseStatus = useCallback(
    (id: string, status: LicenseStatus) => {
      setState((prev) => {
        const lic = prev.licenses.find((l) => l.id === id);
        if (!lic) return prev;
        const hospital = prev.hospitals.find((h) => h.id === lic.hospitalId);
        return {
          ...prev,
          licenses: prev.licenses.map((l) => (l.id === id ? { ...l, status } : l)),
          activityLogs: [
            makeLogEntry(
              'license',
              `Licence status set to ${status}`,
              hospital?.name ?? lic.licenseKey,
              `Key ${lic.licenseKey} marked as ${status}.`,
              status === 'revoked' ? 'critical' : status === 'suspended' ? 'warning' : 'info',
              lic.hospitalId
            ),
            ...prev.activityLogs,
          ],
        };
      });
      notify('success', 'Licence updated', `Status set to ${status}.`);
    },
    [notify]
  );

  const updateDeployment = useCallback(
    (id: string, updates: Partial<DeploymentRecord>) => {
      setState((prev) => {
        const dep = prev.deployments.find((d) => d.id === id);
        if (!dep) return prev;
        const hospital = prev.hospitals.find((h) => h.id === dep.hospitalId);
        return {
          ...prev,
          deployments: prev.deployments.map((d) => (d.id === id ? { ...d, ...updates } : d)),
          activityLogs: [
            makeLogEntry(
              'deployment',
              'Updated deployment record',
              hospital?.name ?? dep.environmentName,
              `Updated environment metadata for ${dep.environmentName}.`,
              updates.health === 'degraded' || updates.health === 'offline' ? 'warning' : 'info',
              dep.hospitalId
            ),
            ...prev.activityLogs,
          ],
        };
      });
      notify('success', 'Deployment record updated', 'Environment metadata saved.');
    },
    [notify]
  );

  const addPlatformUser = useCallback(
    (userInput: { name: string; email: string; role: PlatformRole; department: string }): PlatformUser => {
      const user: PlatformUser = {
        id: generateId('usr').toLowerCase(),
        name: userInput.name.trim(),
        email: userInput.email.trim(),
        role: userInput.role,
        department: userInput.department.trim(),
        status: 'invited',
        mfaEnabled: false,
        lastActive: null,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      setState((prev) => ({
        ...prev,
        users: [user, ...prev.users],
        activityLogs: [
          makeLogEntry(
            'user',
            'Invited platform user',
            user.name,
            `Issued invitation for ${user.email} as ${user.role}.`,
            'info'
          ),
          ...prev.activityLogs,
        ],
      }));
      notify('success', 'Platform user invited', `${user.name} added to operator directory.`);
      return user;
    },
    [notify]
  );

  const updatePlatformUser = useCallback(
    (id: string, updates: Partial<PlatformUser>) => {
      const isAvatarOnly =
        Object.keys(updates).length === 1 && 'avatarUrl' in updates;
      setState((prev) => {
        const user = prev.users.find((u) => u.id === id);
        if (!user) return prev;
        return {
          ...prev,
          users: prev.users.map((u) => (u.id === id ? { ...u, ...updates } : u)),
          activityLogs: [
            makeLogEntry(
              'user',
              isAvatarOnly ? 'Updated profile photo' : 'Updated platform user',
              updates.name ?? user.name,
              isAvatarOnly
                ? updates.avatarUrl
                  ? `Updated profile picture for ${user.name}.`
                  : `Removed profile picture for ${user.name}.`
                : `Updated role/status settings for ${user.email}.`,
              updates.status === 'suspended' ? 'warning' : 'info'
            ),
            ...prev.activityLogs,
          ],
        };
      });
      notify(
        'success',
        isAvatarOnly ? 'Profile photo updated' : 'User updated',
        isAvatarOnly
          ? updates.avatarUrl
            ? 'New profile picture saved.'
            : 'Profile picture removed.'
          : 'Operator account settings saved.'
      );
    },
    [notify]
  );

  const removePlatformUser = useCallback(
    (id: string) => {
      if (id === 'usr-super-admin') {
        notify('warning', 'Action blocked', 'The primary Super Administrator account cannot be removed.');
        return;
      }
      setState((prev) => {
        const user = prev.users.find((u) => u.id === id);
        if (!user) return prev;
        return {
          ...prev,
          users: prev.users.filter((u) => u.id !== id),
          activityLogs: [
            makeLogEntry(
              'user',
              'Removed platform user',
              user.name,
              `Removed operator account ${user.email} (${user.role}).`,
              'warning'
            ),
            ...prev.activityLogs,
          ],
        };
      });
      notify('info', 'User removed', 'Operator account removed from directory.');
    },
    [notify]
  );

  const markAlertRead = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      alerts: prev.alerts.map((a) => (a.id === id ? { ...a, read: true } : a)),
    }));
  }, []);

  const markAllAlertsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      alerts: prev.alerts.map((a) => ({ ...a, read: true })),
    }));
  }, []);

  const updateSettings = useCallback(
    (updates: Partial<PlatformSettings>) => {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...updates },
        activityLogs: [
          makeLogEntry(
            'settings',
            'Updated platform settings',
            prev.settings.platformName,
            'Saved updated global configuration.',
            'info'
          ),
          ...prev.activityLogs,
        ],
      }));
      notify('success', 'Settings saved', 'Platform preferences updated.');
    },
    [notify]
  );

  const restoreState = useCallback(
    (snapshot: EHMPState) => {
      setState(snapshot);
      saveEHMPState(snapshot);
      setSelectedHospitalId(null);
      setSelectedBrandingHospitalId(snapshot.hospitals[0]?.id ?? null);
      notify('success', 'Backup restored', `Loaded ${snapshot.hospitals.length} hospital record(s) from snapshot.`);
    },
    [notify]
  );

  const value = useMemo<EHMPContextValue>(
    () => ({
      state,
      activeSection,
      selectedHospitalId,
      selectedBrandingHospitalId,
      sidebarCollapsed,
      mobileMenuOpen,
      toasts,
      isSuperAdminAuthenticated: Boolean(adminSession),
      superAdminEmail: adminSession?.email ?? null,
      signInSuperAdmin,
      signOutSuperAdmin,
      navigate,
      setSelectedHospitalId,
      setSelectedBrandingHospitalId,
      setSidebarCollapsed,
      setMobileMenuOpen,
      notify,
      dismissToast,
      addHospital,
      updateHospital,
      updateHospitalStatus,
      updateHospitalBranding,
      toggleHospitalModule,
      addHospitalAdmin,
      updateHospitalAdminStatus,
      deleteHospital,
      syncHospitalTelemetry,
      addPlan,
      updatePlan,
      toggleGlobalModule,
      issueLicense,
      updateLicenseStatus,
      updateDeployment,
      addPlatformUser,
      updatePlatformUser,
      removePlatformUser,
      markAlertRead,
      markAllAlertsRead,
      updateSettings,
      restoreState,
      refreshStateFromStorage,
      hydrateHospitalRecord,
    }),
    [
      state,
      activeSection,
      selectedHospitalId,
      selectedBrandingHospitalId,
      sidebarCollapsed,
      mobileMenuOpen,
      toasts,
      adminSession,
      signInSuperAdmin,
      signOutSuperAdmin,
      navigate,
      notify,
      dismissToast,
      addHospital,
      updateHospital,
      updateHospitalStatus,
      updateHospitalBranding,
      toggleHospitalModule,
      addHospitalAdmin,
      updateHospitalAdminStatus,
      deleteHospital,
      syncHospitalTelemetry,
      addPlan,
      updatePlan,
      toggleGlobalModule,
      issueLicense,
      updateLicenseStatus,
      updateDeployment,
      addPlatformUser,
      updatePlatformUser,
      removePlatformUser,
      markAlertRead,
      markAllAlertsRead,
      updateSettings,
      restoreState,
      refreshStateFromStorage,
      hydrateHospitalRecord,
    ]
  );

  return <EHMPContext.Provider value={value}>{children}</EHMPContext.Provider>;
}

export function useEHMP(): EHMPContextValue {
  const ctx = useContext(EHMPContext);
  if (!ctx) throw new Error('useEHMP must be used inside EHMPProvider');
  return ctx;
}
