import React, { useMemo, useState } from 'react';
import {
  Baby,
  ClipboardPlus,
  History,
  Lock,
  Plus,
  Stethoscope,
} from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import {
  ANC_ENROLLMENT_FEE_USD,
  calculateEddFromLmp,
  calculateGestationalAgeWeeks,
  DELIVERY_CS_FEE_USD,
  DELIVERY_SVD_FEE_USD,
  scalePrice,
} from '../../services/hospitalOpsStorage';
import { formatCurrency, formatDate } from '../../services/formatters';
import {
  AncEnrollment,
  DeliveryMode,
  FetalPresentation,
} from '../../types/hospitalOps';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FormField, inputClassName } from '../../components/ui/FormField';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { Tabs } from '../../components/ui/Tabs';

const PRESENTATIONS: FetalPresentation[] = [
  'Cephalic',
  'Breech',
  'Transverse',
  'Oblique',
  'Undetermined',
];

const DELIVERY_MODES: DeliveryMode[] = [
  'Spontaneous Vaginal Delivery',
  'Caesarean Section',
  'Assisted Delivery',
];

export function HospitalAntenatalPage() {
  const {
    activeData,
    activeRole,
    enrollAncPatient,
    addAncVisit,
    recordAncDelivery,
  } = useHospitalOps();

  const canWrite = activeRole === 'hospital_admin' || activeRole === 'doctor' || activeRole === 'nurse';

  const [tab, setTab] = useState<'active' | 'delivered'>('active');
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [visitTarget, setVisitTarget] = useState<AncEnrollment | null>(null);
  const [deliveryTarget, setDeliveryTarget] = useState<AncEnrollment | null>(null);
  const [historyTarget, setHistoryTarget] = useState<AncEnrollment | null>(null);

  // Enroll Form State
  const [enrollPatientId, setEnrollPatientId] = useState('');
  const [gravida, setGravida] = useState(1);
  const [parity, setParity] = useState(0);
  const [lmpDate, setLmpDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 98);
    return d.toISOString().slice(0, 10);
  });
  const [riskLevel, setRiskLevel] = useState<AncEnrollment['riskLevel']>('low');

  // Visit Form State
  const [visitDate, setVisitDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [bloodPressure, setBloodPressure] = useState('118/76');
  const [weightKg, setWeightKg] = useState(66);
  const [fundalHeightCm, setFundalHeightCm] = useState(26);
  const [fetalHeartRateBpm, setFetalHeartRateBpm] = useState(142);
  const [presentation, setPresentation] = useState<FetalPresentation>('Cephalic');
  const [urinalysis, setUrinalysis] = useState('Normal — Protein/Glucose Neg');
  const [visitNotes, setVisitNotes] = useState('');

  // Delivery Form State
  const [deliveryDate, setDeliveryDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('Spontaneous Vaginal Delivery');
  const [babyGender, setBabyGender] = useState<'Female' | 'Male'>('Female');
  const [birthWeightKg, setBirthWeightKg] = useState(3.2);
  const [apgarScore, setApgarScore] = useState('9/10');
  const [complications, setComplications] = useState('');

  const enrollments = useMemo(() => activeData?.ancEnrollments ?? [], [activeData]);
  const femalePatients = useMemo(
    () => (activeData?.patients ?? []).filter((p) => p.gender === 'Female'),
    [activeData]
  );

  const visibleEnrollments = useMemo(
    () => enrollments.filter((e) => e.status === tab),
    [enrollments, tab]
  );

  const stats = useMemo(() => {
    const activeCount = enrollments.filter((e) => e.status === 'active').length;
    const highRiskCount = enrollments.filter((e) => e.status === 'active' && e.riskLevel === 'high').length;
    const totalVisits = enrollments.reduce((sum, e) => sum + e.visits.length, 0);
    const deliveredCount = enrollments.filter((e) => e.status === 'delivered').length;
    return { activeCount, highRiskCount, totalVisits, deliveredCount };
  }, [enrollments]);

  if (!activeData) return null;

  const previewEdd = calculateEddFromLmp(lmpDate);
  const previewGa = calculateGestationalAgeWeeks(lmpDate);
  const enrollmentFee = scalePrice(ANC_ENROLLMENT_FEE_USD, activeData.currency);
  const deliveryFee = scalePrice(
    deliveryMode === 'Caesarean Section' ? DELIVERY_CS_FEE_USD : DELIVERY_SVD_FEE_USD,
    activeData.currency
  );

  const handleOpenEnroll = () => {
    const defaultPt =
      femalePatients.find((p) => !enrollments.some((e) => e.patientId === p.id && e.status === 'active')) ??
      femalePatients[0];
    setEnrollPatientId(defaultPt?.id ?? '');
    setGravida(1);
    setParity(0);
    setRiskLevel('low');
    setEnrollOpen(true);
  };

  const handleEnrollSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollPatientId || !lmpDate) return;
    enrollAncPatient({
      patientId: enrollPatientId,
      gravida: Number(gravida) || 1,
      parity: Number(parity) || 0,
      lmpDate,
      riskLevel,
    });
    setEnrollOpen(false);
    setTab('active');
  };

  const handleVisitSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitTarget) return;
    addAncVisit(visitTarget.id, {
      visitDate,
      bloodPressure: bloodPressure.trim(),
      weightKg: Number(weightKg) || 0,
      fundalHeightCm: Number(fundalHeightCm) || 0,
      fetalHeartRateBpm: Number(fetalHeartRateBpm) || 0,
      presentation,
      urinalysis: urinalysis.trim(),
      notes: visitNotes.trim(),
    });
    setVisitNotes('');
    setVisitTarget(null);
  };

  const handleDeliverySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliveryTarget) return;
    recordAncDelivery(deliveryTarget.id, {
      deliveredAt: new Date(deliveryDate).toISOString(),
      mode: deliveryMode,
      babyGender,
      birthWeightKg: Number(birthWeightKg) || 3.0,
      apgarScore: apgarScore.trim() || '8/10',
      complications: complications.trim() || undefined,
    });
    setComplications('');
    setDeliveryTarget(null);
    setTab('delivered');
  };

  const findPatient = (patientId: string) =>
    activeData.patients.find((p) => p.id === patientId);

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Maternal & Neonatal Health · Longitudinal ANC"
        title="Antenatal & Maternity Care"
        description="Track expectant mothers from LMP booking through auto-calculated EDD, structured antenatal visits, and delivery outcomes billed directly to patient invoices."
        actions={
          canWrite ? (
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={handleOpenEnroll}
              disabled={femalePatients.length === 0}
            >
              Enroll ANC Patient
            </Button>
          ) : null
        }
      />

      {!canWrite ? (
        <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-md bg-slate-100 border border-slate-200 text-xs text-slate-700">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            <strong>View-only mode:</strong> Only hospital administrators, doctors, and nurses may enroll patients, log ANC observations, or record delivery outcomes.
          </span>
        </div>
      ) : null}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Active Enrollments</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">{stats.activeCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">High-Risk Pregnancies</p>
          <p className={`mt-2 text-2xl font-semibold font-mono tabular-nums ${stats.highRiskCount > 0 ? 'text-red-700' : 'text-[#0F172A]'}`}>
            {stats.highRiskCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">ANC Visits Logged</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">{stats.totalVisits}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Deliveries Recorded</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-emerald-700">{stats.deliveredCount}</p>
        </div>
      </div>

      {/* Tabs & Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 pt-2">
          <Tabs
            activeId={tab}
            onChange={setTab}
            items={[
              { id: 'active', label: 'Active ANC Cohort', count: stats.activeCount },
              { id: 'delivered', label: 'Delivered Outcomes', count: stats.deliveredCount },
            ]}
          />
        </div>

        {visibleEnrollments.length === 0 ? (
          <EmptyState
            icon={<Baby className="w-5 h-5" />}
            title={tab === 'active' ? 'No active antenatal enrollments' : 'No deliveries recorded yet'}
            description={
              tab === 'active'
                ? 'Enroll a female patient with her LMP date to auto-calculate Expected Date of Delivery and begin logging structured clinic visits.'
                : 'Completed deliveries recorded from the active ANC cohort will appear here with birth weight, APGAR score, and package billing details.'
            }
            action={
              tab === 'active' && canWrite ? (
                <Button variant="secondary" icon={<Plus className="w-4 h-4" />} onClick={handleOpenEnroll}>
                  Enroll First Patient
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-5">ANC ID</th>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Gravida / Parity</th>
                  <th className="py-3 px-4">LMP → EDD</th>
                  <th className="py-3 px-4">{tab === 'active' ? 'Gestational Age' : 'Delivery Summary'}</th>
                  <th className="py-3 px-4">Risk / Status</th>
                  <th className="py-3 px-4">Visits</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleEnrollments.map((enr) => {
                  const pt = findPatient(enr.patientId);
                  const liveGa = calculateGestationalAgeWeeks(enr.lmpDate);
                  return (
                    <tr key={enr.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-5 font-mono text-xs font-semibold text-[#0F172A] whitespace-nowrap">
                        {enr.ancNumber}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-[#0F172A]">
                          {pt ? `${pt.firstName} ${pt.lastName}` : 'Patient Record'}
                        </p>
                        <p className="font-mono text-xs text-slate-500">{pt?.mrn ?? '—'}</p>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#0F172A] whitespace-nowrap">
                        G{enr.gravida} P{enr.parity}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                        <span>{enr.lmpDate}</span>
                        <span className="text-slate-400 mx-1.5">→</span>
                        <span className="font-semibold text-[#0F172A]">{enr.eddDate}</span>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {enr.status === 'active' ? (
                          <span className="font-mono font-semibold text-[#0F172A]">{liveGa} weeks</span>
                        ) : enr.deliveryOutcome ? (
                          <div>
                            <p className="font-medium text-[#0F172A]">{enr.deliveryOutcome.mode}</p>
                            <p className="font-mono text-slate-500">
                              {enr.deliveryOutcome.babyGender} · {enr.deliveryOutcome.birthWeightKg} kg · APGAR {enr.deliveryOutcome.apgarScore}
                            </p>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {enr.status === 'active' ? (
                          <StatusIndicator
                            compact
                            status={
                              enr.riskLevel === 'high'
                                ? 'suspended'
                                : enr.riskLevel === 'moderate'
                                ? 'expiring'
                                : 'active'
                            }
                            customLabel={`${enr.riskLevel} risk`}
                          />
                        ) : (
                          <StatusIndicator compact status="active" customLabel="Delivered" />
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-700">
                        {enr.visits.length}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={<History className="w-3.5 h-3.5" />}
                            onClick={() => setHistoryTarget(enr)}
                          >
                            History
                          </Button>
                          {enr.status === 'active' && canWrite ? (
                            <>
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={<ClipboardPlus className="w-3.5 h-3.5" />}
                                onClick={() => {
                                  setVisitDate(new Date().toISOString().slice(0, 10));
                                  setFundalHeightCm(Math.max(12, Math.min(40, liveGa)));
                                  setVisitTarget(enr);
                                }}
                              >
                                Log Visit
                              </Button>
                              <Button
                                size="sm"
                                variant="primary"
                                icon={<Baby className="w-3.5 h-3.5" />}
                                onClick={() => {
                                  setDeliveryDate(new Date().toISOString().slice(0, 16));
                                  setDeliveryTarget(enr);
                                }}
                              >
                                Delivery
                              </Button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Enroll ANC Modal */}
      <Modal
        open={enrollOpen}
        onClose={() => setEnrollOpen(false)}
        title="Enroll Patient in Antenatal Care"
        description={`Registers maternal tracking and auto-bills the ANC care package (${formatCurrency(enrollmentFee, activeData.currency)}).`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEnrollOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="anc-enroll-form">Confirm Enrollment</Button>
          </>
        }
      >
        <form id="anc-enroll-form" onSubmit={handleEnrollSubmit} className="space-y-4">
          <FormField label="Female patient" htmlFor="anc-patient" required>
            <select
              id="anc-patient"
              value={enrollPatientId}
              onChange={(e) => setEnrollPatientId(e.target.value)}
              className={inputClassName}
              required
            >
              {femalePatients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.firstName} {p.lastName} ({p.mrn}) · {p.bloodGroup}
                </option>
              ))}
            </select>
          </FormField>

          <div className="grid grid-cols-2 gap-4">
            <FormField label="Gravida (total pregnancies)" htmlFor="anc-gravida" required>
              <input
                id="anc-gravida"
                type="number"
                min={1}
                max={20}
                value={gravida}
                onChange={(e) => setGravida(Number(e.target.value))}
                className={`${inputClassName} font-mono tabular-nums`}
                required
              />
            </FormField>
            <FormField label="Parity (prior births)" htmlFor="anc-parity" required>
              <input
                id="anc-parity"
                type="number"
                min={0}
                max={20}
                value={parity}
                onChange={(e) => setParity(Number(e.target.value))}
                className={`${inputClassName} font-mono tabular-nums`}
                required
              />
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <FormField label="Last Menstrual Period (LMP)" htmlFor="anc-lmp" required>
              <input
                id="anc-lmp"
                type="date"
                value={lmpDate}
                onChange={(e) => setLmpDate(e.target.value)}
                className={`${inputClassName} font-mono`}
                required
              />
            </FormField>
            <FormField label="Risk classification" htmlFor="anc-risk" required>
              <select
                id="anc-risk"
                value={riskLevel}
                onChange={(e) => setRiskLevel(e.target.value as AncEnrollment['riskLevel'])}
                className={inputClassName}
              >
                <option value="low">Low risk</option>
                <option value="moderate">Moderate risk</option>
                <option value="high">High risk</option>
              </select>
            </FormField>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md flex flex-wrap items-center justify-between gap-4 text-xs">
            <div>
              <span className="text-slate-500 block">Auto-calculated EDD (LMP + 280 days)</span>
              <span className="font-mono font-bold text-sm text-[#0F172A]">{previewEdd || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Current Gestational Age</span>
              <span className="font-mono font-bold text-sm text-[#0F172A]">{previewGa} weeks</span>
            </div>
            <div className="text-right">
              <span className="text-slate-500 block">Enrollment Package</span>
              <span className="font-mono font-bold text-sm text-[#0F172A]">{formatCurrency(enrollmentFee, activeData.currency)}</span>
            </div>
          </div>
        </form>
      </Modal>

      {/* Log Visit Modal */}
      <Modal
        open={Boolean(visitTarget)}
        onClose={() => setVisitTarget(null)}
        title={`Log ANC Visit — ${visitTarget?.ancNumber ?? ''}`}
        description={
          visitTarget
            ? `${findPatient(visitTarget.patientId)?.firstName ?? ''} ${findPatient(visitTarget.patientId)?.lastName ?? ''} · Auto GA: ${calculateGestationalAgeWeeks(visitTarget.lmpDate, visitDate)} weeks`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setVisitTarget(null)}>Cancel</Button>
            <Button variant="primary" type="submit" form="anc-visit-form">Save Clinic Visit</Button>
          </>
        }
      >
        <form id="anc-visit-form" onSubmit={handleVisitSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Visit date" htmlFor="ancv-date" required>
              <input id="ancv-date" type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} className={`${inputClassName} font-mono`} required />
            </FormField>
            <FormField label="Blood pressure (mmHg)" htmlFor="ancv-bp" required>
              <input id="ancv-bp" type="text" value={bloodPressure} onChange={(e) => setBloodPressure(e.target.value)} placeholder="118/76" className={`${inputClassName} font-mono`} required />
            </FormField>
          </div>
          <div className="grid grid-cols-3 gap-3.5">
            <FormField label="Weight (kg)" htmlFor="ancv-wt" required>
              <input id="ancv-wt" type="number" step="0.1" value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value))} className={`${inputClassName} font-mono tabular-nums`} required />
            </FormField>
            <FormField label="Fundal height (cm)" htmlFor="ancv-fh" required>
              <input id="ancv-fh" type="number" step="0.5" value={fundalHeightCm} onChange={(e) => setFundalHeightCm(Number(e.target.value))} className={`${inputClassName} font-mono tabular-nums`} required />
            </FormField>
            <FormField label="Fetal HR (bpm)" htmlFor="ancv-fhr" required>
              <input id="ancv-fhr" type="number" value={fetalHeartRateBpm} onChange={(e) => setFetalHeartRateBpm(Number(e.target.value))} className={`${inputClassName} font-mono tabular-nums`} required />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Fetal presentation" htmlFor="ancv-pres" required>
              <select id="ancv-pres" value={presentation} onChange={(e) => setPresentation(e.target.value as FetalPresentation)} className={inputClassName}>
                {PRESENTATIONS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Urinalysis" htmlFor="ancv-ua" required>
              <input id="ancv-ua" type="text" value={urinalysis} onChange={(e) => setUrinalysis(e.target.value)} className={inputClassName} required />
            </FormField>
          </div>
          <FormField label="Clinical notes" htmlFor="ancv-notes">
            <textarea id="ancv-notes" rows={3} value={visitNotes} onChange={(e) => setVisitNotes(e.target.value)} placeholder="Fetal movements, edema, supplement adherence, next scan date..." className={inputClassName} />
          </FormField>
        </form>
      </Modal>

      {/* Record Delivery Outcome Modal */}
      <Modal
        open={Boolean(deliveryTarget)}
        onClose={() => setDeliveryTarget(null)}
        title={`Record Delivery Outcome — ${deliveryTarget?.ancNumber ?? ''}`}
        description={`Closes the active ANC enrollment and auto-posts ${formatCurrency(deliveryFee, activeData.currency)} to the patient invoice.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeliveryTarget(null)}>Cancel</Button>
            <Button variant="primary" type="submit" form="anc-delivery-form">Record Delivery &amp; Bill</Button>
          </>
        }
      >
        <form id="anc-delivery-form" onSubmit={handleDeliverySubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Delivery mode" htmlFor="del-mode" required>
              <select id="del-mode" value={deliveryMode} onChange={(e) => setDeliveryMode(e.target.value as DeliveryMode)} className={inputClassName}>
                {DELIVERY_MODES.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Date & time of birth" htmlFor="del-dt" required>
              <input id="del-dt" type="datetime-local" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} className={`${inputClassName} font-mono`} required />
            </FormField>
          </div>
          <div className="grid grid-cols-3 gap-3.5">
            <FormField label="Baby gender" htmlFor="del-gender" required>
              <select id="del-gender" value={babyGender} onChange={(e) => setBabyGender(e.target.value as 'Female' | 'Male')} className={inputClassName}>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
              </select>
            </FormField>
            <FormField label="Birth weight (kg)" htmlFor="del-wt" required>
              <input id="del-wt" type="number" step="0.05" min="0.5" max="6.5" value={birthWeightKg} onChange={(e) => setBirthWeightKg(Number(e.target.value))} className={`${inputClassName} font-mono tabular-nums`} required />
            </FormField>
            <FormField label="APGAR score" htmlFor="del-apgar" required>
              <input id="del-apgar" type="text" value={apgarScore} onChange={(e) => setApgarScore(e.target.value)} placeholder="9/10" className={`${inputClassName} font-mono`} required />
            </FormField>
          </div>
          <FormField label="Complications / notes (optional)" htmlFor="del-comp">
            <textarea id="del-comp" rows={2} value={complications} onChange={(e) => setComplications(e.target.value)} placeholder="Estimated blood loss, maternal condition, NICU referral if any..." className={inputClassName} />
          </FormField>
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-md flex items-center justify-between text-xs">
            <span className="text-slate-600">Auto-billed Maternity Package ({deliveryMode})</span>
            <span className="font-mono font-bold text-[#0F172A]">{formatCurrency(deliveryFee, activeData.currency)}</span>
          </div>
        </form>
      </Modal>

      {/* Visit History Modal */}
      <Modal
        open={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        size="lg"
        title={`Longitudinal ANC Chart — ${historyTarget?.ancNumber ?? ''}`}
        description={
          historyTarget
            ? `${findPatient(historyTarget.patientId)?.firstName ?? ''} ${findPatient(historyTarget.patientId)?.lastName ?? ''} · G${historyTarget.gravida} P${historyTarget.parity} · LMP ${historyTarget.lmpDate} · EDD ${historyTarget.eddDate}`
            : undefined
        }
        footer={<Button variant="secondary" onClick={() => setHistoryTarget(null)}>Close</Button>}
      >
        {historyTarget ? (
          <div className="space-y-4">
            {historyTarget.deliveryOutcome ? (
              <div className="p-4 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1">
                <p className="font-semibold text-sm flex items-center gap-1.5">
                  <Baby className="w-4 h-4 text-emerald-700" />
                  Delivery Outcome — {historyTarget.deliveryOutcome.mode}
                </p>
                <p className="font-mono">
                  {formatDate(historyTarget.deliveryOutcome.deliveredAt, true)} · {historyTarget.deliveryOutcome.babyGender} · {historyTarget.deliveryOutcome.birthWeightKg} kg · APGAR {historyTarget.deliveryOutcome.apgarScore}
                </p>
                <p>Attending Clinician: {historyTarget.deliveryOutcome.attendingClinician}</p>
                {historyTarget.deliveryOutcome.complications ? (
                  <p>Notes: {historyTarget.deliveryOutcome.complications}</p>
                ) : null}
              </div>
            ) : null}

            {historyTarget.visits.length === 0 ? (
              <EmptyState
                icon={<Stethoscope className="w-5 h-5" />}
                title="No clinic visits recorded yet"
                description="Log the patient's first antenatal assessment to start building her longitudinal record."
              />
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-md overflow-hidden">
                {historyTarget.visits.map((v) => (
                  <div key={v.id} className="p-4 bg-white space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#0F172A]">
                        {v.visitDate} · GA {v.gestationalAgeWeeks} weeks
                      </span>
                      <span className="text-slate-500">Logged by {v.recordedBy}</span>
                    </div>
                    <p className="font-mono text-slate-700">
                      BP {v.bloodPressure} mmHg · Wt {v.weightKg} kg · FH {v.fundalHeightCm} cm · FHR {v.fetalHeartRateBpm} bpm · {v.presentation}
                    </p>
                    <p className="text-slate-600"><strong>Urinalysis:</strong> {v.urinalysis}</p>
                    {v.notes ? <p className="text-slate-600">{v.notes}</p> : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
