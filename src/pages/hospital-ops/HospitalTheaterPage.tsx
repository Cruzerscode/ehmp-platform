import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckSquare,
  Clock,
  Lock,
  Plus,
  Scissors,
  Square,
} from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { OPERATING_SUITES, scalePrice } from '../../services/hospitalOpsStorage';
import { formatCurrency } from '../../services/formatters';
import {
  AnesthesiaType,
  OperatingSuite,
  PreOpChecklist,
  SurgeryStatus,
} from '../../types/hospitalOps';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FormField, inputClassName } from '../../components/ui/FormField';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { Tabs } from '../../components/ui/Tabs';

const STATUS_SEQUENCE: SurgeryStatus[] = [
  'scheduled',
  'pre_op',
  'in_surgery',
  'recovery',
  'completed',
];

const STATUS_LABELS: Record<SurgeryStatus, string> = {
  scheduled: 'Scheduled',
  pre_op: 'Pre-Op',
  in_surgery: 'In Surgery',
  recovery: 'Recovery',
  completed: 'Completed',
};

const NEXT_ACTION_LABELS: Partial<Record<SurgeryStatus, string>> = {
  scheduled: 'Move to Pre-Op',
  pre_op: 'Start Surgery',
  in_surgery: 'Transfer to Recovery',
  recovery: 'Complete Case',
};

export function HospitalTheaterPage() {
  const {
    activeData,
    activeRole,
    scheduleSurgery,
    updateSurgeryChecklist,
    updateSurgeryStatus,
  } = useHospitalOps();

  const canBook = activeRole === 'hospital_admin' || activeRole === 'doctor';
  const canUpdate = activeRole === 'hospital_admin' || activeRole === 'doctor' || activeRole === 'nurse';

  const [suiteFilter, setSuiteFilter] = useState<'all' | OperatingSuite>('all');
  const [bookOpen, setBookOpen] = useState(false);

  // Booking Form State
  const [patientId, setPatientId] = useState('');
  const [suite, setSuite] = useState<OperatingSuite>('Main Theater A');
  const [procedureName, setProcedureName] = useState('');
  const [leadSurgeonId, setLeadSurgeonId] = useState('');
  const [anesthetistName, setAnesthetistName] = useState('Dr. Helena Mensah');
  const [anesthesiaType, setAnesthesiaType] = useState<AnesthesiaType>('General');
  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [scheduledTime, setScheduledTime] = useState('09:00');
  const [durationMins, setDurationMins] = useState(90);
  const [fee, setFee] = useState(0);
  const [notes, setNotes] = useState('');

  const surgeries = useMemo(() => activeData?.surgeries ?? [], [activeData]);
  const doctors = useMemo(
    () => (activeData?.staff ?? []).filter((s) => s.role === 'doctor'),
    [activeData]
  );

  const visibleSurgeries = useMemo(() => {
    if (suiteFilter === 'all') return surgeries;
    return surgeries.filter((s) => s.suite === suiteFilter);
  }, [surgeries, suiteFilter]);

  const stats = useMemo(() => {
    const total = surgeries.length;
    const active = surgeries.filter((s) => s.status === 'pre_op' || s.status === 'in_surgery' || s.status === 'recovery').length;
    const activeSuites = new Set(
      surgeries.filter((s) => s.status === 'in_surgery' || s.status === 'pre_op').map((s) => s.suite)
    ).size;
    const scheduled = surgeries.filter((s) => s.status === 'scheduled').length;
    return { total, active, activeSuites, scheduled };
  }, [surgeries]);

  if (!activeData) return null;

  const findPatient = (id: string) => activeData.patients.find((p) => p.id === id);

  const handleOpenBook = () => {
    setPatientId(activeData.patients[0]?.id ?? '');
    setLeadSurgeonId(doctors[0]?.id ?? activeData.staff[0]?.id ?? '');
    setSuite('Main Theater A');
    setProcedureName('');
    setAnesthesiaType('General');
    setScheduledDate(new Date().toISOString().slice(0, 10));
    setScheduledTime('10:00');
    setDurationMins(90);
    setFee(scalePrice(850, activeData.currency));
    setNotes('');
    setBookOpen(true);
  };

  const handleBookSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientId || !procedureName.trim()) return;
    scheduleSurgery({
      patientId,
      suite,
      procedureName,
      leadSurgeonId,
      anesthetistName,
      anesthesiaType,
      scheduledDate,
      scheduledTime,
      estimatedDurationMins: Number(durationMins) || 60,
      fee: Number(fee) || 0,
      notes,
    });
    setBookOpen(false);
  };

  const toggleChecklist = (
    surgeryId: string,
    key: keyof PreOpChecklist,
    currentVal: boolean
  ) => {
    if (!canUpdate) return;
    updateSurgeryChecklist(surgeryId, { [key]: !currentVal });
  };

  const getNextStatus = (status: SurgeryStatus): SurgeryStatus | null => {
    const idx = STATUS_SEQUENCE.indexOf(status);
    if (idx < 0 || idx >= STATUS_SEQUENCE.length - 1) return null;
    return STATUS_SEQUENCE[idx + 1];
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Perioperative Services · 4 Operating Suites"
        title="Surgical Theater & Procedure Scheduling"
        description="Coordinate operating suite bookings, surgical teams, mandatory WHO pre-op safety checklists, and live case progression billed automatically to patient accounts."
        actions={
          canBook ? (
            <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={handleOpenBook}>
              Book Surgical Case
            </Button>
          ) : null
        }
      />

      {!canUpdate ? (
        <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-md bg-slate-100 border border-slate-200 text-xs text-slate-700">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            <strong>View-only mode:</strong> Theater schedules, safety checklists, and live case transitions are managed by Doctors, Nurses, and Hospital Admins.
          </span>
        </div>
      ) : null}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Total Cases</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">{stats.total}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Active Perioperative</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#1D4ED8]">{stats.active}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Suites Occupied</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">
            {stats.activeSuites} / {OPERATING_SUITES.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Queued / Scheduled</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-700">{stats.scheduled}</p>
        </div>
      </div>

      {/* Suite Tabs & Cases */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 pt-2">
          <Tabs
            activeId={suiteFilter}
            onChange={setSuiteFilter}
            items={[
              { id: 'all', label: 'All Suites', count: surgeries.length },
              ...OPERATING_SUITES.map((s) => ({
                id: s,
                label: s,
                count: surgeries.filter((c) => c.suite === s).length,
              })),
            ]}
          />
        </div>

        {visibleSurgeries.length === 0 ? (
          <EmptyState
            icon={<Scissors className="w-5 h-5" />}
            title="No surgical cases in this suite"
            description="Schedule an elective or emergency procedure to assign the surgical team, anesthesia plan, and pre-op safety checklist."
            action={
              canBook ? (
                <Button variant="secondary" icon={<Plus className="w-4 h-4" />} onClick={handleOpenBook}>
                  Book Case
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="divide-y divide-slate-200">
            {visibleSurgeries.map((item) => {
              const pt = findPatient(item.patientId);
              const nextStatus = getNextStatus(item.status);
              const allChecked =
                item.checklist.consentSigned &&
                item.checklist.fastingConfirmed &&
                item.checklist.labCrossmatchReady;

              return (
                <div key={item.id} className="p-6 flex flex-col xl:flex-row xl:items-center gap-5">
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono text-xs font-semibold text-slate-500">
                        {item.caseNumber}
                      </span>
                      <span className="text-xs font-medium text-[#0B1628] bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                        {item.suite}
                      </span>
                      <StatusIndicator
                        compact
                        status={
                          item.status === 'completed'
                            ? 'active'
                            : item.status === 'in_surgery'
                            ? 'expiring'
                            : item.status === 'pre_op' || item.status === 'recovery'
                            ? 'trial'
                            : 'draft'
                        }
                        customLabel={STATUS_LABELS[item.status]}
                      />
                    </div>

                    <div>
                      <h3 className="text-base font-semibold font-display text-[#0F172A]">
                        {item.procedureName}
                      </h3>
                      <p className="text-sm text-slate-700 mt-0.5">
                        {pt ? `${pt.firstName} ${pt.lastName}` : 'Patient Record'}{' '}
                        <span className="font-mono text-xs text-slate-500">({pt?.mrn ?? '—'})</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600">
                      <span>Surgeon: <strong className="text-[#0F172A]">{item.leadSurgeonName}</strong></span>
                      <span>Anesthesia: <strong className="text-[#0F172A]">{item.anesthesiaType}</strong> ({item.anesthetistName})</span>
                      <span className="inline-flex items-center gap-1 font-mono text-[#0F172A]">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {item.scheduledDate} · {item.scheduledTime} ({item.estimatedDurationMins}m)
                      </span>
                      <span className="font-mono font-semibold text-[#0F172A]">
                        {formatCurrency(item.fee, activeData.currency)}
                      </span>
                    </div>
                    {item.notes ? (
                      <p className="text-xs text-slate-500">{item.notes}</p>
                    ) : null}
                  </div>

                  {/* Pre-Op Safety Checklist */}
                  <div className="xl:w-64 shrink-0 p-3.5 rounded-md bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Pre-Op Safety Checklist
                      </p>
                      <span className={`text-[11px] font-mono font-semibold ${allChecked ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {Number(item.checklist.consentSigned) + Number(item.checklist.fastingConfirmed) + Number(item.checklist.labCrossmatchReady)}/3
                      </span>
                    </div>
                    {(
                      [
                        ['consentSigned', 'Consent Signed'],
                        ['fastingConfirmed', 'Fasting Confirmed'],
                        ['labCrossmatchReady', 'Lab / Crossmatch Ready'],
                      ] as Array<[keyof PreOpChecklist, string]>
                    ).map(([key, label]) => {
                      const checked = item.checklist[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          disabled={!canUpdate}
                          onClick={() => toggleChecklist(item.id, key, checked)}
                          className={`w-full flex items-center gap-2 text-left text-xs py-1 rounded transition-colors ${
                            canUpdate ? 'hover:text-[#0F172A] cursor-pointer' : 'cursor-default opacity-75'
                          } ${checked ? 'text-emerald-800 font-medium' : 'text-slate-600'}`}
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Progression Action */}
                  <div className="xl:w-44 shrink-0 flex xl:flex-col items-center xl:items-end justify-end gap-2">
                    {nextStatus && canUpdate ? (
                      <Button
                        size="sm"
                        variant={item.status === 'pre_op' ? 'primary' : 'secondary'}
                        icon={<ArrowRight className="w-3.5 h-3.5" />}
                        onClick={() => updateSurgeryStatus(item.id, nextStatus)}
                      >
                        {NEXT_ACTION_LABELS[item.status]}
                      </Button>
                    ) : item.status === 'completed' ? (
                      <span className="text-xs font-medium text-emerald-700">Case finalized</span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Book Surgery Modal */}
      <Modal
        open={bookOpen}
        onClose={() => setBookOpen(false)}
        size="lg"
        title="Schedule Surgical Procedure"
        description="Assigns an operating suite, initializes the WHO pre-op safety checklist, and auto-posts the surgical fee to billing."
        footer={
          <>
            <Button variant="secondary" onClick={() => setBookOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="or-book-form">Confirm Theater Booking</Button>
          </>
        }
      >
        <form id="or-book-form" onSubmit={handleBookSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Patient" htmlFor="or-patient" required>
              <select id="or-patient" value={patientId} onChange={(e) => setPatientId(e.target.value)} className={inputClassName} required>
                {activeData.patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.firstName} {p.lastName} ({p.mrn}) · {p.bloodGroup}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Operating suite" htmlFor="or-suite" required>
              <select id="or-suite" value={suite} onChange={(e) => setSuite(e.target.value as OperatingSuite)} className={inputClassName}>
                {OPERATING_SUITES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField label="Procedure name" htmlFor="or-proc" required>
            <input
              id="or-proc"
              type="text"
              value={procedureName}
              onChange={(e) => setProcedureName(e.target.value)}
              placeholder="e.g. Laparoscopic Appendectomy"
              className={inputClassName}
              required
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <FormField label="Lead surgeon" htmlFor="or-surgeon" required>
              <select id="or-surgeon" value={leadSurgeonId} onChange={(e) => setLeadSurgeonId(e.target.value)} className={inputClassName} required>
                {(doctors.length > 0 ? doctors : activeData.staff).map((doc) => (
                  <option key={doc.id} value={doc.id}>{doc.name}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Anesthetist" htmlFor="or-anes-doc" required>
              <input id="or-anes-doc" type="text" value={anesthetistName} onChange={(e) => setAnesthetistName(e.target.value)} className={inputClassName} required />
            </FormField>
            <FormField label="Anesthesia type" htmlFor="or-anes-type" required>
              <select id="or-anes-type" value={anesthesiaType} onChange={(e) => setAnesthesiaType(e.target.value as AnesthesiaType)} className={inputClassName}>
                <option value="General">General</option>
                <option value="Spinal">Spinal</option>
                <option value="Local">Local</option>
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <FormField label="Date" htmlFor="or-date" required>
              <input id="or-date" type="date" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} className={`${inputClassName} font-mono`} required />
            </FormField>
            <FormField label="Start time" htmlFor="or-time" required>
              <input id="or-time" type="time" value={scheduledTime} onChange={(e) => setScheduledTime(e.target.value)} className={`${inputClassName} font-mono`} required />
            </FormField>
            <FormField label="Est. mins" htmlFor="or-dur" required>
              <input id="or-dur" type="number" min={15} step={15} value={durationMins} onChange={(e) => setDurationMins(Number(e.target.value))} className={`${inputClassName} font-mono tabular-nums`} required />
            </FormField>
            <FormField label={`Surgical fee (${activeData.currency})`} htmlFor="or-fee" required>
              <input id="or-fee" type="number" min={0} step="1" value={fee} onChange={(e) => setFee(Number(e.target.value))} className={`${inputClassName} font-mono tabular-nums`} required />
            </FormField>
          </div>

          <FormField label="Theater preparation notes" htmlFor="or-notes">
            <textarea id="or-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Special equipment, blood reserve, ICU bed standby..." className={inputClassName} />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
