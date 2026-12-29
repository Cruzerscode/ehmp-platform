import React, { useEffect, useRef, useState } from 'react';
import { Download, Save, Upload } from 'lucide-react';
import { CURRENCIES, TIMEZONES } from '../data/seedData';
import { useEHMP } from '../context/EHMPContext';
import { formatDate, isValidEmail } from '../services/formatters';
import { EHMPState, PlatformSettings } from '../types/ehmp';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { FormField, inputClassName } from '../components/ui/FormField';
import { PageHeader } from '../components/ui/PageHeader';
import { PWAInstallButton } from '../components/ui/PWAInstallButton';

export function SettingsPage() {
  const { state, updateSettings, restoreState, notify } = useEHMP();
  const [draft, setDraft] = useState<PlatformSettings>(state.settings);
  const [pendingRestore, setPendingRestore] = useState<EHMPState | null>(null);
  const [pendingFileName, setPendingFileName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const handleExportBackup = () => {
    try {
      const payload = {
        format: 'ehmp-platform-backup-v1',
        exportedAt: new Date().toISOString(),
        data: state,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `ehmp-control-plane-backup-${stamp}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      notify('success', 'Backup downloaded', 'Full platform configuration and tenant directory exported.');
    } catch {
      notify('error', 'Export failed', 'Unable to generate the JSON backup file.');
    }
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const candidate: EHMPState =
          parsed && parsed.format === 'ehmp-platform-backup-v1' && parsed.data
            ? parsed.data
            : parsed;

        if (
          !candidate ||
          !Array.isArray(candidate.hospitals) ||
          !Array.isArray(candidate.plans) ||
          !Array.isArray(candidate.modules) ||
          !candidate.settings
        ) {
          notify('error', 'Invalid backup file', 'The selected JSON does not match the EHMP platform schema.');
          return;
        }
        setPendingFileName(file.name);
        setPendingRestore(candidate);
      } catch {
        notify('error', 'Unreadable JSON file', 'Please select a valid EHMP JSON backup snapshot.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Configuration · Global Platform Controls"
        title="Platform Settings"
        description="Configure global onboarding defaults, notice banner preferences, JSON backup & restore, and offline application installation."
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
                  Enforced when external identity provider (OIDC / SAML) is connected.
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
                  Show top operational notice banner
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Displays a quiet amber maintenance or release notice beneath the top navigation bar.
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

        {/* Right Column: Database Backup & Restore + App Install */}
        <div className="xl:col-span-4 space-y-6">
          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A] font-display">
              Database Backup &amp; Restore
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Export a full JSON snapshot of all hospitals, subscription plans, licences, deployments, and audit logs for offsite archival, or restore from a previous backup.
            </p>
            <p className="text-xs text-slate-500 font-mono">
              Initialized: {formatDate(state.lastResetAt, true)}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileSelected}
              className="hidden"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                size="sm"
                icon={<Download className="w-3.5 h-3.5" />}
                onClick={handleExportBackup}
              >
                Download Backup
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={<Upload className="w-3.5 h-3.5" />}
                onClick={() => fileInputRef.current?.click()}
              >
                Restore JSON
              </Button>
            </div>
            <div className="pt-2 border-t border-slate-100">
              <PWAInstallButton />
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
            <h2 className="text-sm font-semibold text-[#0F172A] font-display">
              Production Infrastructure
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              EHMP runs offline-first with automatic background synchronization when connected to your cloud backend.
            </p>
            <ul className="space-y-2 text-xs text-slate-700 pt-1">
              <li className="flex justify-between gap-2 pb-1.5 border-b border-slate-100">
                <span className="text-slate-500">Default currency</span>
                <span className="font-medium font-mono">NGN (₦)</span>
              </li>
              <li className="flex justify-between gap-2 pb-1.5 border-b border-slate-100">
                <span className="text-slate-500">Default time zone</span>
                <span className="font-medium font-mono">Africa/Lagos</span>
              </li>
              <li className="flex justify-between gap-2 pb-1.5 border-b border-slate-100">
                <span className="text-slate-500">Offline storage</span>
                <span className="font-medium">Local Cache + Sync Queue</span>
              </li>
              <li className="flex justify-between gap-2 pb-1.5 border-b border-slate-100">
                <span className="text-slate-500">Tenancy model</span>
                <span className="font-medium">Isolated per hospital</span>
              </li>
              <li className="flex justify-between gap-2">
                <span className="text-slate-500">Cloud sync adapter</span>
                <span className="font-medium">Supabase PostgREST</span>
              </li>
            </ul>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingRestore)}
        onClose={() => {
          setPendingRestore(null);
          setPendingFileName('');
        }}
        title="Restore platform backup?"
        description={
          pendingRestore
            ? `Replace current Control Plane state with "${pendingFileName}" (${pendingRestore.hospitals.length} hospitals, ${pendingRestore.plans.length} plans, ${pendingRestore.licenses.length} licences).`
            : ''
        }
        confirmLabel="Restore Backup"
        onConfirm={() => {
          if (pendingRestore) {
            restoreState(pendingRestore);
          }
          setPendingRestore(null);
          setPendingFileName('');
        }}
      />
    </div>
  );
}
