/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { AppShell } from './components/layout/AppShell';
import { SuperAdminLoginScreen } from './components/layout/SuperAdminLoginScreen';
import {
  extractPortalTenantCodeFromLocation,
  getEnvDefaultTenantCode,
  isSuperAdminRouteFromLocation,
  normalizeTenantCode,
} from './services/portalUrl';
import { HospitalLoginScreen } from './components/hospital-ops/HospitalLoginScreen';
import { HospitalPortalNotFound } from './components/hospital-ops/HospitalPortalNotFound';
import { HospitalWorkspaceShell } from './components/hospital-ops/HospitalWorkspaceShell';
import { EHMPProvider, useEHMP } from './context/EHMPContext';
import { HospitalOpsProvider, useHospitalOps } from './context/HospitalOpsContext';
import { ActivityLogsPage } from './pages/ActivityLogsPage';
import { BrandingPage } from './pages/BrandingPage';
import { DeploymentsPage } from './pages/DeploymentsPage';
import { HospitalsPage } from './pages/HospitalsPage';
import { LicensesPage } from './pages/LicensesPage';
import { ModulesPage } from './pages/ModulesPage';
import { OverviewPage } from './pages/OverviewPage';
import { PlatformUsersPage } from './pages/PlatformUsersPage';
import { SettingsPage } from './pages/SettingsPage';
import { SubscriptionsPage } from './pages/SubscriptionsPage';
import { HospitalAntenatalPage } from './pages/hospital-ops/HospitalAntenatalPage';
import { HospitalAppointmentsPage } from './pages/hospital-ops/HospitalAppointmentsPage';
import { HospitalBillingPage } from './pages/hospital-ops/HospitalBillingPage';
import { HospitalCatalogAdminPage } from './pages/hospital-ops/HospitalCatalogAdminPage';
import { HospitalClinicalPage } from './pages/hospital-ops/HospitalClinicalPage';
import { HospitalDashboardPage } from './pages/hospital-ops/HospitalDashboardPage';
import { HospitalEmergencyPage } from './pages/hospital-ops/HospitalEmergencyPage';
import { HospitalLabPage } from './pages/hospital-ops/HospitalLabPage';
import { HospitalPatientsPage } from './pages/hospital-ops/HospitalPatientsPage';
import { HospitalPharmacyPage } from './pages/hospital-ops/HospitalPharmacyPage';
import { HospitalRadiologyPage } from './pages/hospital-ops/HospitalRadiologyPage';
import { HospitalStaffPage } from './pages/hospital-ops/HospitalStaffPage';
import { HospitalTheaterPage } from './pages/hospital-ops/HospitalTheaterPage';
import { HospitalWardsPage } from './pages/hospital-ops/HospitalWardsPage';
import { PatientProfilePage } from './pages/hospital-ops/PatientProfilePage';

function ControlPlaneRouter() {
  const { activeSection } = useEHMP();

  switch (activeSection) {
    case 'overview':
      return <OverviewPage />;
    case 'hospitals':
      return <HospitalsPage />;
    case 'subscriptions':
      return <SubscriptionsPage />;
    case 'licenses':
      return <LicensesPage />;
    case 'deployments':
      return <DeploymentsPage />;
    case 'modules':
      return <ModulesPage />;
    case 'branding':
      return <BrandingPage />;
    case 'users':
      return <PlatformUsersPage />;
    case 'activity':
      return <ActivityLogsPage />;
    case 'settings':
      return <SettingsPage />;
    default:
      return <OverviewPage />;
  }
}

function HospitalOpsRouter() {
  const { activePage } = useHospitalOps();

  switch (activePage) {
    case 'dashboard':
      return <HospitalDashboardPage />;
    case 'patients':
      return <HospitalPatientsPage />;
    case 'appointments':
      return <HospitalAppointmentsPage />;
    case 'emergency':
      return <HospitalEmergencyPage />;
    case 'patient_profile':
      return <PatientProfilePage />;
    case 'clinical':
      return <HospitalClinicalPage />;
    case 'lab':
      return <HospitalLabPage />;
    case 'radiology':
      return <HospitalRadiologyPage />;
    case 'pharmacy':
      return <HospitalPharmacyPage />;
    case 'antenatal':
      return <HospitalAntenatalPage />;
    case 'theater':
      return <HospitalTheaterPage />;
    case 'billing':
      return <HospitalBillingPage />;
    case 'wards':
      return <HospitalWardsPage />;
    case 'catalog':
      return <HospitalCatalogAdminPage />;
    case 'staff':
      return <HospitalStaffPage />;
    default:
      return <HospitalDashboardPage />;
  }
}

function WorkspaceSwitch() {
  const { isSuperAdminAuthenticated } = useEHMP();
  const {
    activeHospital,
    portalTenantCode,
    portalHospital,
    isStandalonePortal,
    isPortalPreview,
    portalLookupState,
    portalNotFound,
    authenticatedStaff,
    exitPortalPreview,
  } = useHospitalOps();

  if (isStandalonePortal) {
    const previewBanner = isPortalPreview ? (
      <button
        type="button"
        onClick={exitPortalPreview}
        className="fixed bottom-4 right-4 z-[60] inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-[#0B1628]/92 px-3.5 py-2 text-xs font-medium text-white shadow-lg backdrop-blur-sm transition-colors hover:bg-[#1E3A5F]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Exit Portal Preview</span>
      </button>
    ) : null;

    if (!portalHospital) {
      if (portalNotFound) {
        return (
          <>
            <HospitalPortalNotFound tenantCode={portalTenantCode ?? 'UNKNOWN'} />
            {previewBanner}
          </>
        );
      }
      if (portalLookupState === 'idle' || portalLookupState === 'checking') {
        return (
          <>
            <div className="min-h-screen multiv8x-obsidian-hero flex items-center justify-center p-6">
              <div className="max-w-sm w-full bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4 shadow-2xl">
                <div className="w-11 h-11 rounded-lg bg-red-50 border border-red-200 text-[#E52421] flex items-center justify-center mx-auto">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
                <div className="space-y-1">
                  <h1 className="font-display text-base font-bold tracking-tight text-[#14171D]">
                    Locating hospital portal...
                  </h1>
                  <p className="text-xs text-slate-500">
                    Verifying tenant access for{' '}
                    <span className="font-mono text-[#14171D]">{portalTenantCode ?? ''}</span>
                  </p>
                </div>
              </div>
            </div>
            {previewBanner}
          </>
        );
      }
      return (
        <>
          <HospitalPortalNotFound tenantCode={portalTenantCode ?? 'UNKNOWN'} />
          {previewBanner}
        </>
      );
    }
    if (!authenticatedStaff) {
      return (
        <>
          <HospitalLoginScreen hospital={portalHospital} />
          {previewBanner}
        </>
      );
    }
    return (
      <>
        <HospitalWorkspaceShell>
          <HospitalOpsRouter />
        </HospitalWorkspaceShell>
        {previewBanner}
      </>
    );
  }

  if (activeHospital) {
    return (
      <HospitalWorkspaceShell>
        <HospitalOpsRouter />
      </HospitalWorkspaceShell>
    );
  }

  if (!isSuperAdminAuthenticated) {
    return <SuperAdminLoginScreen />;
  }

  return (
    <AppShell>
      <ControlPlaneRouter />
    </AppShell>
  );
}

export default function App() {
  const needsNodeConfigCheck =
    typeof window !== 'undefined' &&
    !extractPortalTenantCodeFromLocation() &&
    !isSuperAdminRouteFromLocation();

  const [runtimeDefaultTenantCode, setRuntimeDefaultTenantCode] = useState<string | null>(() =>
    getEnvDefaultTenantCode()
  );
  const [nodeConfigResolved, setNodeConfigResolved] = useState<boolean>(
    () => !needsNodeConfigCheck || Boolean(getEnvDefaultTenantCode())
  );

  useEffect(() => {
    if (!needsNodeConfigCheck) {
      setNodeConfigResolved(true);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 1800);

    const loadNodeConfig = async () => {
      try {
        const res = await fetch('/api/node-config', {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) return;
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) return;
        const data = (await res.json()) as { defaultTenantCode?: unknown };
        if (cancelled) return;
        if (typeof data?.defaultTenantCode === 'string' && data.defaultTenantCode.trim()) {
          setRuntimeDefaultTenantCode(normalizeTenantCode(data.defaultTenantCode));
        }
      } catch {
        // Silent fallback when no LAN node host is present
      } finally {
        window.clearTimeout(timeout);
        if (!cancelled) {
          setNodeConfigResolved(true);
        }
      }
    };

    void loadNodeConfig();

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [needsNodeConfigCheck]);

  if (!nodeConfigResolved) {
    return (
      <div className="min-h-screen multiv8x-obsidian-hero flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4 shadow-2xl">
          <div className="w-11 h-11 rounded-lg bg-red-50 border border-red-200 text-[#E52421] flex items-center justify-center mx-auto">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
          <div className="space-y-1">
            <h1 className="font-display text-base font-bold tracking-tight text-[#14171D]">
              Starting Multiv8X Hospital Portal...
            </h1>
            <p className="text-xs text-slate-500">
              Checking local hospital node configuration
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <EHMPProvider>
      <HospitalOpsProvider runtimeDefaultTenantCode={runtimeDefaultTenantCode}>
        <WorkspaceSwitch />
      </HospitalOpsProvider>
    </EHMPProvider>
  );
}
