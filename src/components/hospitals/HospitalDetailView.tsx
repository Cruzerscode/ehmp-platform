import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  Link2,
  Loader2,
  Package,
  Palette,
  PauseCircle,
  PlayCircle,
  Plus,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useEHMP } from '../../context/EHMPContext';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { ROLE_LABELS } from '../../services/hospitalOpsStorage';
import {
  formatBillingCycleUnit,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatRelativeTime,
  getContractedBillingAmount,
  getHospitalAnnualEquivalent,
  getHospitalMonthlyEquivalent,
  hasCustomBillingAmount,
  isValidEmail,
} from '../../services/formatters';
import { buildHospitalPortalUrl, copyHospitalPortalUrl } from '../../services/portalLink';
import {
  buildHospitalSetupZipFilename,
  downloadCompleteHospitalBundle,
} from '../../services/hospitalBundleExporter';
import {
  buildHospitalNodeInstallerFilename,
  downloadHospitalNodeInstaller,
} from '../../services/nodeProvisioning';
import { BillingCycle, HospitalAdministrator, HospitalRecord } from '../../types/ehmp';
import { BrandingPreview } from '../branding/BrandingPreview';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { FormField, inputClassName } from '../ui/FormField';
import { HospitalMark } from '../ui/HospitalMark';
import { Modal } from '../ui/Modal';
import { StatusIndicator } from '../ui/StatusIndicator';
import { Tabs } from '../ui/Tabs';
import { HospitalFormModal } from './HospitalFormModal';

type DetailTab =
  | 'overview'
  | 'branding'
  | 'subscription'
  | 'modules'
  | 'deployment'
  | 'administrators'
  | 'activity';

interface HospitalDetailViewProps {
  hospital: HospitalRecord;
  onBack: () => void;
}

export function HospitalDetailView({ hospital, onBack }: HospitalDetailViewProps) {
  const {
    state,
    navigate,
    updateHospitalStatus,
    toggleHospitalModule,
    addHospitalAdmin,
    updateHospitalAdminStatus,
    deleteHospital,
    updateHospital,
    notify,
  } = useEHMP();
  const { launchHospital, previewHospitalPortal, getHospitalOpsData } = useHospitalOps();
  const liveOpsData = getHospitalOpsData(hospital.id);
  const [bundlingHospital, setBundlingHospital] = useState(false);

  const handleDownloadFullBundle = async () => {
    setBundlingHospital(true);
    notify(
      'info',
      'Preparing hospital package...',
      `Packaging ${hospital.name} (${hospital.tenantCode}) with Windows installer and pre-seeded database.`
    );
    try {
      const { filename, fullServerBundle } = await downloadCompleteHospitalBundle(hospital, {
        existingOpsData: liveOpsData,
      });
      notify(
        'success',
        fullServerBundle ? 'Complete hospital package downloaded' : 'Hospital setup kit downloaded',
        fullServerBundle
          ? `Saved ${filename} with the full platform, Windows installer, pre-seeded database, and README.`
          : `Saved ${filename} with Windows installer, configuration, pre-seeded database, schema.sql, and README.`
      );
    } catch {
      notify('error', 'Download failed', `Could not package ${hospital.name}. Please try again.`);
    } finally {
      setBundlingHospital(false);
    }
  };
  const onDutyStaff = useMemo(
    () => (liveOpsData?.staff ?? []).filter((s) => s.isOnDuty && s.status !== 'suspended'),
    [liveOpsData]
  );

  const [tab, setTab] = useState<DetailTab>('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [statusConfirmOpen, setStatusConfirmOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState<'login' | 'dashboard'>('login');

  // Add Administrator modal state
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminRole, setAdminRole] = useState<HospitalAdministrator['role']>('IT Lead');
  const [adminError, setAdminError] = useState('');

  // Inline custom negotiated pricing state
  const [customPriceDraft, setCustomPriceDraft] = useState<string>(
    hospital.customBillingAmount && hospital.customBillingAmount > 0
      ? String(hospital.customBillingAmount)
      : ''
  );

  React.useEffect(() => {
    setCustomPriceDraft(
      hospital.customBillingAmount && hospital.customBillingAmount > 0
        ? String(hospital.customBillingAmount)
        : ''
    );
  }, [hospital.id, hospital.customBillingAmount]);

  const plan = state.plans.find((p) => p.id === hospital.planId);
  const deployment = state.deployments.find((d) => d.hospitalId === hospital.id);
  const hospitalLicenses = state.licenses.filter((l) => l.hospitalId === hospital.id);
  const hospitalLogs = useMemo(
    () =>
      state.activityLogs.filter(
        (l) => l.targetId === hospital.id || l.targetName === hospital.name
      ),
    [state.activityLogs, hospital.id, hospital.name]
  );

  const storagePercent = plan ? Math.min(100, Math.round((hospital.storageUsedGb / plan.maxStorageGb) * 100)) : 0;
  const userPercent = plan ? Math.min(100, Math.round((hospital.activeUsersCount / plan.maxUsers) * 100)) : 0;

  const handleAddAdmin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminName.trim()) {
      setAdminError('Administrator name is required.');
      return;
    }
    if (!isValidEmail(adminEmail)) {
      setAdminError('Enter a valid email address.');
      return;
    }
    addHospitalAdmin(hospital.id, {
      name: adminName.trim(),
      email: adminEmail.trim(),
      role: adminRole,
      status: 'invited',
    });
    setAdminName('');
    setAdminEmail('');
    setAdminError('');
    setAdminModalOpen(false);
  };

  const tabItems: Array<{ id: DetailTab; label: string; count?: number }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'branding', label: 'Branding' },
    { id: 'subscription', label: 'Subscription' },
    { id: 'modules', label: 'Modules', count: hospital.enabledModuleIds.length },
    { id: 'deployment', label: 'Deployment' },
    { id: 'administrators', label: 'Administrators', count: hospital.administrators.length },
    { id: 'activity', label: 'Activity', count: hospitalLogs.length },
  ];

  return (
    <div className="space-y-6">
      {/* Top Return & Header */}
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0F172A] mb-4 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Hospitals
        </button>

        <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-start gap-4 min-w-0">
              <HospitalMark
                name={hospital.name}
                logoDataUrl={hospital.branding.logoDataUrl}
                primaryColor={hospital.branding.primaryColor}
                size="xl"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h1 className="text-xl sm:text-2xl font-semibold text-[#0F172A] font-display tracking-tight">
                    {hospital.name}
                  </h1>
                  <StatusIndicator status={hospital.status} />
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  {hospital.type} · {hospital.city}, {hospital.country} ·{' '}
                  <span className="font-mono text-xs text-slate-500">{hospital.tenantCode}</span>
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span>Plan: <strong className="text-slate-800">{plan?.name ?? '—'}</strong></span>
                  <span className="capitalize">Deployment: <strong className="text-slate-800">{hospital.deploymentType}</strong></span>
                  <span>Registered: <strong className="font-mono text-slate-800">{formatDate(hospital.registrationDate)}</strong></span>
                  <span>Renewal: <strong className="font-mono text-slate-800">{formatDate(hospital.renewalDate)}</strong></span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                variant="primary"
                icon={<ExternalLink className="w-3.5 h-3.5" />}
                onClick={() => launchHospital(hospital.id)}
              >
                Launch Hospital Workspace
              </Button>
              <Button
                variant="secondary"
                icon={<Link2 className="w-3.5 h-3.5" />}
                onClick={() => {
                  void copyHospitalPortalUrl(hospital).then(({ ok, url }) => {
                    if (ok) {
                      notify('success', 'Portal link copied', `${hospital.name} self-contained portal URL copied to clipboard.`);
                    } else {
                      notify('info', 'Portal link ready', url);
                    }
                  });
                }}
              >
                Copy Portal Link
              </Button>
              <Button
                variant="secondary"
                icon={<Eye className="w-3.5 h-3.5" />}
                onClick={() => previewHospitalPortal(hospital.id)}
              >
                Preview Hospital Portal
              </Button>
              <Button
                variant="secondary"
                disabled={bundlingHospital}
                icon={
                  bundlingHospital ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Package className="w-3.5 h-3.5 text-[#E52421]" />
                  )
                }
                title={`Download complete standalone ${hospital.name} platform (${buildHospitalSetupZipFilename(hospital)}) including app files, installers, pre-seeded offline DB, and README`}
                onClick={() => void handleDownloadFullBundle()}
              >
                {bundlingHospital ? 'Bundling Hospital...' : 'Download Hospital (.zip)'}
              </Button>
              <Button
                variant="secondary"
                icon={<Download className="w-3.5 h-3.5" />}
                title={`1. Cloud: Share /hospital/${hospital.tenantCode} · 2. On-Prem/LAN: Run ${buildHospitalNodeInstallerFilename(hospital)} in the Master folder · 3. Admin Login: Select Primary Admin, password "admin"`}
                onClick={() => {
                  const filename = downloadHospitalNodeInstaller(hospital, {
                    existingOpsData: liveOpsData,
                  });
                  notify(
                    'success',
                    'Hospital Node Installer downloaded',
                    `Saved ${filename} with pre-seeded offline data for ${hospital.name}.`
                  );
                }}
              >
                Installer Script Only (.bat)
              </Button>
              <a
                href={buildHospitalPortalUrl(hospital)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-sm font-medium rounded-md border border-slate-300 bg-white text-[#0F172A] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span>Open Live Hospital Link</span>
              </a>
              <Button variant="secondary" icon={<Edit3 className="w-3.5 h-3.5" />} onClick={() => setEditOpen(true)}>
                Edit Details
              </Button>
              <Button
                variant="secondary"
                icon={
                  hospital.status === 'suspended' ? (
                    <PlayCircle className="w-3.5 h-3.5" />
                  ) : (
                    <PauseCircle className="w-3.5 h-3.5" />
                  )
                }
                onClick={() => setStatusConfirmOpen(true)}
              >
                {hospital.status === 'suspended' ? 'Reactivate' : 'Suspend'}
              </Button>
              <Button
                variant="ghost"
                aria-label="Delete hospital record"
                icon={<Trash2 className="w-4 h-4 text-red-600" />}
                onClick={() => setDeleteOpen(true)}
              />
            </div>
          </div>

          <div className="mt-5 -mb-5 sm:-mb-6">
            <Tabs items={tabItems} activeId={tab} onChange={setTab} />
          </div>
        </div>
      </div>

      {/* Tab Content */}
      {tab === 'overview' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-6 space-y-6">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] font-display mb-4">
                Organization Profile
              </h2>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Official email</dt>
                  <dd className="mt-0.5 text-[#0F172A] font-medium break-all">{hospital.email}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Telephone</dt>
                  <dd className="mt-0.5 font-mono text-[#0F172A]">{hospital.telephone}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-slate-500">Physical address</dt>
                  <dd className="mt-0.5 text-[#0F172A]">
                    {hospital.address}, {hospital.city}, {hospital.state}, {hospital.country}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Currency &amp; Time zone</dt>
                  <dd className="mt-0.5 font-mono text-xs text-[#0F172A]">
                    {hospital.currency} · {hospital.timezone}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Website</dt>
                  <dd className="mt-0.5 text-[#0F172A] flex items-center gap-1.5">
                    {hospital.website ? (
                      <>
                        <span className="truncate">{hospital.website}</span>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </>
                    ) : (
                      <span className="text-slate-400">Not configured</span>
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="pt-5 border-t border-slate-200">
              <h3 className="text-sm font-semibold text-[#0F172A] font-display mb-3">
                Primary Administrator
              </h3>
              {hospital.administrators[0] ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-[#0F172A]">
                      {hospital.administrators[0].name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {hospital.administrators[0].email} · {hospital.administrators[0].role}
                    </p>
                  </div>
                  <StatusIndicator status={hospital.administrators[0].status} compact />
                </div>
              ) : (
                <p className="text-sm text-slate-500">No administrator assigned.</p>
              )}
            </div>

            <div className="pt-5 border-t border-slate-200">
              <div className="flex items-center justify-between gap-3 mb-3">
                <h3 className="text-sm font-semibold text-[#0F172A] font-display flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-700" />
                  Currently On-Duty / Active Staff
                </h3>
                <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900">
                  {onDutyStaff.length} On Duty
                </span>
              </div>
              {onDutyStaff.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No staff members are currently clocked in for this hospital.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {onDutyStaff.map((member) => (
                    <div
                      key={member.id}
                      className="p-3 rounded-md border border-emerald-200 bg-emerald-50/40 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0F172A] truncate">
                          {member.name}
                        </p>
                        <p className="text-[11px] text-slate-600 truncate">
                          {ROLE_LABELS[member.role]} · {member.department}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[10px] font-semibold text-emerald-900">
                          {member.assignedShift ?? member.shift}
                        </p>
                        <p className="text-[10px] font-mono text-emerald-800">
                          {member.clockedInAt ? formatDateTime(member.clockedInAt) : 'Active'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            <h2 className="text-base font-semibold text-[#0F172A] font-display">
              Capacity &amp; Usage
            </h2>
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-600">Active staff users</span>
                  <span className="font-mono tabular-nums text-[#0F172A]">
                    {hospital.activeUsersCount} / {plan?.maxUsers ?? '—'}
                  </span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0B1628] rounded-full"
                    style={{ width: `${userPercent}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-600">Storage utilization</span>
                  <span className="font-mono tabular-nums text-[#0F172A]">
                    {hospital.storageUsedGb.toLocaleString()} GB / {plan?.maxStorageGb.toLocaleString() ?? '—'} GB
                  </span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1D4ED8] rounded-full"
                    style={{ width: `${storagePercent}%` }}
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-slate-500">
                    {hospital.occupiedBedsCount !== undefined ? 'Beds occupied / total' : 'Bed capacity'}
                  </p>
                  <p className="text-xl font-semibold font-mono tabular-nums text-[#0F172A] mt-0.5">
                    {hospital.occupiedBedsCount !== undefined
                      ? `${hospital.occupiedBedsCount} / ${hospital.bedCapacity}`
                      : hospital.bedCapacity}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Enabled modules</p>
                  <p className="text-xl font-semibold font-mono tabular-nums text-[#0F172A] mt-0.5">
                    {hospital.enabledModuleIds.length}/{state.modules.length}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'branding' ? (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] font-display">
                White-Label Identity Preview
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Hospital-specific colours, logo, and login screen copy persisted independently per tenant.
              </p>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
                <button
                  type="button"
                  onClick={() => setPreviewMode('login')}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    previewMode === 'login' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Login Screen
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('dashboard')}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    previewMode === 'dashboard' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Dashboard Shell
                </button>
              </div>
              <Button
                variant="primary"
                size="sm"
                icon={<Palette className="w-3.5 h-3.5" />}
                onClick={() => navigate('branding', hospital.id)}
              >
                Customize in Branding Studio
              </Button>
            </div>
          </div>
          <BrandingPreview
            hospitalName={hospital.name}
            branding={hospital.branding}
            mode={previewMode}
          />
        </div>
      ) : null}

      {tab === 'subscription' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A] font-display">
                  Current Commercial Plan
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Subscription tier and billing cadence
                </p>
              </div>
              <StatusIndicator status={hospital.subscriptionStatus} />
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Assigned plan</dt>
                <dd className="mt-1 font-semibold text-[#0F172A]">{plan?.name ?? '—'}</dd>
                <dd className="text-xs text-slate-500 font-mono">{plan?.code}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Contract value</dt>
                <dd className="mt-1 font-semibold font-mono tabular-nums text-[#0F172A]">
                  {formatCurrency(getContractedBillingAmount(hospital, plan), 'NGN')} /{' '}
                  {formatBillingCycleUnit(hospital.billingCycle)}
                </dd>
                <dd className="text-xs text-slate-500 mt-0.5">
                  {hasCustomBillingAmount(hospital) ? 'Custom negotiated rate' : 'Standard plan rate'} ·{' '}
                  {hospital.billingCycle === 'annual'
                    ? `${formatCurrency(getHospitalMonthlyEquivalent(hospital, plan), 'NGN')}/mo eq.`
                    : `${formatCurrency(getHospitalAnnualEquivalent(hospital, plan), 'NGN')}/yr eq.`}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">User limit</dt>
                <dd className="mt-1 font-mono tabular-nums text-[#0F172A]">
                  {plan?.maxUsers.toLocaleString()} seats
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Storage limit</dt>
                <dd className="mt-1 font-mono tabular-nums text-[#0F172A]">
                  {plan?.maxStorageGb.toLocaleString()} GB
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Next renewal date</dt>
                <dd className="mt-1 font-mono tabular-nums text-[#0F172A]">
                  {formatDate(hospital.renewalDate)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Support SLA</dt>
                <dd className="mt-1 text-[#0F172A]">{plan?.supportTier ?? '—'}</dd>
              </div>
            </dl>

            <div className="pt-4 border-t border-slate-200 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1" htmlFor="quick-plan-switch">
                    Change plan
                  </label>
                  <select
                    id="quick-plan-switch"
                    value={hospital.planId}
                    onChange={(e) => {
                      const newPlan = state.plans.find((p) => p.id === e.target.value);
                      updateHospital(
                        hospital.id,
                        { planId: e.target.value },
                        `Changed subscription plan to ${newPlan?.name ?? e.target.value}.`
                      );
                    }}
                    className={inputClassName}
                  >
                    {state.plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatCurrency(p.monthlyPrice, 'NGN')}/mo)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1" htmlFor="quick-cycle-switch">
                    Billing cycle
                  </label>
                  <select
                    id="quick-cycle-switch"
                    value={hospital.billingCycle}
                    onChange={(e) => {
                      const nextCycle = e.target.value as BillingCycle;
                      updateHospital(
                        hospital.id,
                        { billingCycle: nextCycle },
                        `Changed billing cycle to ${nextCycle}.`
                      );
                    }}
                    className={inputClassName}
                  >
                    <option value="annual">Annual Billing</option>
                    <option value="monthly">Monthly Billing</option>
                  </select>
                </div>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                  <div className="flex-1">
                    <label
                      htmlFor="detail-custom-price"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Contracted Subscription Price (₦ / {formatBillingCycleUnit(hospital.billingCycle)})
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500 pointer-events-none">
                        ₦
                      </span>
                      <input
                        id="detail-custom-price"
                        type="number"
                        min={0}
                        step={1000}
                        value={customPriceDraft}
                        onChange={(e) => setCustomPriceDraft(e.target.value)}
                        placeholder={String(
                          plan
                            ? hospital.billingCycle === 'annual'
                              ? plan.annualPrice
                              : plan.monthlyPrice
                            : 0
                        )}
                        className={`${inputClassName} pl-8 font-mono tabular-nums`}
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        const trimmed = customPriceDraft.trim();
                        if (!trimmed) {
                          updateHospital(
                            hospital.id,
                            { customBillingAmount: undefined },
                            'Cleared custom pricing; reverted to standard plan rate.'
                          );
                          return;
                        }
                        const parsed = Number(trimmed);
                        if (!Number.isFinite(parsed) || parsed <= 0) {
                          notify('warning', 'Invalid amount', 'Enter a positive NGN amount or clear the field to use the standard plan rate.');
                          return;
                        }
                        const rounded = Math.round(parsed);
                        updateHospital(
                          hospital.id,
                          { customBillingAmount: rounded },
                          `Set contracted subscription price to ${formatCurrency(rounded, 'NGN')} / ${formatBillingCycleUnit(hospital.billingCycle)}.`
                        );
                      }}
                    >
                      Save Price
                    </Button>
                    {hasCustomBillingAmount(hospital) ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setCustomPriceDraft('');
                          updateHospital(
                            hospital.id,
                            { customBillingAmount: undefined },
                            'Reset subscription price to standard plan rate.'
                          );
                        }}
                      >
                        Use Plan Rate
                      </Button>
                    ) : null}
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  Base plan rate:{' '}
                  <span className="font-mono text-slate-700">
                    {plan
                      ? `${formatCurrency(
                          hospital.billingCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice,
                          'NGN'
                        )} / ${formatBillingCycleUnit(hospital.billingCycle)}`
                      : '—'}
                  </span>
                  . Leaving this field blank automatically falls back to the base plan price.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#0F172A] font-display">
              Associated Licence Keys
            </h2>
            {hospitalLicenses.length === 0 ? (
              <p className="text-sm text-slate-500">No licence keys issued yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {hospitalLicenses.map((lic) => (
                  <div key={lic.id} className="py-3 first:pt-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium text-[#0F172A]">
                        {lic.licenseKey}
                      </span>
                      <StatusIndicator status={lic.status} compact />
                    </div>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {lic.usedSeats}/{lic.maxSeats} seats · Expires {formatDate(lic.expiryDate)}
                    </p>
                  </div>
                ))}
              </div>
            )}
            <Button variant="secondary" size="sm" onClick={() => navigate('licenses')}>
              Manage Licences
            </Button>
          </div>
        </div>
      ) : null}

      {tab === 'modules' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] font-display">
                Tenant Module Entitlements
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Toggle individual hospital modules for this tenant ({hospital.enabledModuleIds.length} enabled).
              </p>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {state.modules.map((mod) => {
              const enabled = hospital.enabledModuleIds.includes(mod.id);
              const includedInPlan = plan?.entitledModuleIds.includes(mod.id);
              return (
                <div
                  key={mod.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <p className="text-sm font-medium text-[#0F172A]">{mod.name}</p>
                      <span className="text-[11px] font-mono text-slate-400">{mod.code}</span>
                      <span className="text-xs text-slate-500">
                        · {includedInPlan ? 'Included in plan' : `Add-on (${formatCurrency(mod.monthlyAddonPrice)}/mo)`}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate max-w-2xl">
                      {mod.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={`Toggle ${mod.name}`}
                    onClick={() => toggleHospitalModule(hospital.id, mod.id)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      enabled ? 'bg-[#0B1628]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                        enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {tab === 'deployment' ? (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A] font-display">
                  Node Provisioning Kit &amp; Deployment Guide
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Deploy {hospital.name} instantly via cloud link or a pre-seeded offline-ready Windows Host PC installer.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={bundlingHospital}
                  icon={
                    bundlingHospital ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Package className="w-3.5 h-3.5" />
                    )
                  }
                  onClick={() => void handleDownloadFullBundle()}
                >
                  {bundlingHospital ? 'Bundling...' : 'Download Hospital (.zip)'}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Download className="w-3.5 h-3.5" />}
                  onClick={() => {
                    const filename = downloadHospitalNodeInstaller(hospital, {
                      existingOpsData: liveOpsData,
                    });
                    notify(
                      'success',
                      'Hospital Node Installer downloaded',
                      `Saved ${filename} with pre-seeded offline data for ${hospital.name}.`
                    );
                  }}
                >
                  Installer Only (.bat)
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="p-4 rounded-md border border-slate-200 bg-slate-50/70 space-y-1.5">
                <p className="text-xs font-semibold text-[#0F172A]">1. Cloud Access</p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Share the direct{' '}
                  <span className="font-mono font-medium text-[#0F172A]">
                    /hospital/{hospital.tenantCode}
                  </span>{' '}
                  URL for instant browser access from anywhere.
                </p>
              </div>
              <div className="p-4 rounded-md border border-slate-200 bg-slate-50/70 space-y-1.5">
                <p className="text-xs font-semibold text-[#0F172A]">2. On-Premise / Hybrid LAN Server</p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Download{' '}
                  <span className="font-mono font-medium text-[#0F172A] break-all">
                    {buildHospitalNodeInstallerFilename(hospital)}
                  </span>
                  , place it in the Master Software folder on the hospital&apos;s Host PC, and double-click to install.
                </p>
              </div>
              <div className="p-4 rounded-md border border-slate-200 bg-slate-50/70 space-y-1.5">
                <p className="text-xs font-semibold text-[#0F172A]">3. Initial Admin Login</p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Select the Primary Administrator from the dropdown and sign in with password{' '}
                  <span className="font-mono font-semibold text-[#0F172A]">admin</span>.
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A] font-display">
                  Deployment Environment
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Recorded topology and version metadata for this hospital environment.
                </p>
              </div>
              {deployment ? <StatusIndicator status={deployment.health} /> : null}
            </div>

          {deployment ? (
            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 pt-4 border-t border-slate-200 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Environment identifier</dt>
                <dd className="mt-1 font-mono text-[#0F172A]">{deployment.environmentName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Deployment model</dt>
                <dd className="mt-1 capitalize text-[#0F172A] font-medium">{deployment.type}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Region / Site</dt>
                <dd className="mt-1 text-[#0F172A]">{deployment.regionOrSite}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Application version</dt>
                <dd className="mt-1 font-mono text-[#0F172A]">{deployment.appVersion}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Connection status</dt>
                <dd className="mt-1">
                  <StatusIndicator status={deployment.connectionStatus} compact />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Last synchronization</dt>
                <dd className="mt-1 font-mono text-xs text-[#0F172A]">
                  {formatDate(deployment.lastSyncAt, true)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Schema version (Prisma target)</dt>
                <dd className="mt-1 font-mono text-xs text-[#0F172A]">
                  {deployment.databaseSchemaVersion}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Operations notes</dt>
                <dd className="mt-1 text-slate-700">{deployment.notes}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-slate-500">No deployment record linked.</p>
          )}
          </div>
        </div>
      ) : null}

      {tab === 'administrators' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] font-display">
                Hospital Administrators
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Authorized tenant-level administrators assigned to {hospital.name}.
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => setAdminModalOpen(true)}
            >
              Add Administrator
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                  <th className="py-2.5 px-6">Name</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4">Last login</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {hospital.administrators.map((adm) => (
                  <tr key={adm.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-6">
                      <p className="font-medium text-[#0F172A]">{adm.name}</p>
                      <p className="text-xs text-slate-500">{adm.email}</p>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">{adm.role}</td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {formatRelativeTime(adm.lastLogin)}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusIndicator status={adm.status} compact />
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          updateHospitalAdminStatus(
                            hospital.id,
                            adm.id,
                            adm.status === 'disabled' ? 'active' : 'disabled'
                          )
                        }
                        className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
                      >
                        {adm.status === 'disabled' ? 'Enable' : 'Disable'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === 'activity' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-[#0F172A] font-display">
              Tenant Activity History
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Administrative changes logged against this hospital account.
            </p>
          </div>
          {hospitalLogs.length === 0 ? (
            <p className="px-6 py-10 text-sm text-slate-500 text-center">
              No activity entries recorded for this hospital yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {hospitalLogs.map((log) => (
                <div key={log.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-[#0F172A]">{log.action}</p>
                    <p className="text-xs text-slate-600 mt-0.5">{log.details}</p>
                    <p className="text-xs text-slate-400 mt-1">
                      {log.actorName} · {log.actorRole}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-slate-500 whitespace-nowrap shrink-0">
                    {formatDate(log.timestamp, true)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Modals */}
      <HospitalFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editingHospital={hospital}
      />

      <ConfirmDialog
        open={statusConfirmOpen}
        onClose={() => setStatusConfirmOpen(false)}
        title={hospital.status === 'suspended' ? 'Reactivate hospital?' : 'Suspend hospital?'}
        description={
          hospital.status === 'suspended'
            ? `This will restore ${hospital.name} to active operational status.`
            : `This will mark ${hospital.name} as suspended and pause tenant access.`
        }
        confirmLabel={hospital.status === 'suspended' ? 'Reactivate' : 'Suspend Hospital'}
        destructive={hospital.status !== 'suspended'}
        onConfirm={() =>
          updateHospitalStatus(
            hospital.id,
            hospital.status === 'suspended' ? 'active' : 'suspended'
          )
        }
      />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Remove hospital record?"
        description={`This permanently removes ${hospital.name} and its linked deployment and licence entries.`}
        confirmLabel="Remove Record"
        destructive
        onConfirm={() => {
          deleteHospital(hospital.id);
          onBack();
        }}
      />

      <Modal
        open={adminModalOpen}
        onClose={() => setAdminModalOpen(false)}
        title="Add Hospital Administrator"
        description={`Assign an administrator account for ${hospital.name}.`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAdminModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleAddAdmin}>
              Add Administrator
            </Button>
          </>
        }
      >
        <form onSubmit={handleAddAdmin} className="space-y-4">
          {adminError ? (
            <p className="text-xs text-red-700" role="alert">
              {adminError}
            </p>
          ) : null}
          <FormField label="Full name" htmlFor="new-adm-name" required>
            <input
              id="new-adm-name"
              type="text"
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              placeholder="Dr. Marcus Bell"
              className={inputClassName}
            />
          </FormField>
          <FormField label="Email address" htmlFor="new-adm-email" required>
            <input
              id="new-adm-email"
              type="email"
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              placeholder="m.bell@hospital.example"
              className={inputClassName}
            />
          </FormField>
          <FormField label="Role" htmlFor="new-adm-role" required>
            <select
              id="new-adm-role"
              value={adminRole}
              onChange={(e) => setAdminRole(e.target.value as HospitalAdministrator['role'])}
              className={inputClassName}
            >
              <option value="Primary Administrator">Primary Administrator</option>
              <option value="IT Lead">IT Lead</option>
              <option value="Medical Director">Medical Director</option>
              <option value="Finance Controller">Finance Controller</option>
            </select>
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
