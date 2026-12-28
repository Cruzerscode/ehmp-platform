import React, { useEffect, useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { CURRENCIES, TIMEZONES } from '../data/seedData';
import { useEHMP } from '../context/EHMPContext';
import { formatDate, isValidEmail } from '../services/formatters';
import { PlatformSettings } from '../types/ehmp';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { FormField, inputClassName } from '../components/ui/FormField';
import { PageHeader } from '../components/ui/PageHeader';

export function SettingsPage() {
  const { state, updateSettings, resetDemoData, notify } = useEHMP();
  const [draft, setDraft] = useState<PlatformSettings>(state.settings);
  const [resetOpen, setResetOpen] = useState(false);

  useEffect(() => {
    setDraft(state.settings);
  }, [state.settings]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.platformName.trim()) {
      notify('error', 'Platform name required', 'Enter a valid platform display name.');
      return;
    }
    if (!isValidEmail(draft.supportEmail)) {
      notify('error', 'Invalid email', 'Enter a valid operator support email.');
      return;
    }
    updateSettings(draft);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Configuration · Local Browser State"
        title="Platform Settings"
        description="Configure global onboarding defaults, notice banner preferences, demonstration sandbox reset controls, and view target production architecture seams."
        actions={
          <Button variant="primary" icon={<Save className="w-4 h-4" />} onClick={handleSave}>
            Save Settings
          </Button>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSave}
          className="xl:col-span-8 bg-white border border-slate-200 rounded-lg p-6 space-y-7"
        >
          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A] font-display pb-2 border-b border-slate-200">
              Platform Identity &amp; Defaults
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Platform name" htmlFor="set-name" required>
                <input
                  id="set-name"
                  type="text"
                  value={draft.platformName}
                  onChange={(e) => setDraft((p) => ({ ...p, platformName: e.target.value }))}
                  className={inputClassName}
                />
              </FormField>
              <FormField label="Operator organization" htmlFor="set-org" required>
                <input
                  id="set-org"
                  type="text"
                  value={draft.operatorOrganization}
                  onChange={(e) => setDraft((p) => ({ ...p, operatorOrganization: e.target.value }))}
                  className={inputClassName}
                />
              </FormField>
              <FormField label="Platform support email" htmlFor="set-email" required>
                <input
                  id="set-email"
                  type="email"
                  value={draft.supportEmail}
                  onChange={(e) => setDraft((p) => ({ ...p, supportEmail: e.target.value }))}
                  className={inputClassName}
                />
              </FormField>
              <FormField label="Default application version" htmlFor="set-ver">
                <input
                  id="set-ver"
                  type="text"
                  value={draft.defaultAppVersion}
                  onChange={(e) => setDraft((p) => ({ ...p, defaultAppVersion: e.target.value }))}
                  className={`${inputClassName} font-mono`}
                />
              </FormField>
              <FormField label="Default currency" htmlFor="set-curr">
                <select
                  id="set-curr"
                  value={draft.defaultCurrency}
                  onChange={(e) => setDraft((p) => ({ ...p, defaultCurrency: e.target.value }))}
                  className={inputClassName}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Default time zone" htmlFor="set-tz">
                <select
                  id="set-tz"
                  value={draft.defaultTimezone}
                  onChange={(e) => setDraft((p) => ({ ...p, defaultTimezone: e.target.value }))}
                  className={inputClassName}
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Default trial duration (days)" htmlFor="set-trial">
                <input
                  id="set-trial"
                  type="number"
                  min={7}
                  max={90}
                  value={draft.defaultTrialDays}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, defaultTrialDays: Number(e.target.value) }))
                  }
                  className={`${inputClassName} font-mono tabular-nums`}
                />
              </FormField>
              <FormField label="Audit retention target (years)" htmlFor="set-ret">
                <input
                  id="set-ret"
                  type="number"
                  min={1}
                  max={25}
                  value={draft.dataRetentionYears}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, dataRetentionYears: Number(e.target.value) }))
                  }
                  className={`${inputClassName} font-mono tabular-nums`}
                />
              </FormField>
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A] font-display pb-2 border-b border-slate-200">
              Security Policy &amp; Console Banner
            </h2>
            <label className="flex items-start justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-sm font-medium text-[#0F172A]">
                  Require MFA for hospital administrators
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Policy flag reserved for future identity provider integration.
                </p>
              </div>
              <input
                type="checkbox"
                checked={draft.enforceMfaForHospitals}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, enforceMfaForHospitals: e.target.checked }))
                }
                className="mt-1 rounded border-slate-300"
              />
            </label>

            <label className="flex items-start justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-sm font-medium text-[#0F172A]">
                  Show top maintenance notice banner
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Displays a quiet amber notice beneath the navigation bar across this prototype.
                </p>
              </div>
              <input
                type="checkbox"
                checked={draft.maintenanceBannerEnabled}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, maintenanceBannerEnabled: e.target.checked }))
                }
                className="mt-1 rounded border-slate-300"
              />
            </label>

            {draft.maintenanceBannerEnabled ? (
              <FormField label="Banner message" htmlFor="set-banner">
                <input
                  id="set-banner"
                  type="text"
                  value={draft.maintenanceBannerMessage}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, maintenanceBannerMessage: e.target.value }))
                  }
                  className={inputClassName}
                />
              </FormField>
            ) : null}
          </section>
        </form>

        {/* Right Column: Demo Data Reset & Target Architecture */}
        <div className="xl:col-span-4 space-y-6">
          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A] font-display">
              Demonstration Sandbox Data
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              This prototype stores all hospitals, branding assets, plans, licences, deployments, and activity logs in your browser&apos;s <span className="font-mono">localStorage</span>. No external database or cloud backend is connected.
            </p>
            <p className="text-xs text-slate-500 font-mono">
              Seeded: {formatDate(state.lastResetAt, true)}
            </p>
            <Button
              variant="secondary"
              icon={<RotateCcw className="w-3.5 h-3.5" />}
              onClick={() => setResetOpen(true)}
            >
              Reset Demo Data
            </Button>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
            <h2 className="text-sm font-semibold text-[#0F172A] font-display">
              Planned Backend Architecture
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Frontend state and storage adapters are isolated under <span className="font-mono">src/services/</span> and <span className="font-mono">src/context/</span> for straightforward replacement with:
            </p>
            <ul className="space-y-2 text-xs text-slate-700 pt-1">
              <li className="flex justify-between gap-2 pb-1.5 border-b border-slate-100">
                <span className="text-slate-500">API layer</span>
                <span className="font-medium">NestJS REST / GraphQL</span>
              </li>
              <li className="flex justify-between gap-2 pb-1.5 border-b border-slate-100">
                <span className="text-slate-500">Database &amp; ORM</span>
                <span className="font-medium">PostgreSQL + Prisma</span>
              </li>
              <li className="flex justify-between gap-2 pb-1.5 border-b border-slate-100">
                <span className="text-slate-500">Tenancy model</span>
                <span className="font-medium">Isolated schema per tenant</span>
              </li>
              <li className="flex justify-between gap-2 pb-1.5 border-b border-slate-100">
                <span className="text-slate-500">Auth &amp; RBAC</span>
                <span className="font-medium">OIDC / SAML + MFA</span>
              </li>
              <li className="flex justify-between gap-2">
                <span className="text-slate-500">Provisioning</span>
                <span className="font-medium">Async worker pipeline</span>
              </li>
            </ul>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset all demonstration data?"
        description="Restores the default 12 sample hospitals, plans, deployments, licences, branding themes, and activity log entries."
        confirmLabel="Reset Sandbox"
        destructive
        onConfirm={resetDemoData}
      />
    </div>
  );
}
