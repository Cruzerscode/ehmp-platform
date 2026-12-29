import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Baby,
  BedDouble,
  CalendarClock,
  FileBarChart2,
  FlaskConical,
  Pill,
  Plus,
  Receipt,
  ScanLine,
  Scissors,
  Send,
  Siren,
  Stethoscope,
  UserCheck,
  UserCog,
  Users,
} from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { evaluateVitalsAlerts, ROLE_PERMISSIONS } from '../../services/clinicalSafety';
import { ROLE_LABELS } from '../../services/hospitalOpsStorage';
import { formatCurrency, formatDateTime } from '../../services/formatters';
import { HospitalNavPage } from '../../types/hospitalOps';
import { Button } from '../../components/ui/Button';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { EmergencyFastTrackModal } from '../../components/hospital-ops/EmergencyFastTrackModal';
import { ShiftHandoverPrintModal } from '../../components/hospital-ops/ShiftHandoverPrintModal';

export function HospitalDashboardPage() {
  const {
    activeHospital,
    activeData,
    activeRole,
    activeStaff,
    setActivePage,
    openClinicalForPatient,
    openPatientProfile,
    sendPatientToNurse,
    isPageModuleEnabled,
  } = useHospitalOps();

  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [handoverOpen, setHandoverOpen] = useState(false);

  const stats = useMemo(() => {
    if (!activeData) {
      return {
        totalPatients: 0,
        admittedCount: 0,
        activeQueue: [],
        waitingCount: 0,
        inConsultCount: 0,
        occupiedBeds: 0,
        availableBeds: 0,
        cleaningBeds: 0,
        totalBeds: 0,
        occupancyRate: 0,
        pendingLabs: 0,
        processingLabs: 0,
        criticalLabs: [],
        abnormalVitalsPatients: [],
        allergyFlaggedInQueue: 0,
        pendingRx: 0,
        lowStockMeds: [],
        revenueCollected: 0,
        hmoPending: 0,
      };
    }

    const activeQueue = activeData.appointments.filter((a) => a.status !== 'completed');
    const waitingCount = activeQueue.filter((a) => a.status !== 'in_consultation').length;
    const inConsultCount = activeQueue.filter((a) => a.status === 'in_consultation').length;

    const occupiedBeds = activeData.beds.filter((b) => b.status === 'occupied').length;
    const availableBeds = activeData.beds.filter((b) => b.status === 'available').length;
    const cleaningBeds = activeData.beds.filter((b) => b.status === 'cleaning').length;
    const totalBeds = activeData.beds.length;
    const occupancyRate = totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0;

    const pendingLabs = activeData.labOrders.filter((l) => l.status !== 'completed').length;
    const processingLabs = activeData.labOrders.filter((l) => l.status === 'processing').length;
    const criticalLabs = activeData.labOrders.filter((l) => l.flag === 'critical');

    const abnormalVitalsPatients = activeData.patients.filter(
      (p) => evaluateVitalsAlerts(p.vitalsHistory[0]).length > 0
    );
    const allergyFlaggedInQueue = activeQueue.filter((apt) => {
      const pt = activeData.patients.find((p) => p.id === apt.patientId);
      return Boolean(pt && pt.allergies.length > 0);
    }).length;

    const pendingRx = activeData.prescriptions.filter((p) => p.status === 'pending').length;
    const lowStockMeds = activeData.medications.filter((m) => m.stockQuantity <= m.reorderLevel);

    const revenueCollected = activeData.invoices.reduce((sum, i) => sum + i.totalPaid, 0);
    const hmoPending = activeData.invoices
      .filter((i) => i.status !== 'paid')
      .reduce((sum, i) => sum + i.hmoPortion, 0);

    return {
      totalPatients: activeData.patients.length,
      admittedCount: activeData.patients.filter((p) => p.admissionStatus === 'admitted').length,
      activeQueue,
      waitingCount,
      inConsultCount,
      occupiedBeds,
      availableBeds,
      cleaningBeds,
      totalBeds,
      occupancyRate,
      pendingLabs,
      processingLabs,
      criticalLabs,
      abnormalVitalsPatients,
      allergyFlaggedInQueue,
      pendingRx,
      lowStockMeds,
      revenueCollected,
      hmoPending,
    };
  }, [activeData]);

  if (!activeHospital || !activeData) return null;

  const currency = activeData.currency;
  const perms = ROLE_PERMISSIONS[activeRole];
  const displayName = activeHospital.branding.displayName || activeHospital.name;
  const formattedDate = new Intl.DateTimeFormat('en-NG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const allModuleShortcuts: Array<{
    page: HospitalNavPage;
    title: string;
    description: string;
    Icon: React.ComponentType<{ className?: string }>;
    allowed: boolean;
  }> = [
    {
      page: 'patients',
      title: 'Patients & EHR',
      description: 'Search charts, register patients, and record vitals.',
      Icon: Users,
      allowed:
        perms.canRegisterPatients ||
        perms.canViewClinicalNotes ||
        activeRole === 'pharmacist' ||
        activeRole === 'lab_scientist',
    },
    {
      page: 'appointments',
      title: 'Queue & Bookings',
      description: 'Manage outpatient check-in and triage flow.',
      Icon: CalendarClock,
      allowed: perms.canManageAppointments,
    },
    {
      page: 'emergency',
      title: 'Emergency Cases',
      description: 'Log Red/Yellow cases and emergency consumables.',
      Icon: Siren,
      allowed: ['hospital_admin', 'doctor', 'nurse', 'receptionist_cashier'].includes(activeRole),
    },
    {
      page: 'clinical',
      title: 'Clinical EMR',
      description: 'Document SOAP notes, orders, and prescriptions.',
      Icon: Stethoscope,
      allowed: perms.canWriteClinical,
    },
    {
      page: 'lab',
      title: 'Laboratory',
      description: 'Process diagnostic specimens and verify results.',
      Icon: FlaskConical,
      allowed: perms.canVerifyLabs || perms.canViewClinicalNotes,
    },
    {
      page: 'radiology',
      title: 'Radiology',
      description: 'Review imaging studies and diagnostic reports.',
      Icon: ScanLine,
      allowed: ['hospital_admin', 'doctor', 'nurse', 'lab_scientist'].includes(activeRole),
    },
    {
      page: 'pharmacy',
      title: 'Pharmacy',
      description: 'Dispense prescriptions and manage drug stock.',
      Icon: Pill,
      allowed: perms.canManagePharmacy || activeRole === 'doctor',
    },
    {
      page: 'antenatal',
      title: 'Antenatal / ANC',
      description: 'Track prenatal visits, risks, and deliveries.',
      Icon: Baby,
      allowed: ['hospital_admin', 'doctor', 'nurse'].includes(activeRole),
    },
    {
      page: 'theater',
      title: 'Surgical Theater',
      description: 'Coordinate operating lists and checklists.',
      Icon: Scissors,
      allowed: ['hospital_admin', 'doctor', 'nurse'].includes(activeRole),
    },
    {
      page: 'wards',
      title: 'Wards & Beds',
      description: 'Oversee admissions, transfers, and discharges.',
      Icon: BedDouble,
      allowed: perms.canManageWards,
    },
    {
      page: 'billing',
      title: 'Billing & HMO',
      description: 'Collect payments and reconcile HMO claims.',
      Icon: Receipt,
      allowed: perms.canManageBilling || activeRole === 'doctor',
    },
    {
      page: 'staff',
      title: 'My Shift & Staff',
      description: 'Clock in/out of shift, view active staff, and manage access.',
      Icon: UserCog,
      allowed: true,
    },
  ];
  const moduleShortcuts = allModuleShortcuts.filter(
    (item) => item.allowed && isPageModuleEnabled(item.page)
  );

  const showEmergencyAction =
    activeRole === 'hospital_admin' ||
    activeRole === 'doctor' ||
    activeRole === 'nurse' ||
    activeRole === 'receptionist_cashier';
  const showOnDutyWidget = activeRole === 'hospital_admin' || activeRole === 'doctor';
  const onDutyStaff = activeData.staff.filter((s) => s.isOnDuty && s.status !== 'suspended');

  const hasAlerts =
    stats.criticalLabs.length > 0 ||
    (perms.canViewClinicalNotes && stats.abnormalVitalsPatients.length > 0) ||
    (perms.canViewClinicalNotes && stats.allergyFlaggedInQueue > 0);

  return (
    <div className="space-y-8">
      {/* Section 1: Clean Command Header */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-slate-200/80">
        <div className="space-y-1.5 min-w-0">
          <p className="text-xs font-medium text-slate-500">
            {formattedDate}
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            <span>{activeStaff?.shift ?? 'Morning'} Shift</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            <span className="font-mono text-slate-600">{activeHospital.tenantCode}</span>
          </p>
          <h1 className="font-display text-2xl sm:text-[28px] font-semibold tracking-tight text-[#0F172A] leading-tight">
            {displayName}
          </h1>
          <p className="text-sm text-slate-600">
            Welcome back, <span className="font-medium text-[#0F172A]">{activeStaff?.name ?? 'Team'}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {activeRole === 'hospital_admin' ? (
            <Button
              variant="secondary"
              icon={<FileBarChart2 className="w-4 h-4" />}
              onClick={() => setHandoverOpen(true)}
            >
              Shift Report
            </Button>
          ) : null}
          {showEmergencyAction ? (
            <Button
              variant="danger"
              icon={<Siren className="w-4 h-4" />}
              onClick={() => setEmergencyOpen(true)}
            >
              Emergency Fast-Track
            </Button>
          ) : null}
          {perms.canRegisterPatients && isPageModuleEnabled('patients') ? (
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => setActivePage('patients')}
            >
              Register Patient
            </Button>
          ) : null}
        </div>
      </header>

      {/* Section 2: Core Operational Metrics (4-Column Grid, gap-6) */}
      <section aria-label="Core operational metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <p className="text-xs font-medium text-slate-500">Registered Patients</p>
          <p className="mt-3 text-3xl font-semibold font-display text-[#0F172A] tabular-nums tracking-tight">
            {stats.totalPatients}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {stats.admittedCount} currently inpatient
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <p className="text-xs font-medium text-slate-500">Active OPD Queue</p>
          <p className="mt-3 text-3xl font-semibold font-display text-[#0F172A] tabular-nums tracking-tight">
            {stats.activeQueue.length}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {stats.waitingCount} waiting · {stats.inConsultCount} in consultation
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <p className="text-xs font-medium text-slate-500">Ward &amp; Bed Occupancy</p>
          <p className="mt-3 text-3xl font-semibold font-display text-[#0F172A] tabular-nums tracking-tight">
            {stats.occupancyRate}%
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {stats.occupiedBeds} occupied of {stats.totalBeds} total beds
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <p className="text-xs font-medium text-slate-500">Today&apos;s Revenue ({currency})</p>
          <p className="mt-3 text-3xl font-semibold font-display text-[#0F172A] tabular-nums tracking-tight">
            {formatCurrency(stats.revenueCollected, currency)}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {formatCurrency(stats.hmoPending, currency)} HMO pending
          </p>
        </div>
      </section>

      {/* Section 3: Primary Operational Workspace (Asymmetric Split) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Partition: Critical Alerts + Live Patient Queue */}
        <div className="lg:col-span-8">
          {hasAlerts ? (
            <div className="space-y-3 mb-6">
              {stats.criticalLabs.length > 0 ? (
                <div
                  role="alert"
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-lg bg-red-50 border border-red-200 text-red-950"
                >
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-red-900">
                        Critical Lab Alert · {stats.criticalLabs.length}{' '}
                        {stats.criticalLabs.length === 1 ? 'result' : 'results'} requiring review
                      </p>
                      <p className="text-xs text-red-800 leading-relaxed">
                        {stats.criticalLabs
                          .slice(0, 2)
                          .map((lab) => {
                            const pt = activeData.patients.find((p) => p.id === lab.patientId);
                            return `${lab.testName} (${lab.resultValue ?? 'Critical'}) — ${pt ? `${pt.firstName} ${pt.lastName}` : 'Patient'}`;
                          })
                          .join(' · ')}
                      </p>
                    </div>
                  </div>
                  {isPageModuleEnabled('lab') ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setActivePage('lab')}
                      className="border-red-300 text-red-900 hover:bg-red-100 whitespace-nowrap shrink-0"
                    >
                      Review Lab
                    </Button>
                  ) : null}
                </div>
              ) : null}

              {perms.canViewClinicalNotes &&
              (stats.abnormalVitalsPatients.length > 0 || stats.allergyFlaggedInQueue > 0) ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-xs">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5 leading-relaxed">
                      {stats.abnormalVitalsPatients.length > 0 ? (
                        <p>
                          <strong>{stats.abnormalVitalsPatients.length} patient(s)</strong> flagged with abnormal triage vitals:{' '}
                          {stats.abnormalVitalsPatients
                            .slice(0, 2)
                            .map((p) => `${p.firstName} ${p.lastName} (${evaluateVitalsAlerts(p.vitalsHistory[0]).map((a) => a.label).join(', ')})`)
                            .join(' · ')}
                        </p>
                      ) : null}
                      {stats.allergyFlaggedInQueue > 0 ? (
                        <p>
                          <strong>{stats.allergyFlaggedInQueue} queued patient(s)</strong> carry documented drug or clinical allergies.
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivePage('patients')}
                    className="font-semibold text-amber-900 hover:underline whitespace-nowrap shrink-0"
                  >
                    View charts
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="p-6 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A] font-display">
                  Live Patient Queue
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Active outpatient visits awaiting triage, consultation, or sign-off
                </p>
              </div>
              {isPageModuleEnabled('appointments') ? (
                <button
                  type="button"
                  onClick={() => setActivePage('appointments')}
                  className="text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  Manage Queue
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>

            {stats.activeQueue.length === 0 ? (
              <div className="py-14 px-6 text-center space-y-2">
                <p className="text-sm font-medium text-[#0F172A]">
                  {stats.totalPatients === 0 ? 'No patients registered yet' : 'Outpatient queue is clear'}
                </p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                  {stats.totalPatients === 0
                    ? 'Register your first patient or start an emergency fast-track intake to begin live clinical operations.'
                    : 'All scheduled visits have been completed for this session.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/60 text-[12px] font-medium text-slate-500">
                      <th className="py-3 px-6">Queue</th>
                      <th className="py-3 px-4">Patient</th>
                      <th className="py-3 px-4 hidden sm:table-cell">Clinician</th>
                      <th className="py-3 px-4">Stage</th>
                      <th className="py-3 px-6 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {stats.activeQueue.slice(0, 7).map((apt) => {
                      const patient = activeData.patients.find((p) => p.id === apt.patientId);
                      const doctor = activeData.staff.find((s) => s.id === apt.doctorId);
                      const hasAllergy = Boolean(patient && patient.allergies.length > 0);
                      return (
                        <tr key={apt.id} className="hover:bg-slate-50/60">
                          <td className="py-3.5 px-6 font-mono text-xs font-semibold text-[#0F172A] whitespace-nowrap">
                            {apt.queueNumber}
                            {apt.priority !== 'normal' ? (
                              <span
                                className={`ml-2 font-sans font-medium capitalize ${
                                  apt.priority === 'emergency' ? 'text-red-700' : 'text-amber-700'
                                }`}
                              >
                                · {apt.priority}
                              </span>
                            ) : null}
                          </td>
                          <td className="py-3.5 px-4">
                            {patient ? (
                              <button
                                type="button"
                                onClick={() => openPatientProfile(patient.id)}
                                className="font-medium text-[#0F172A] hover:text-[#1D4ED8] hover:underline text-left"
                              >
                                {patient.firstName} {patient.lastName}
                                {hasAllergy && perms.canViewClinicalNotes ? (
                                  <span className="ml-2 text-[11px] font-medium text-red-700">
                                    · Allergy flag
                                  </span>
                                ) : null}
                              </button>
                            ) : (
                              <p className="font-medium text-[#0F172A]">Unknown Patient</p>
                            )}
                            <p className="text-xs text-slate-500 truncate max-w-[240px] mt-0.5">
                              {perms.canViewClinicalNotes ? apt.reasonForVisit : 'Clinical note restricted'}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 hidden sm:table-cell whitespace-nowrap">
                            {doctor?.name ?? '—'}
                          </td>
                          <td className="py-3.5 px-4">
                            <StatusIndicator
                              status={
                                apt.status === 'in_consultation'
                                  ? 'active'
                                  : apt.status === 'triage_done'
                                  ? 'trial'
                                  : 'pending'
                              }
                              customLabel={apt.status === 'queued_for_nurse' ? 'Queued for Nurse' : apt.status.replace(/_/g, ' ')}
                              compact
                            />
                          </td>
                          <td className="py-3.5 px-6 text-right whitespace-nowrap space-x-2.5">
                            {patient &&
                            (apt.status === 'scheduled' || apt.status === 'checked_in') &&
                            activeRole !== 'lab_scientist' ? (
                              <button
                                type="button"
                                onClick={() => sendPatientToNurse(patient.id, apt.reasonForVisit, apt.id)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
                              >
                                <Send className="w-3 h-3" />
                                Send to Nurse
                              </button>
                            ) : null}
                            {patient ? (
                              <button
                                type="button"
                                onClick={() => openPatientProfile(patient.id)}
                                className="text-xs font-medium text-slate-700 hover:text-[#1D4ED8] hover:underline"
                              >
                                Profile
                              </button>
                            ) : null}
                            {patient && isPageModuleEnabled('clinical') && perms.canWriteClinical ? (
                              <button
                                type="button"
                                onClick={() => openClinicalForPatient(patient.id, apt.id)}
                                className="text-xs font-medium text-[#1D4ED8] hover:underline"
                              >
                                Consult
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right Partition: Departmental Pulse */}
        <div className="lg:col-span-4 space-y-6">
          {showOnDutyWidget ? (
            <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A] font-display">
                    Currently On-Duty Staff
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Active shift clock-ins across departments
                  </p>
                </div>
                <UserCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              </div>

              {onDutyStaff.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  No staff currently clocked in for this shift.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {onDutyStaff.slice(0, 5).map((member) => (
                    <li key={member.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0F172A] truncate">
                          {member.name}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {ROLE_LABELS[member.role]} · {member.assignedShift ?? member.shift}
                        </p>
                      </div>
                      <span className="text-[10px] font-mono text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded shrink-0">
                        {member.clockedInAt ? formatDateTime(member.clockedInAt).split(',').pop()?.trim() || 'Active' : 'On Duty'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <button
                type="button"
                onClick={() => setActivePage('staff')}
                className="pt-3 border-t border-slate-100 text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1 self-start"
              >
                Open Shift Board ({onDutyStaff.length} on duty)
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : null}

          <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A] font-display">
                  Laboratory Worklist
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Diagnostic turnaround &amp; critical flags
                </p>
              </div>
              <FlaskConical className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            </div>
            <div className="grid grid-cols-2 gap-4 pt-1">
              <div>
                <p className="text-2xl font-semibold font-display text-[#0F172A] tabular-nums">
                  {stats.pendingLabs}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">Pending orders</p>
              </div>
              <div>
                <p className={`text-2xl font-semibold font-display tabular-nums ${stats.criticalLabs.length > 0 ? 'text-red-700' : 'text-[#0F172A]'}`}>
                  {stats.criticalLabs.length}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">Critical flags</p>
              </div>
            </div>
            {isPageModuleEnabled('lab') ? (
              <button
                type="button"
                onClick={() => setActivePage('lab')}
                className="pt-3 border-t border-slate-100 text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1 self-start"
              >
                Open Module
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A] font-display">
                  Pharmacy &amp; Low Stock
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Pending dispenses &amp; reorder thresholds
                </p>
              </div>
              <Pill className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            </div>
            <div className="grid grid-cols-2 gap-4 pt-1">
              <div>
                <p className="text-2xl font-semibold font-display text-[#0F172A] tabular-nums">
                  {stats.pendingRx}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">Pending Rx</p>
              </div>
              <div>
                <p className={`text-2xl font-semibold font-display tabular-nums ${stats.lowStockMeds.length > 0 ? 'text-amber-700' : 'text-[#0F172A]'}`}>
                  {stats.lowStockMeds.length}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">Low-stock drugs</p>
              </div>
            </div>
            {isPageModuleEnabled('pharmacy') ? (
              <button
                type="button"
                onClick={() => setActivePage('pharmacy')}
                className="pt-3 border-t border-slate-100 text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1 self-start"
              >
                Open Module
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A] font-display">
                  Inpatient Wards
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Live bed availability across wards
                </p>
              </div>
              <BedDouble className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            </div>
            <div className="grid grid-cols-3 gap-3 pt-1">
              <div>
                <p className="text-2xl font-semibold font-display text-[#0F172A] tabular-nums">
                  {stats.occupiedBeds}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">Occupied</p>
              </div>
              <div>
                <p className="text-2xl font-semibold font-display text-[#0F172A] tabular-nums">
                  {stats.availableBeds}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">Available</p>
              </div>
              <div>
                <p className="text-2xl font-semibold font-display text-[#0F172A] tabular-nums">
                  {stats.cleaningBeds}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">Cleaning</p>
              </div>
            </div>
            {isPageModuleEnabled('wards') ? (
              <button
                type="button"
                onClick={() => setActivePage('wards')}
                className="pt-3 border-t border-slate-100 text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1 self-start"
              >
                Open Module
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Section 4: Quick Departmental Access */}
      {moduleShortcuts.length > 0 ? (
        <section className="pt-6 border-t border-slate-200/80 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A] font-display">
              Quick Departmental Access
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Jump directly to enabled modules authorized for your role
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {moduleShortcuts.map(({ page, title, description, Icon }) => (
              <button
                key={page}
                type="button"
                onClick={() => setActivePage(page)}
                className="group text-left bg-white border border-slate-200 rounded-lg p-5 hover:border-slate-300 transition-colors flex flex-col gap-3"
              >
                <div className="w-9 h-9 rounded-md bg-slate-100 text-slate-600 flex items-center justify-center group-hover:bg-slate-900 group-hover:text-white transition-colors">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#0F172A] flex items-center justify-between gap-2">
                    <span>{title}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0F172A] group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </p>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {description}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <EmergencyFastTrackModal open={emergencyOpen} onClose={() => setEmergencyOpen(false)} />
      <ShiftHandoverPrintModal
        open={handoverOpen}
        onClose={() => setHandoverOpen(false)}
        hospital={activeHospital}
        data={activeData}
        preparedBy={activeStaff?.name ?? 'Shift Lead'}
      />
    </div>
  );
}
