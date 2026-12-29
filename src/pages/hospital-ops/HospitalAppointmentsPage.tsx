import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Package,
  Plus,
  Send,
  Siren,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { evaluateVitalsAlerts, ROLE_PERMISSIONS } from '../../services/clinicalSafety';
import { HospitalAppointment, HospitalPatient, VisitPriority } from '../../types/hospitalOps';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FormField, inputClassName } from '../../components/ui/FormField';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { VitalsModal } from '../../components/hospital-ops/VitalsModal';
import { EmergencyFastTrackModal } from '../../components/hospital-ops/EmergencyFastTrackModal';

export function HospitalAppointmentsPage() {
  const {
    activeData,
    activeRole,
    bookAppointment,
    updateAppointmentStatus,
    openClinicalForPatient,
    openPatientProfile,
    sendPatientToNurse,
    setActivePage,
  } = useHospitalOps();
  const perms = ROLE_PERMISSIONS[activeRole];

  const [doctorFilter, setDoctorFilter] = useState('all');
  const [stageFilter, setStageFilter] = useState<'active' | 'nurse_queue' | 'all' | 'completed'>('active');
  const [bookOpen, setBookOpen] = useState(false);
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [vitalsTarget, setVitalsTarget] = useState<{ patient: HospitalPatient; appointmentId: string } | null>(null);

  const doctors = activeData?.staff.filter((s) => s.role === 'doctor') ?? [];

  const [patientId, setPatientId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [visitType, setVisitType] = useState<HospitalAppointment['visitType']>('Outpatient Consultation');
  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [scheduledTime, setScheduledTime] = useState('11:00');
  const [priority, setPriority] = useState<VisitPriority>('normal');
  const [reasonForVisit, setReasonForVisit] = useState('');
  const [error, setError] = useState('');

  const filtered = useMemo(() => {
    if (!activeData) return [];
    return activeData.appointments
      .filter((a) => {
        if (doctorFilter !== 'all' && a.doctorId !== doctorFilter) return false;
        if (stageFilter === 'active' && a.status === 'completed') return false;
        if (stageFilter === 'nurse_queue' && a.status !== 'queued_for_nurse') return false;
        if (stageFilter === 'completed' && a.status !== 'completed') return false;
        return true;
      })
      .sort((a, b) => {
        const pOrder = { emergency: 0, urgent: 1, normal: 2 };
        return pOrder[a.priority] - pOrder[b.priority] || a.queueNumber.localeCompare(b.queueNumber);
      });
  }, [activeData, doctorFilter, stageFilter]);

  if (!activeData) return null;

  const handleOpenBook = () => {
    setPatientId(activeData.patients[0]?.id ?? '');
    setDoctorId(doctors[0]?.id ?? '');
    setReasonForVisit('');
    setError('');
    setBookOpen(true);
  };

  const handleBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientId || !doctorId || !reasonForVisit.trim()) {
      setError('Select a patient, physician, and enter the reason for visit.');
      return;
    }
    const doctor = doctors.find((d) => d.id === doctorId);
    bookAppointment({
      patientId,
      doctorId,
      department: doctor?.department ?? 'Outpatient',
      visitType,
      scheduledDate,
      scheduledTime,
      priority,
      reasonForVisit: reasonForVisit.trim(),
    });
    setBookOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`Live Outpatient Queue · ${activeData.appointments.filter((a) => a.status !== 'completed').length} active visits`}
        title="Appointments & Live Queue"
        description="Progress patients smoothly from booking and check-in through nursing triage, physician consultation, and completion."
        actions={
          perms.canManageAppointments ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="danger" icon={<Siren className="w-4 h-4" />} onClick={() => setEmergencyOpen(true)}>
                Emergency Fast-Track
              </Button>
              <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={handleOpenBook}>
                Book Appointment
              </Button>
            </div>
          ) : undefined
        }
      />

      {/* Pipeline Counts */}
      <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 sm:grid-cols-6 overflow-hidden">
        {[
          { label: 'Scheduled', status: 'scheduled' as const },
          { label: 'Checked In', status: 'checked_in' as const },
          { label: 'Queued for Nurse', status: 'queued_for_nurse' as const },
          { label: 'Triage Done', status: 'triage_done' as const },
          { label: 'In Consult', status: 'in_consultation' as const },
          { label: 'Completed', status: 'completed' as const },
        ].map((stage, idx) => {
          const count = activeData.appointments.filter((a) => a.status === stage.status).length;
          const isNurse = stage.status === 'queued_for_nurse';
          return (
            <button
              key={stage.status}
              type="button"
              onClick={() =>
                setStageFilter(
                  stage.status === 'queued_for_nurse'
                    ? 'nurse_queue'
                    : stage.status === 'completed'
                    ? 'completed'
                    : 'active'
                )
              }
              className={`p-4 text-left transition-colors hover:bg-slate-50 ${
                idx > 0 ? 'sm:border-l border-slate-200' : ''
              } ${idx % 2 === 1 ? 'border-l border-slate-200 sm:border-l' : ''} ${
                idx >= 2 ? 'border-t sm:border-t-0 border-slate-200' : ''
              } ${isNurse && count > 0 ? 'bg-teal-50/60 hover:bg-teal-50' : ''}`}
            >
              <p className={`text-xs ${isNurse && count > 0 ? 'text-teal-800 font-semibold' : 'text-slate-500'}`}>
                {stage.label}
              </p>
              <p className={`mt-1 text-xl font-semibold font-mono tabular-nums ${isNurse && count > 0 ? 'text-teal-900' : 'text-[#0F172A]'}`}>
                {count}
              </p>
            </button>
          );
        })}
      </div>

      {/* Filters + Queue Board */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md self-start">
            {([
              { id: 'active', label: 'Active' },
              {
                id: 'nurse_queue',
                label: `Nurse Triage Queue (${activeData.appointments.filter((a) => a.status === 'queued_for_nurse').length})`,
              },
              { id: 'all', label: 'All' },
              { id: 'completed', label: 'Completed' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStageFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                  stageFilter === tab.id ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by doctor"
            value={doctorFilter}
            onChange={(e) => setDoctorFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          >
            <option value="all">All physicians</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          activeData.patients.length === 0 ? (
            <EmptyState
              icon={<CalendarClock className="w-5 h-5" />}
              title="No appointments scheduled yet"
              description="Register your first patient before booking an outpatient consultation or emergency triage visit."
              action={
                <Button variant="primary" onClick={() => setActivePage('patients')}>
                  Register First Patient
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<CalendarClock className="w-5 h-5" />}
              title="No visits in this queue view"
              description="Schedule a new outpatient appointment or switch the queue filter."
              action={
                perms.canManageAppointments ? (
                  <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={handleOpenBook}>
                    Book First Appointment
                  </Button>
                ) : undefined
              }
            />
          )
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((apt) => {
              const patient = activeData.patients.find((p) => p.id === apt.patientId);
              const doctor = activeData.staff.find((s) => s.id === apt.doctorId);
              const vitalsAlerts = evaluateVitalsAlerts(patient?.vitalsHistory[0]);

              return (
                <div
                  key={apt.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="px-3 py-2 rounded-md bg-slate-100 text-center shrink-0 min-w-[74px]">
                      <p className="font-mono text-sm font-semibold text-[#0F172A]">{apt.queueNumber}</p>
                      <p className="font-mono text-[11px] text-slate-500">{apt.scheduledTime}</p>
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        {patient ? (
                          <button
                            type="button"
                            onClick={() => openPatientProfile(patient.id)}
                            className="font-semibold text-[#0F172A] hover:text-[#1D4ED8] hover:underline text-left"
                          >
                            {patient.firstName} {patient.lastName}
                          </button>
                        ) : (
                          <p className="font-semibold text-[#0F172A]">Unknown Patient</p>
                        )}
                        {apt.priority !== 'normal' ? (
                          <span
                            className={`text-xs font-medium capitalize ${
                              apt.priority === 'emergency' ? 'text-red-700' : 'text-amber-700'
                            }`}
                          >
                            · {apt.priority} priority
                          </span>
                        ) : null}
                        <span className="text-xs text-slate-500">· {apt.visitType}</span>
                        {perms.canViewClinicalNotes && vitalsAlerts.length > 0 ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                            <AlertTriangle className="w-3 h-3" />
                            {vitalsAlerts[0].label}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {perms.canViewClinicalNotes ? apt.reasonForVisit : 'Restricted to Clinical Staff'}
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        {doctor?.name ?? 'Unassigned'} · {apt.department} · {apt.scheduledDate}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <StatusIndicator
                      status={
                        apt.status === 'completed'
                          ? 'active'
                          : apt.status === 'in_consultation'
                          ? 'trial'
                          : apt.status === 'queued_for_nurse'
                          ? 'pending'
                          : apt.status === 'triage_done'
                          ? 'pending'
                          : 'pending_setup'
                      }
                      customLabel={apt.status === 'queued_for_nurse' ? 'Queued for Nurse' : apt.status.replace(/_/g, ' ')}
                      compact
                    />

                    {apt.status === 'scheduled' && perms.canManageAppointments ? (
                      <Button size="sm" variant="primary" onClick={() => updateAppointmentStatus(apt.id, 'checked_in')}>
                        Check In
                      </Button>
                    ) : null}

                    {(apt.status === 'scheduled' || apt.status === 'checked_in') &&
                    patient &&
                    activeRole !== 'lab_scientist' ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<Send className="w-3.5 h-3.5" />}
                        onClick={() => sendPatientToNurse(patient.id, apt.reasonForVisit, apt.id)}
                      >
                        Send to Nurse
                      </Button>
                    ) : null}

                    {apt.status === 'checked_in' && patient && perms.canRecordVitals ? (
                      <Button
                        size="sm"
                        variant="primary"
                        icon={<Activity className="w-3.5 h-3.5" />}
                        onClick={() => setVitalsTarget({ patient, appointmentId: apt.id })}
                      >
                        Record Vitals
                      </Button>
                    ) : null}

                    {apt.status === 'queued_for_nurse' && patient ? (
                      <>
                        {perms.canRecordVitals ? (
                          <Button
                            size="sm"
                            variant="primary"
                            icon={<Activity className="w-3.5 h-3.5" />}
                            onClick={() => setVitalsTarget({ patient, appointmentId: apt.id })}
                          >
                            Record Vitals
                          </Button>
                        ) : null}
                        {activeRole !== 'lab_scientist' ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<Package className="w-3.5 h-3.5" />}
                            onClick={() => openPatientProfile(patient.id, 'consumables')}
                          >
                            Log Consumables
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<UserRound className="w-3.5 h-3.5" />}
                          onClick={() => openPatientProfile(patient.id)}
                        >
                          Open Profile
                        </Button>
                        {perms.canRecordVitals ? (
                          <Button
                            size="sm"
                            variant="primary"
                            icon={<ArrowRight className="w-3.5 h-3.5" />}
                            onClick={() => updateAppointmentStatus(apt.id, 'triage_done')}
                          >
                            Forward to Doctor
                          </Button>
                        ) : null}
                      </>
                    ) : null}

                    {apt.status === 'triage_done' && patient && perms.canWriteClinical ? (
                      <Button
                        size="sm"
                        variant="primary"
                        icon={<Stethoscope className="w-3.5 h-3.5" />}
                        onClick={() => {
                          updateAppointmentStatus(apt.id, 'in_consultation');
                          openClinicalForPatient(patient.id, apt.id);
                        }}
                      >
                        Start Consult
                      </Button>
                    ) : null}

                    {apt.status === 'in_consultation' && patient && perms.canWriteClinical ? (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => openClinicalForPatient(patient.id, apt.id)}
                        >
                          Open EMR
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                          onClick={() => updateAppointmentStatus(apt.id, 'completed')}
                        >
                          Complete
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={bookOpen}
        onClose={() => setBookOpen(false)}
        size="md"
        title="Book Outpatient Appointment"
        description={`Assigns next queue token (Q-${String(activeData.nextQueueSequence).padStart(3, '0')}).`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setBookOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleBook}>
              Schedule Visit
            </Button>
          </>
        }
      >
        <form onSubmit={handleBook} className="space-y-4">
          {error ? (
            <p className="text-xs text-red-700" role="alert">
              {error}
            </p>
          ) : null}
          <FormField label="Patient" htmlFor="bk-pt" required>
            <select id="bk-pt" value={patientId} onChange={(e) => setPatientId(e.target.value)} className={inputClassName}>
              {activeData.patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.firstName} {p.lastName} ({p.mrn})
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Attending physician" htmlFor="bk-doc" required>
            <select id="bk-doc" value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className={inputClassName}>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} — {d.department}
                </option>
              ))}
            </select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Visit type" htmlFor="bk-type">
              <select id="bk-type" value={visitType} onChange={(e) => setVisitType(e.target.value as HospitalAppointment['visitType'])} className={inputClassName}>
                <option>Outpatient Consultation</option>
                <option>Follow-up</option>
                <option>Specialist Review</option>
                <option>Emergency</option>
                <option>Antenatal</option>
              </select>
            </FormField>
            <FormField label="Priority" htmlFor="bk-pri">
              <select id="bk-pri" value={priority} onChange={(e) => setPriority(e.target.value as VisitPriority)} className={inputClassName}>
                <option value="normal">Normal</option>
                <option value="urgent">Urgent</option>
                <option value="emergency">Emergency</option>
              </select>
            </FormField>
            <FormField label="Date" htmlFor="bk-date">
              <input id="bk-date" type="date" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} className={`${inputClassName} font-mono`} />
            </FormField>
            <FormField label="Time" htmlFor="bk-time">
              <input id="bk-time" type="time" value={scheduledTime} onChange={(e) => setScheduledTime(e.target.value)} className={`${inputClassName} font-mono`} />
            </FormField>
          </div>
          <FormField label="Reason for visit" htmlFor="bk-reason" required>
            <textarea id="bk-reason" rows={2} value={reasonForVisit} onChange={(e) => setReasonForVisit(e.target.value)} placeholder="Presenting complaint or review note" className={inputClassName} />
          </FormField>
        </form>
      </Modal>

      <VitalsModal
        open={Boolean(vitalsTarget)}
        onClose={() => setVitalsTarget(null)}
        patient={vitalsTarget?.patient ?? null}
        appointmentId={vitalsTarget?.appointmentId}
      />

      <EmergencyFastTrackModal open={emergencyOpen} onClose={() => setEmergencyOpen(false)} />
    </div>
  );
}
