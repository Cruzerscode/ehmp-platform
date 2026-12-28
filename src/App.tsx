/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppShell } from './components/layout/AppShell';
import { EHMPProvider, useEHMP } from './context/EHMPContext';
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

function ActivePageRouter() {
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

export default function App() {
  return (
    <EHMPProvider>
      <AppShell>
        <ActivePageRouter />
      </AppShell>
    </EHMPProvider>
  );
}
