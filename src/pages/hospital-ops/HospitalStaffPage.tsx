import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Upload,
  UserCheck,
} from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { useEHMP } from '../../context/EHMPContext';
import { ROLE_LABELS } from '../../services/hospitalOpsStorage';
import { ROLE_PERMISSIONS } from '../../services/clinicalSafety';
import { downloadCsv, formatDate, formatDateTime, isValidEmail } from '../../services/formatters';
import { buildCleanHospitalPortalUrl, buildHospitalPortalUrl } from '../../services/portalLink';
import {
  HospitalAuditEntry,
  HospitalStaffMember,
  HospitalStaffRole,
  ShiftType,
  TenantOperationalData,
} from '../../types/hospitalOps';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { FormField, inputClassName } from '../../components/ui/FormField';
import { HospitalMark } from '../../components/ui/HospitalMark';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { Tabs } from '../../components/ui/Tabs';

const ALL_ROLES: HospitalStaffRole[] = [
  'hospital_admin',
  'doctor',
  'nurse',
  'pharmacist',
  'lab_scientist',
  'receptionist_cashier',
];

const SHIFTS: ShiftType[] = ['Morning', 'Afternoon', 'Night', 'On-Call'];

function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let result = '';
  for (let i = 0; i < 8; i += 1) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${result}!`;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below handles restricted iframe clipboard permissions
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function HospitalStaffPage() {
  const {
    activeHospital,
    activeData,
    activeRole,
    activeStaff,
    onboardStaff,
    updateStaffMember,
    resetStaffPassword,
    clockInStaffShift,
    clockOutStaffShift,
    restoreActiveTenantData,
  } = useHospitalOps();
  const { notify } = useEHMP();
  const perms = ROLE_PERMISSIONS[activeRole];
  const canSeeOnDutyBoard = activeRole === 'hospital_admin' || activeRole === 'doctor';

  const [tab, setTab] = useState<'roster' | 'shifts' | 'audit' | 'backup'>('roster');
  const [shiftChoice, setShiftChoice] = useState<ShiftType>(activeStaff?.assignedShift ?? activeStaff?.shift ?? 'Morning');
  const [pendingRestore, setPendingRestore] = useState<TenantOperationalData | null>(null);
  const [pendingFileName, setPendingFileName] = useState('');
  const backupFileRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (activeStaff) {
      setShiftChoice(activeStaff.assignedShift ?? activeStaff.shift ?? 'Morning');
    }
  }, [activeStaff?.id, activeStaff?.assignedShift, activeStaff?.shift]);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | HospitalStaffRole>('all');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditCategory, setAuditCategory] = useState<'all' | HospitalAuditEntry['category']>('all');
  const [auditSeverity, setAuditSeverity] = useState<'all' | HospitalAuditEntry['severity']>('all');

  // Onboarding modal state
  const [onboardOpen, setOnboardOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<HospitalStaffRole>('doctor');
  const [department, setDepartment] = useState('Internal Medicine');
  const [specialty, setSpecialty] = useState('');
  const [shift, setShift] = useState<ShiftType>('Morning');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [initialPassword, setInitialPassword] = useState(() => generateTempPassword());
  const [showInitialPassword, setShowInitialPassword] = useState(true);
  const [error, setError] = useState('');

  // Created credentials summary modal
  const [createdCredentials, setCreatedCredentials] = useState<{
    member: HospitalStaffMember;
    portalUrl: string;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  // Password reset modal state
  const [resetTarget, setResetTarget] = useState<HospitalStaffMember | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(true);
  const [resetError, setResetError] = useState('');

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return (activeData?.auditLogs ?? []).filter((log) => {
      if (auditCategory !== 'all' && log.category !== auditCategory) return false;
      if (auditSeverity !== 'all' && log.severity !== auditSeverity) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q) ||
        log.target.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q)
      );
    });
  }, [activeData, auditSearch, auditCategory, auditSeverity]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (activeData?.staff ?? []).filter((s) => {
      if (roleFilter !== 'all' && s.role !== roleFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q) ||
        s.employeeCode.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q)
      );
    });
  }, [activeData, search, roleFilter]);

  if (!activeData) return null;

  const onDutyStaff = activeData.staff.filter((s) => s.isOnDuty && s.status !== 'suspended');
  const shiftLogs = activeData.shiftLogs ?? [];
  const isSelfOnDuty = Boolean(activeStaff?.isOnDuty);

  const portalUrlForDisplay = activeHospital
    ? buildHospitalPortalUrl(activeHospital)
    : buildCleanHospitalPortalUrl(activeData.tenantCode);

  const openOnboardModal = () => {
    setError('');
    setRole('doctor');
    setInitialPassword(generateTempPassword());
    setShowInitialPassword(true);
    setOnboardOpen(true);
  };

  const handleRoleChange = (nextRole: HospitalStaffRole) => {
    setRole(nextRole);
    if (nextRole === 'hospital_admin') {
      setInitialPassword('admin');
    } else if (initialPassword === 'admin' || !initialPassword.trim()) {
      setInitialPassword(generateTempPassword());
    }
  };

  const handleExportAuditCsv = () => {
    downloadCsv(
      `${activeData.tenantCode}-audit-log-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Timestamp', 'Actor', 'Role', 'Category', 'Action', 'Target', 'Details', 'Severity'],
      filteredAudit.map((log) => [
        log.timestamp,
        log.actorName,
        ROLE_LABELS[log.actorRole],
        log.category,
        log.action,
        log.target,
        log.details,
        log.severity,
      ])
    );
  };

  const handleExportHospitalBackup = () => {
    try {
      const payload = {
        format: 'ehmp-hospital-backup-v1',
        exportedAt: new Date().toISOString(),
        tenantCode: activeData.tenantCode,
        data: activeData,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${activeData.tenantCode.toLowerCase()}-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      notify('success', 'Hospital backup exported', `Saved JSON snapshot for ${activeData.tenantCode}.`);
    } catch {
      notify('error', 'Export failed', 'Unable to export hospital backup JSON.');
    }
  };

  const handleRestoreFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const candidate: TenantOperationalData =
          parsed && parsed.format === 'ehmp-hospital-backup-v1' && parsed.data
            ? parsed.data
            : parsed;
        if (!candidate || !Array.isArray(candidate.patients) || !Array.isArray(candidate.staff) || !Array.isArray(candidate.invoices)) {
          notify('error', 'Invalid hospital backup', 'Selected JSON does not match the EHMP hospital data schema.');
          return;
        }
        setPendingFileName(file.name);
        setPendingRestore(candidate);
      } catch {
        notify('error', 'Unreadable JSON file', 'Please select a valid hospital JSON backup.');
      }
    };
    reader.readAsText(file);
  };

  const handleOnboard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !isValidEmail(email) || !department.trim()) {
      setError('Full name, valid work email, and department are required.');
      return;
    }
    const cleanedPassword = initialPassword.trim();
    if (cleanedPassword.length < 4) {
      setError('Initial password must be at least 4 characters long.');
      return;
    }
    setError('');
    const created = onboardStaff({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim() || '+234 800 000 0000',
      role,
      department: department.trim(),
      specialty: specialty.trim() || undefined,
      shift,
      licenseNumber: licenseNumber.trim() || undefined,
      password: cleanedPassword,
    });
    setName('');
    setEmail('');
    setPhone('');
    setSpecialty('');
    setLicenseNumber('');
    setOnboardOpen(false);
    if (created) {
      setCopiedCreds(false);
      setCreatedCredentials({ member: created, portalUrl: portalUrlForDisplay });
    }
  };

  const handleCopyCredentials = async () => {
    if (!createdCredentials) return;
    const { member, portalUrl } = createdCredentials;
    const summary = [
      `${activeHospital?.branding.displayName || activeHospital?.name || activeData.tenantCode} — Staff Portal Credentials`,
      `Name: ${member.name} (${ROLE_LABELS[member.role]})`,
      `Staff ID: ${member.employeeCode}`,
      `Temporary Password: ${member.password}`,
      `Portal URL: ${portalUrl}`,
    ].join('\n');
    const ok = await copyText(summary);
    if (ok) {
      setCopiedCreds(true);
      notify('success', 'Credentials copied', `Copied login details for ${member.employeeCode}.`);
      window.setTimeout(() => setCopiedCreds(false), 2500);
    } else {
      notify('info', 'Copy manually', `Staff ID: ${member.employeeCode} · Password: ${member.password}`);
    }
  };

  const openResetModal = (member: HospitalStaffMember) => {
    setResetTarget(member);
    setNewPassword(member.role === 'hospital_admin' ? 'admin' : generateTempPassword());
    setShowResetPassword(true);
    setResetError('');
  };

  const handleResetPasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    const res = resetStaffPassword(resetTarget.id, newPassword);
    if (!res.ok) {
      setResetError(res.error ?? 'Unable to reset password.');
      return;
    }
    setResetTarget(null);
    setNewPassword('');
    setResetError('');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`Workforce & Shifts · ${onDutyStaff.length} on duty now · ${activeData.staff.length} total staff`}
        title="My Shift & Staff Directory"
        description="Sign in and out of your active shift, view who is currently on duty, and manage hospital staff accounts and compliance logs."
        actions={
          perms.canManageStaff ? (
            <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openOnboardModal}>
              Onboard Hospital Staff
            </Button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 border border-slate-200 bg-slate-50 rounded-md px-3 py-1.5">
              <Clock className="w-3.5 h-3.5" />
              {isSelfOnDuty ? `On Duty (${activeStaff?.assignedShift ?? activeStaff?.shift})` : 'Off Duty'}
            </span>
          )
        }
      />

      {/* My Shift Attendance Card (Available to ALL logged-in staff) */}
      {activeStaff ? (
        <section
          aria-label="My Shift Attendance"
          className={`rounded-lg border p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 ${
            isSelfOnDuty
              ? 'bg-emerald-50/60 border-emerald-200'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-start gap-4 min-w-0">
            <div
              className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${
                isSelfOnDuty
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#14171D] text-white'
              }`}
            >
              {isSelfOnDuty ? <UserCheck className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold font-display text-[#0F172A]">
                  My Shift Attendance
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-semibold border ${
                    isSelfOnDuty
                      ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                      : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isSelfOnDuty ? 'bg-emerald-600' : 'bg-slate-400'
                    }`}
                  />
                  {isSelfOnDuty ? 'Currently On Duty' : 'Off Duty'}
                </span>
              </div>
              <p className="text-sm text-slate-700">
                <span className="font-medium text-[#0F172A]">{activeStaff.name}</span> · {ROLE_LABELS[activeStaff.role]} · {activeStaff.department}
              </p>
              <p className="text-xs text-slate-600 font-mono">
                {isSelfOnDuty && activeStaff.clockedInAt
                  ? `Clocked in: ${formatDateTime(activeStaff.clockedInAt)} (${activeStaff.assignedShift ?? activeStaff.shift} Shift)`
                  : activeStaff.lastClockOutAt
                  ? `Last clocked out: ${formatDateTime(activeStaff.lastClockOutAt)}`
                  : 'Not clocked in yet for this shift.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <select
              aria-label="Select shift"
              value={shiftChoice}
              onChange={(e) => setShiftChoice(e.target.value as ShiftType)}
              disabled={isSelfOnDuty}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md font-medium text-[#0F172A] disabled:bg-slate-100 disabled:text-slate-500"
            >
              {SHIFTS.map((sh) => (
                <option key={sh} value={sh}>
                  {sh} Shift
                </option>
              ))}
            </select>

            {isSelfOnDuty ? (
              <Button
                variant="danger"
                icon={<LogOut className="w-4 h-4" />}
                onClick={() => clockOutStaffShift(activeStaff.id)}
              >
                Sign Out of Shift (Clock Out)
              </Button>
            ) : (
              <Button
                variant="primary"
                icon={<LogIn className="w-4 h-4" />}
                onClick={() => clockInStaffShift(activeStaff.id, shiftChoice)}
              >
                Sign In to Shift (Clock In)
              </Button>
            )}
          </div>
        </section>
      ) : null}

      {/* Live On-Duty / Active Staff Board (Visible to Doctors & Hospital Admins) */}
      {canSeeOnDutyBoard ? (
        <section
          aria-label="Currently On-Duty Active Staff"
          className="bg-white border border-slate-200 rounded-lg overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/50">
            <div>
              <h2 className="text-sm font-semibold font-display text-[#0F172A] flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-emerald-700" />
                Currently On-Duty / Active Staff
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live roster of staff signed in for duty across this hospital (synced across LAN workstations)
              </p>
            </div>
            <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded border border-emerald-200 bg-emerald-50 text-emerald-900">
              {onDutyStaff.length} On Duty
            </span>
          </div>

          {onDutyStaff.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No staff members have clocked in yet. Use the &ldquo;My Shift Attendance&rdquo; panel above to sign in for your shift.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-4">
              {onDutyStaff.map((member) => (
                <div
                  key={member.id}
                  className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50/40 flex items-start gap-3"
                >
                  <HospitalMark name={member.name} primaryColor="#14171D" size="sm" />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-sm font-semibold text-[#0F172A] truncate">
                      {member.name}
                    </p>
                    <p className="text-xs text-slate-600 truncate">
                      {ROLE_LABELS[member.role]} · {member.department}
                    </p>
                    <div className="pt-1 flex items-center justify-between gap-2 text-[11px] font-mono text-emerald-900">
                      <span>{member.assignedShift ?? member.shift}</span>
                      <span>
                        {member.clockedInAt ? formatDateTime(member.clockedInAt) : 'Active'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 pt-2">
          <Tabs
            activeId={tab}
            onChange={(next) => setTab(next)}
            items={[
              { id: 'roster', label: 'Staff Roster', count: activeData.staff.length },
              { id: 'shifts', label: 'Shift Attendance Log', count: shiftLogs.length },
              ...(perms.canViewAuditLogs
                ? [{ id: 'audit' as const, label: 'Hospital Audit Log', count: (activeData.auditLogs ?? []).length }]
                : []),
              ...(perms.canManageStaff
                ? [{ id: 'backup' as const, label: 'Backup & Data' }]
                : []),
            ]}
          />
        </div>

        {tab === 'roster' ? (
          <>
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, Staff ID, email, or department..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <select
                aria-label="Filter staff role"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'all' | HospitalStaffRole)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="all">All roles</option>
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                ))}
              </select>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                icon={<ShieldCheck className="w-5 h-5" />}
                title={activeData.staff.length === 0 ? 'No staff members onboarded yet' : 'No matching staff members'}
                description={
                  activeData.staff.length === 0
                    ? 'Onboard clinicians, nurses, pharmacists, lab scientists, and front-desk staff to begin operations.'
                    : 'Adjust your search query or role filter.'
                }
                action={
                  perms.canManageStaff ? (
                    <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openOnboardModal}>
                      Onboard Hospital Staff
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                      <th className="py-3 px-5">Staff Member</th>
                      <th className="py-3 px-3">Role &amp; Dept</th>
                      <th className="py-3 px-3 hidden md:table-cell">License</th>
                      <th className="py-3 px-3">Shift</th>
                      <th className="py-3 px-3">Joined</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[13.5px]">
                    {filtered.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            <HospitalMark name={s.name} primaryColor="#1C3152" size="sm" />
                            <div>
                              <p className="font-medium text-[#0F172A]">{s.name}</p>
                              <p className="text-xs text-slate-500">
                                {s.email} · <span className="font-mono text-slate-700">{s.employeeCode}</span>
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <p className="text-slate-800 font-medium">{ROLE_LABELS[s.role]}</p>
                          <p className="text-xs text-slate-500">{s.department}</p>
                        </td>
                        <td className="py-3.5 px-3 font-mono text-xs text-slate-600 hidden md:table-cell">
                          {s.licenseNumber ?? '—'}
                        </td>
                        <td className="py-3.5 px-3">
                          <select
                            aria-label={`Shift for ${s.name}`}
                            disabled={!perms.canManageStaff}
                            value={s.shift}
                            onChange={(e) => updateStaffMember(s.id, { shift: e.target.value as ShiftType })}
                            className="text-xs bg-white border border-slate-200 rounded px-2 py-1 text-slate-700 disabled:bg-slate-50 disabled:text-slate-400"
                          >
                            {SHIFTS.map((sh) => (
                              <option key={sh} value={sh}>{sh}</option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3.5 px-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                          {formatDate(s.joinedDate)}
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="flex flex-col gap-1">
                            <StatusIndicator
                              status={
                                s.status === 'active'
                                  ? 'active'
                                  : s.status === 'suspended'
                                  ? 'suspended'
                                  : 'pending'
                              }
                              customLabel={
                                s.status === 'active'
                                  ? 'Active'
                                  : s.status === 'suspended'
                                  ? 'Suspended'
                                  : 'On Leave'
                              }
                              compact
                            />
                            {s.isOnDuty && s.status !== 'suspended' ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                                On Duty ({s.assignedShift ?? s.shift})
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          {perms.canManageStaff ? (
                            <div className="inline-flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => openResetModal(s)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-[#0F172A] hover:underline"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                Reset Password
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateStaffMember(s.id, {
                                    status: s.status === 'active' ? 'suspended' : 'active',
                                  })
                                }
                                className={`text-xs font-medium hover:underline ${
                                  s.status === 'active' ? 'text-red-700' : 'text-[#1D4ED8]'
                                }`}
                              >
                                {s.status === 'active' ? 'Suspend' : 'Reactivate'}
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : tab === 'shifts' ? (
          shiftLogs.length === 0 ? (
            <EmptyState
              icon={<Clock className="w-5 h-5" />}
              title="No shift clock-ins recorded yet"
              description="When staff members sign in and out of their shifts, timestamps appear here automatically."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                    <th className="py-3 px-5">Staff Member</th>
                    <th className="py-3 px-3">Role &amp; Dept</th>
                    <th className="py-3 px-3">Shift</th>
                    <th className="py-3 px-3">Clock In</th>
                    <th className="py-3 px-3">Clock Out</th>
                    <th className="py-3 px-5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13.5px]">
                  {shiftLogs.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5 font-medium text-[#0F172A]">{entry.staffName}</td>
                      <td className="py-3 px-3 text-xs text-slate-600">
                        <p className="font-medium text-slate-800">{ROLE_LABELS[entry.role]}</p>
                        <p>{entry.department}</p>
                      </td>
                      <td className="py-3 px-3 text-xs font-medium text-slate-700">{entry.shift}</td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {formatDateTime(entry.clockInAt)}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                        {entry.clockOutAt ? formatDateTime(entry.clockOutAt) : '—'}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        {entry.status === 'on_duty' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                            On Duty
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-xs font-medium text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                            Completed
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === 'backup' ? (
          <div className="p-6 space-y-6">
            <div className="max-w-2xl space-y-2">
              <h3 className="text-base font-semibold font-display text-[#0F172A]">
                Hospital Operational Backup &amp; Restore
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Download a complete JSON snapshot of this hospital&apos;s patients, consultations, lab &amp; radiology orders, pharmacy stock, maternity records, surgeries, invoices, staff roster, and audit logs. Restoring replaces this hospital&apos;s active local records and queues cloud sync if connected.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Patients', value: activeData.patients.length },
                { label: 'Consultations', value: activeData.consultations.length },
                { label: 'Invoices', value: activeData.invoices.length },
                { label: 'Staff members', value: activeData.staff.length },
              ].map((stat) => (
                <div key={stat.label} className="p-4 rounded-md bg-slate-50 border border-slate-200">
                  <p className="text-xs text-slate-500">{stat.label}</p>
                  <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#0F172A]">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
            <input
              ref={backupFileRef}
              type="file"
              accept="application/json,.json"
              onChange={handleRestoreFileChange}
              className="hidden"
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" icon={<Download className="w-4 h-4" />} onClick={handleExportHospitalBackup}>
                Download Hospital Backup (JSON)
              </Button>
              <Button variant="secondary" icon={<Upload className="w-4 h-4" />} onClick={() => backupFileRef.current?.click()}>
                Restore From JSON
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Search action, actor, target, or details..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <select
                aria-label="Filter audit category"
                value={auditCategory}
                onChange={(e) => setAuditCategory(e.target.value as typeof auditCategory)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="all">All categories</option>
                <option value="patient">Patient</option>
                <option value="clinical">Clinical</option>
                <option value="lab">Laboratory</option>
                <option value="radiology">Radiology</option>
                <option value="blood_bank">Blood Bank</option>
                <option value="pharmacy">Pharmacy</option>
                <option value="antenatal">Antenatal / ANC</option>
                <option value="theater">Surgical Theater</option>
                <option value="billing">Billing</option>
                <option value="ward">Wards</option>
                <option value="staff">Staff</option>
                <option value="security">Security</option>
              </select>
              <select
                aria-label="Filter audit severity"
                value={auditSeverity}
                onChange={(e) => setAuditSeverity(e.target.value as typeof auditSeverity)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="all">All severities</option>
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="critical">Critical</option>
              </select>
              <Button variant="secondary" icon={<Download className="w-4 h-4" />} onClick={handleExportAuditCsv}>
                Export CSV
              </Button>
            </div>

            {filteredAudit.length === 0 ? (
              <EmptyState
                icon={<ShieldCheck className="w-5 h-5" />}
                title="No matching audit events"
                description="Operational actions across clinical, pharmacy, lab, billing, and ward modules are logged automatically."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                      <th className="py-3 px-5">Timestamp</th>
                      <th className="py-3 px-3">Actor &amp; Role</th>
                      <th className="py-3 px-3">Category</th>
                      <th className="py-3 px-3">Action &amp; Details</th>
                      <th className="py-3 px-5 text-right">Severity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[13px]">
                    {filteredAudit.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5 font-mono text-xs text-slate-500 whitespace-nowrap">
                          {formatDateTime(log.timestamp)}
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-medium text-[#0F172A]">{log.actorName}</p>
                          <p className="text-xs text-slate-500">{ROLE_LABELS[log.actorRole]}</p>
                        </td>
                        <td className="py-3 px-3 capitalize text-xs text-slate-600">{log.category}</td>
                        <td className="py-3 px-3">
                          <p className="font-medium text-[#0F172A]">
                            {log.action}{' '}
                            <span className="font-mono text-xs text-slate-500">({log.target})</span>
                          </p>
                          <p className="text-xs text-slate-600">{log.details}</p>
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          <span
                            className={`text-xs font-semibold uppercase ${
                              log.severity === 'critical'
                                ? 'text-red-700'
                                : log.severity === 'warning'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {log.severity}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>

      {/* Onboard Hospital Staff Modal */}
      <Modal
        open={onboardOpen}
        onClose={() => setOnboardOpen(false)}
        size="md"
        title="Onboard Hospital Staff"
        description="Creates an active employee profile and issues their Staff ID and initial portal password."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOnboardOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleOnboard}>Create Staff Account</Button>
          </>
        }
      >
        <form onSubmit={handleOnboard} className="space-y-4">
          {error ? (
            <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
              {error}
            </p>
          ) : null}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Full name" htmlFor="st-name" required>
              <input id="st-name" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Dr. Helen Carter" className={inputClassName} />
            </FormField>
            <FormField label="Work email" htmlFor="st-email" required>
              <input id="st-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClassName} />
            </FormField>
            <FormField label="Role" htmlFor="st-role">
              <select
                id="st-role"
                value={role}
                onChange={(e) => handleRoleChange(e.target.value as HospitalStaffRole)}
                className={inputClassName}
              >
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Shift" htmlFor="st-shift">
              <select id="st-shift" value={shift} onChange={(e) => setShift(e.target.value as ShiftType)} className={inputClassName}>
                {SHIFTS.map((sh) => (
                  <option key={sh} value={sh}>{sh}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Department" htmlFor="st-dept" required>
              <input id="st-dept" type="text" value={department} onChange={(e) => setDepartment(e.target.value)} className={inputClassName} />
            </FormField>
            <FormField label="Phone" htmlFor="st-phone">
              <input id="st-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={`${inputClassName} font-mono`} />
            </FormField>
            <FormField label="Specialty (optional)" htmlFor="st-spec">
              <input id="st-spec" type="text" value={specialty} onChange={(e) => setSpecialty(e.target.value)} placeholder="Cardiology, Paediatrics" className={inputClassName} />
            </FormField>
            <FormField label="Professional licence #" htmlFor="st-lic">
              <input id="st-lic" type="text" value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} className={`${inputClassName} font-mono`} />
            </FormField>
          </div>

          <div className="pt-3 border-t border-slate-200">
            <FormField
              label="Initial portal password"
              htmlFor="st-password"
              required
              hint={
                role === 'hospital_admin'
                  ? 'Hospital Administrators default to "admin" unless customized.'
                  : 'Share this temporary password securely with the staff member.'
              }
            >
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    id="st-password"
                    type={showInitialPassword ? 'text' : 'password'}
                    value={initialPassword}
                    onChange={(e) => setInitialPassword(e.target.value)}
                    placeholder="Minimum 4 characters"
                    className={`${inputClassName} pr-10 font-mono`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowInitialPassword((prev) => !prev)}
                    aria-label={showInitialPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showInitialPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  icon={<RefreshCw className="w-3.5 h-3.5" />}
                  onClick={() => setInitialPassword(generateTempPassword())}
                >
                  Generate
                </Button>
              </div>
            </FormField>
          </div>
        </form>
      </Modal>

      {/* Created Staff Login Credentials Summary Modal */}
      <Modal
        open={Boolean(createdCredentials)}
        onClose={() => setCreatedCredentials(null)}
        size="md"
        title="Staff Login Credentials Created"
        description="Copy and share these credentials securely so the staff member can sign in to the hospital portal."
        footer={
          <>
            <Button
              variant="secondary"
              icon={copiedCreds ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              onClick={() => void handleCopyCredentials()}
            >
              {copiedCreds ? 'Copied' : 'Copy Credentials'}
            </Button>
            <Button variant="primary" onClick={() => setCreatedCredentials(null)}>
              Done
            </Button>
          </>
        }
      >
        {createdCredentials ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 divide-y divide-slate-200 text-sm">
              <div className="px-4 py-3 flex items-center justify-between gap-4">
                <span className="text-slate-500">Staff Member</span>
                <span className="font-medium text-[#0F172A] text-right">
                  {createdCredentials.member.name} · {ROLE_LABELS[createdCredentials.member.role]}
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-4">
                <span className="text-slate-500">Staff ID</span>
                <span className="font-mono font-semibold text-[#0F172A] select-all">
                  {createdCredentials.member.employeeCode}
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-4">
                <span className="text-slate-500">Temporary Password</span>
                <span className="font-mono font-semibold text-[#0F172A] select-all">
                  {createdCredentials.member.password}
                </span>
              </div>
              <div className="px-4 py-3 space-y-1">
                <span className="block text-slate-500">Portal URL</span>
                <p className="font-mono text-xs text-[#1D4ED8] break-all select-all">
                  {createdCredentials.portalUrl}
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              The staff member must enter this exact Staff ID and temporary password on the portal sign-in page.
            </p>
          </div>
        ) : null}
      </Modal>

      {/* Admin Reset Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        size="sm"
        title="Reset Staff Password"
        description={
          resetTarget
            ? `Set a new portal password for ${resetTarget.name} (${resetTarget.employeeCode}).`
            : ''
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetTarget(null)}>Cancel</Button>
            <Button variant="primary" onClick={handleResetPasswordSubmit}>Save New Password</Button>
          </>
        }
      >
        <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
          {resetError ? (
            <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
              {resetError}
            </p>
          ) : null}
          <FormField label="New password" htmlFor="reset-staff-password" required>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  id="reset-staff-password"
                  type={showResetPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (resetError) setResetError('');
                  }}
                  placeholder="Minimum 4 characters"
                  className={`${inputClassName} pr-10 font-mono`}
                />
                <button
                  type="button"
                  onClick={() => setShowResetPassword((prev) => !prev)}
                  aria-label={showResetPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                >
                  {showResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <Button
                type="button"
                variant="secondary"
                icon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={() => setNewPassword(generateTempPassword())}
              >
                Generate
              </Button>
            </div>
          </FormField>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingRestore)}
        onClose={() => {
          setPendingRestore(null);
          setPendingFileName('');
        }}
        title="Restore hospital backup?"
        description={
          pendingRestore
            ? `Replace current records for ${activeData.tenantCode} with "${pendingFileName}" (${pendingRestore.patients.length} patients, ${pendingRestore.invoices.length} invoices, ${pendingRestore.staff.length} staff).`
            : ''
        }
        confirmLabel="Restore Hospital Data"
        onConfirm={() => {
          if (pendingRestore) {
            restoreActiveTenantData(pendingRestore);
          }
          setPendingRestore(null);
          setPendingFileName('');
        }}
      />
    </div>
  );
}
