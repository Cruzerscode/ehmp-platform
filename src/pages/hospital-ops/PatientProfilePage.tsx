import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Eye,
  FlaskConical,
  Lock,
  PackagePlus,
  Pill,
  Plus,
  Printer,
  Receipt,
  Send,
  Siren,
  Stethoscope,
  Syringe,
} from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { evaluateVitalsAlerts } from '../../services/clinicalSafety';
import { ROLE_LABELS } from '../../services/hospitalOpsStorage';
import { formatCurrency, formatDate, formatDateTime } from '../../services/formatters';
import {
  BillingInvoice,
  LabFlag,
  LabTestCatalogItem,
  LabTestOrder,
  PaymentMethod,
} from '../../types/hospitalOps';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FormField, inputClassName } from '../../components/ui/FormField';
import { Modal } from '../../components/ui/Modal';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { Tabs } from '../../components/ui/Tabs';
import { VitalsModal } from '../../components/hospital-ops/VitalsModal';
import { ReceiptPrintModal } from '../../components/hospital-ops/PrintableDocumentModal';

type ProfileTabId = 'timeline' | 'services' | 'clinical' | 'consumables' | 'labs' | 'billing';

function calculateAge(dobIso: string): string {
  const dob = new Date(`${dobIso}T00:00:00`);
  if (Number.isNaN(dob.getTime())) return '—';
  const diffMs = Date.now() - dob.getTime();
  const age = Math.floor(diffMs / (365.25 * 86400000));
  return age >= 0 && age < 130 ? `${age} yrs` : '—';
}

export function PatientProfilePage() {
  const {
    activeHospital,
    activeData,
    activeRole,
    activePatientProfileId,
    activePatientProfileTab,
    closePatientProfile,
    openClinicalForPatient,
    sendPatientToNurse,
    requestPatientServices,
    recordPatientConsumable,
    createPatientLabTest,
    verifyLabResult,
    collectInvoicePayment,
  } = useHospitalOps();

  const isLabScientist = activeRole === 'lab_scientist';
  const canRecordVitals = ['hospital_admin', 'doctor', 'nurse'].includes(activeRole);
  const canWriteClinical = ['hospital_admin', 'doctor'].includes(activeRole);
  const canRecordConsumables = ['hospital_admin', 'doctor', 'nurse', 'pharmacist', 'receptionist_cashier'].includes(activeRole);
  const canManageLabs = ['hospital_admin', 'doctor', 'lab_scientist'].includes(activeRole);
  const canCollectPayment = ['hospital_admin', 'receptionist_cashier'].includes(activeRole);
  const canRequestServices = !isLabScientist;
  const canViewInventory = (activeData?.inventoryVisibleRoles ?? ['hospital_admin']).includes(activeRole);

  const [tab, setTab] = useState<ProfileTabId>('timeline');
  const [vitalsOpen, setVitalsOpen] = useState(false);

  // Request Services State
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [serviceNote, setServiceNote] = useState('');
  const [serviceError, setServiceError] = useState<string | null>(null);

  // Consumables State
  const [conMedId, setConMedId] = useState('');
  const [conQty, setConQty] = useState('1');
  const [conNote, setConNote] = useState('');
  const [conError, setConError] = useState<string | null>(null);

  // Lab Test Form State
  const [labName, setLabName] = useState('');
  const [labDept, setLabDept] = useState<LabTestCatalogItem['department']>('Haematology');
  const [labPrice, setLabPrice] = useState('2500');
  const [labUnit, setLabUnit] = useState('result');
  const [labRef, setLabRef] = useState('Standard Ref');
  const [labResult, setLabResult] = useState('');
  const [labFlag, setLabFlag] = useState<LabFlag>('normal');
  const [labNotes, setLabNotes] = useState('');
  const [labError, setLabError] = useState<string | null>(null);
  const [verifyTarget, setVerifyTarget] = useState<LabTestOrder | null>(null);
  const [verifyVal, setVerifyVal] = useState('');
  const [verifyFlag, setVerifyFlag] = useState<LabFlag>('normal');
  const [verifyNote, setVerifyNote] = useState('');

  // In-Profile POS Payment State
  const [payTarget, setPayTarget] = useState<BillingInvoice | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('POS Card');
  const [payRef, setPayRef] = useState('');
  const [payError, setPayError] = useState('');
  const [receiptInvoiceId, setReceiptInvoiceId] = useState<string | null>(null);

  useEffect(() => {
    if (
      activePatientProfileTab &&
      ['timeline', 'services', 'clinical', 'consumables', 'labs', 'billing'].includes(activePatientProfileTab)
    ) {
      setTab(activePatientProfileTab as ProfileTabId);
    } else {
      setTab('timeline');
    }
  }, [activePatientProfileId, activePatientProfileTab]);

  const patient = useMemo(
    () => activeData?.patients.find((p) => p.id === activePatientProfileId) ?? null,
    [activeData, activePatientProfileId]
  );

  const patientAppointments = useMemo(
    () => (activeData?.appointments ?? []).filter((a) => a.patientId === patient?.id),
    [activeData, patient?.id]
  );
  const patientConsults = useMemo(
    () => (activeData?.consultations ?? []).filter((c) => c.patientId === patient?.id),
    [activeData, patient?.id]
  );
  const patientLabs = useMemo(
    () => (activeData?.labOrders ?? []).filter((l) => l.patientId === patient?.id),
    [activeData, patient?.id]
  );
  const patientRx = useMemo(
    () => (activeData?.prescriptions ?? []).filter((r) => r.patientId === patient?.id),
    [activeData, patient?.id]
  );
  const patientInvoices = useMemo(
    () => (activeData?.invoices ?? []).filter((i) => i.patientId === patient?.id),
    [activeData, patient?.id]
  );
  const patientServiceRequests = useMemo(
    () => (activeData?.serviceRequests ?? []).filter((s) => s.patientId === patient?.id),
    [activeData, patient?.id]
  );
  const patientConsumables = useMemo(
    () => (activeData?.consumableUsages ?? []).filter((u) => u.patientId === patient?.id),
    [activeData, patient?.id]
  );
  const patientEmergencies = useMemo(
    () => (activeData?.emergencyCases ?? []).filter((e) => e.patientId === patient?.id),
    [activeData, patient?.id]
  );

  const timelineEvents = useMemo(() => {
    if (!patient) return [];
    const currency = activeData?.currency || 'NGN';
    const items: Array<{
      id: string;
      timestamp: string;
      kind: 'service' | 'vitals' | 'consult' | 'emergency' | 'consumable' | 'lab' | 'rx' | 'payment';
      title: string;
      body: string;
      actor: string;
      amountLabel?: string;
    }> = [];

    patientServiceRequests.forEach((sr) => {
      items.push({
        id: `sr-${sr.id}`,
        timestamp: sr.requestedAt,
        kind: 'service',
        title: `Services Requested & Queued to Nurse`,
        body: `${sr.serviceNames.join(', ')}${sr.notes ? ` — ${sr.notes}` : ''}`,
        actor: `${sr.requestedBy} (${ROLE_LABELS[sr.requestedByRole]})`,
        amountLabel: formatCurrency(sr.totalNgn, currency),
      });
    });

    patient.vitalsHistory.forEach((v) => {
      items.push({
        id: `vit-${v.id}`,
        timestamp: v.recordedAt,
        kind: 'vitals',
        title: 'Triage Vitals Recorded',
        body: `BP ${v.bloodPressure} mmHg · Temp ${v.temperatureC}°C · Pulse ${v.pulseBpm} bpm · SpO2 ${v.spo2Percent}% · RR ${v.respiratoryRate}/min · Wt ${v.weightKg}kg${v.notes ? ` — ${v.notes}` : ''}`,
        actor: v.recordedBy,
      });
    });

    patientConsults.forEach((c) => {
      items.push({
        id: `con-${c.id}`,
        timestamp: c.createdAt,
        kind: 'consult',
        title: `Doctor's Note — ${c.diagnosisCode} ${c.diagnosisName}`,
        body: `Plan: ${c.plan} | Assessment: ${c.assessment}`,
        actor: c.doctorName,
      });
    });

    patientEmergencies.forEach((ec) => {
      items.push({
        id: `emg-${ec.id}`,
        timestamp: ec.loggedAt,
        kind: 'emergency',
        title: `Emergency Case ${ec.caseNumber} (Triage ${ec.triageLevel})`,
        body: `${ec.presentingComplaint}. Actions: ${ec.actionsTaken}${ec.consumablesUsed.length > 0 ? ` · Items: ${ec.consumablesUsed.map((c) => `${c.name} ×${c.quantity}`).join(', ')}` : ''}`,
        actor: `${ec.loggedBy} (${ROLE_LABELS[ec.loggedByRole]})`,
        amountLabel: formatCurrency(ec.totalCostNgn, currency),
      });
    });

    patientConsumables.forEach((u) => {
      items.push({
        id: `cu-${u.id}`,
        timestamp: u.usedAt,
        kind: 'consumable',
        title: `Consumable / Treatment Item Used`,
        body: `${u.name} × ${u.quantity}${u.notes ? ` — ${u.notes}` : ''}`,
        actor: `${u.recordedBy} (${ROLE_LABELS[u.recordedByRole]})`,
        amountLabel: formatCurrency(u.total, currency),
      });
    });

    patientLabs.forEach((l) => {
      items.push({
        id: `lab-${l.id}`,
        timestamp: l.completedAt || l.orderedAt,
        kind: 'lab',
        title: `Lab Test: ${l.testName} (${l.orderNumber})`,
        body: l.resultValue
          ? `Result: ${l.resultValue} ${l.unit} (${(l.flag ?? 'normal').toUpperCase()}) · Ref: ${l.referenceRange}${l.scientistNotes ? ` — ${l.scientistNotes}` : ''}`
          : `Status: ${l.status.replace(/_/g, ' ')}`,
        actor: l.verifiedBy || l.orderedByDoctorName,
        amountLabel: l.price > 0 ? formatCurrency(l.price, currency) : undefined,
      });
    });

    patientRx.forEach((rx) => {
      const rxTotal = rx.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
      items.push({
        id: `rx-${rx.id}`,
        timestamp: rx.issuedAt || rx.prescribedAt,
        kind: 'rx',
        title: `${rx.source === 'walk_in_pos' ? 'Walk-In Drug Order' : 'Prescription'} ${rx.rxNumber} (${rx.paymentStatus === 'paid' ? 'PAID' : 'UNPAID'})`,
        body: `${rx.items.map((i) => `${i.medicationName} ×${i.quantity}`).join(', ')} · Status: ${rx.status.replace(/_/g, ' ')}`,
        actor: rx.issuedBy || rx.prescribedByDoctorName,
        amountLabel: formatCurrency(rxTotal, currency),
      });
    });

    patientInvoices.forEach((inv) => {
      inv.payments.forEach((pay) => {
        items.push({
          id: `pay-${pay.id}`,
          timestamp: pay.paidAt,
          kind: 'payment',
          title: `POS Payment Received — Receipt #${pay.receiptNumber}`,
          body: `${pay.method} for ${inv.invoiceNumber}${pay.referenceNote ? ` (${pay.referenceNote})` : ''}`,
          actor: pay.collectedBy,
          amountLabel: formatCurrency(pay.amount, currency),
        });
      });
    });

    return items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [
    activeData?.currency,
    patient,
    patientServiceRequests,
    patientConsults,
    patientEmergencies,
    patientConsumables,
    patientLabs,
    patientRx,
    patientInvoices,
  ]);

  if (!activeHospital || !activeData || !patient) {
    return (
      <EmptyState
        icon={<ClipboardList className="w-5 h-5" />}
        title="No patient selected"
        description="Choose a patient from Patients & EHR, Appointments, or Global Search to open their full profile."
        action={
          <Button variant="primary" onClick={closePatientProfile}>
            Back to Patients
          </Button>
        }
      />
    );
  }

  const currency = activeData.currency;
  const activeServices = (activeData.services ?? []).filter((s) => s.active);
  const selectedServiceTotal = activeServices
    .filter((s) => selectedServiceIds.includes(s.id))
    .reduce((sum, s) => sum + s.priceNgn, 0);

  const initials = `${patient.firstName[0] ?? ''}${patient.lastName[0] ?? ''}`.toUpperCase() || 'PT';
  const latestVitals = patient.vitalsHistory[0];
  const vitalAlerts = evaluateVitalsAlerts(latestVitals);

  const hasActiveEmergency = patientEmergencies.some((e) => e.status === 'active');
  const isInConsult = patientAppointments.some((a) => a.status === 'in_consultation');
  const isQueuedNurse = patientAppointments.some((a) => a.status === 'queued_for_nurse');

  const statusBadge = hasActiveEmergency
    ? { label: 'Emergency', cls: 'bg-red-600 text-white' }
    : patient.admissionStatus === 'admitted'
    ? { label: 'Admitted', cls: 'bg-blue-700 text-white' }
    : isInConsult
    ? { label: 'In Consultation', cls: 'bg-indigo-600 text-white' }
    : isQueuedNurse
    ? { label: 'Queued with Nurse', cls: 'bg-amber-500 text-slate-950' }
    : { label: 'Outpatient', cls: 'bg-emerald-600 text-white' };

  const totalBilled = patientInvoices.reduce((s, i) => s + i.subtotal, 0);
  const totalPaid = patientInvoices.reduce((s, i) => s + i.totalPaid, 0);
  const totalBalance = patientInvoices.reduce((s, i) => s + i.balanceDue, 0);
  const receiptInvoice = patientInvoices.find((i) => i.id === receiptInvoiceId) ?? null;

  const toggleService = (id: string) => {
    setServiceError(null);
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleRequestServices = () => {
    setServiceError(null);
    if (selectedServiceIds.length === 0) {
      setServiceError('Select at least one service to request.');
      return;
    }
    const res = requestPatientServices({
      patientId: patient.id,
      serviceIds: selectedServiceIds,
      notes: serviceNote,
    });
    if (!res.ok) {
      setServiceError(res.error ?? 'Could not request services.');
      return;
    }
    setSelectedServiceIds([]);
    setServiceNote('');
    setTab('timeline');
  };

  const handleRecordConsumable = (e: React.FormEvent) => {
    e.preventDefault();
    setConError(null);
    if (!conMedId) {
      setConError('Choose an item from hospital inventory.');
      return;
    }
    const res = recordPatientConsumable({
      patientId: patient.id,
      medicationId: conMedId,
      quantity: Number(conQty) || 1,
      notes: conNote,
      source: 'patient_profile',
    });
    if (!res.ok) {
      setConError(res.error ?? 'Could not record consumable.');
      return;
    }
    setConQty('1');
    setConNote('');
    setConMedId('');
  };

  const handleAddLabTest = (e: React.FormEvent) => {
    e.preventDefault();
    setLabError(null);
    if (!labName.trim()) {
      setLabError('Enter the lab test name.');
      return;
    }
    const res = createPatientLabTest({
      patientId: patient.id,
      testName: labName,
      department: labDept,
      priceNgn: Number(labPrice) || 0,
      unit: labUnit,
      referenceRange: labRef,
      resultValue: labResult,
      flag: labFlag,
      scientistNotes: labNotes,
    });
    if (!res.ok) {
      setLabError(res.error ?? 'Could not log lab test.');
      return;
    }
    setLabName('');
    setLabResult('');
    setLabNotes('');
  };

  const handlePickLabService = (svcName: string, priceNgn: number) => {
    setLabName(svcName);
    setLabPrice(String(priceNgn));
    setLabDept(svcName.toLowerCase().includes('malaria') || svcName.toLowerCase().includes('widal') || svcName.toLowerCase().includes('urin') ? 'Microbiology' : svcName.toLowerCase().includes('sugar') ? 'Biochemistry' : 'Haematology');
  };

  const handleCollectPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const res = collectInvoicePayment(payTarget.id, {
      amount: Number(payAmount),
      method: payMethod,
      referenceNote: payRef.trim() || 'Patient Profile POS',
    });
    if (!res.ok) {
      setPayError(res.error ?? 'Payment failed.');
      return;
    }
    const id = payTarget.id;
    setPayTarget(null);
    setReceiptInvoiceId(id);
  };

  const eventIcon = (kind: (typeof timelineEvents)[number]['kind']) => {
    switch (kind) {
      case 'service':
        return <ClipboardList className="w-4 h-4 text-blue-700" />;
      case 'vitals':
        return <Activity className="w-4 h-4 text-amber-700" />;
      case 'consult':
        return <Stethoscope className="w-4 h-4 text-indigo-700" />;
      case 'emergency':
        return <Siren className="w-4 h-4 text-red-700" />;
      case 'consumable':
        return <Syringe className="w-4 h-4 text-teal-700" />;
      case 'lab':
        return <FlaskConical className="w-4 h-4 text-purple-700" />;
      case 'rx':
        return <Pill className="w-4 h-4 text-emerald-700" />;
      case 'payment':
        return <Receipt className="w-4 h-4 text-emerald-800" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Return Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={closePatientProfile}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0F172A] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Patients &amp; EHR
        </button>

        {isLabScientist ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-900">
            <Eye className="w-3.5 h-3.5" />
            Observe-Only Mode (Lab Scientist)
          </span>
        ) : null}
      </div>

      {/* Facebook-Style Profile Header Banner */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Cover Banner */}
        <div className="relative h-28 sm:h-36 multiv8x-obsidian-hero px-6 py-4 flex items-start justify-between overflow-hidden">
          <div className="absolute inset-0 multiv8x-grid-pattern opacity-60 pointer-events-none" aria-hidden="true" />
          <div className="relative z-10">
            <p className="text-[11px] uppercase tracking-widest font-semibold text-slate-300/90">
              {activeHospital.branding.displayName || activeHospital.name} · Patient Profile
            </p>
            <p className="font-mono text-xs text-slate-300 mt-0.5">{patient.mrn}</p>
          </div>
          <span className={`relative z-10 px-3 py-1 rounded-md text-xs font-bold tracking-wide shadow-sm ${statusBadge.cls}`}>
            {statusBadge.label}
          </span>
        </div>

        {/* Avatar + Core Identity + Quick Actions */}
        <div className="px-6 pb-5 pt-0 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4 -mt-10 sm:-mt-12">
            <div className="relative z-10 w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-white p-1 shadow-md border border-slate-200 shrink-0">
              <div className="w-full h-full rounded-lg bg-[#14171D] text-white font-display font-bold text-2xl sm:text-3xl flex items-center justify-center">
                {initials}
              </div>
            </div>
            <div className="pb-1 space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] leading-tight">
                  {patient.firstName} {patient.lastName}
                </h1>
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700">
                  {patient.insuranceProvider}
                </span>
              </div>
              <p className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="font-mono font-semibold text-slate-800">{patient.mrn}</span>
                <span>· {calculateAge(patient.dateOfBirth)}</span>
                <span>· {patient.gender}</span>
                <span className="font-mono">· {patient.bloodGroup} / {patient.genotype}</span>
                <span className="font-mono">· {patient.phone}</span>
              </p>
              {patient.allergies.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {patient.allergies.map((alg) => (
                    <span
                      key={alg}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 border border-red-200 text-[11px] font-semibold text-red-800"
                    >
                      <AlertTriangle className="w-3 h-3" />
                      Allergy: {alg}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 pb-1">
            {canRequestServices ? (
              <Button
                size="sm"
                variant="secondary"
                icon={<Send className="w-3.5 h-3.5" />}
                onClick={() => sendPatientToNurse(patient.id)}
              >
                Send to Nurse
              </Button>
            ) : null}
            {canRecordVitals ? (
              <Button
                size="sm"
                variant="secondary"
                icon={<Activity className="w-3.5 h-3.5" />}
                onClick={() => setVitalsOpen(true)}
              >
                Record Vitals
              </Button>
            ) : null}
            {canWriteClinical ? (
              <Button
                size="sm"
                variant="primary"
                icon={<Stethoscope className="w-3.5 h-3.5" />}
                onClick={() => openClinicalForPatient(patient.id)}
              >
                Open Consultation
              </Button>
            ) : null}
          </div>
        </div>

        {/* Summary Strip */}
        <div className="border-t border-slate-200 bg-slate-50/60 px-6 py-3 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          <div>
            <p className="text-slate-500">Latest Vitals</p>
            <p className="font-mono font-semibold text-[#0F172A] mt-0.5">
              {latestVitals ? `${latestVitals.bloodPressure} · ${latestVitals.temperatureC}°C · ${latestVitals.spo2Percent}%` : 'Not recorded'}
            </p>
            {vitalAlerts.length > 0 ? (
              <p className="text-[11px] text-amber-700 font-semibold mt-0.5">{vitalAlerts[0].label}</p>
            ) : null}
          </div>
          <div>
            <p className="text-slate-500">Total Billed</p>
            <p className="font-mono font-semibold text-[#0F172A] mt-0.5">
              {formatCurrency(totalBilled, currency)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Total Paid</p>
            <p className="font-mono font-semibold text-emerald-700 mt-0.5">
              {formatCurrency(totalPaid, currency)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Balance Due</p>
            <p className={`font-mono font-semibold mt-0.5 ${totalBalance > 0 ? 'text-red-700' : 'text-[#0F172A]'}`}>
              {formatCurrency(totalBalance, currency)}
            </p>
          </div>
        </div>

        {/* Tabs */}
        <div className="border-t border-slate-200 px-5 pt-2">
          <Tabs
            activeId={tab}
            onChange={setTab}
            items={[
              { id: 'timeline', label: 'Timeline & Feed', count: timelineEvents.length },
              { id: 'services', label: 'Request Services', count: activeServices.length },
              { id: 'clinical', label: "Doctor's Notes & Vitals", count: patientConsults.length + patient.vitalsHistory.length },
              { id: 'consumables', label: 'Consumables Used', count: patientConsumables.length },
              { id: 'labs', label: 'Lab Tests', count: patientLabs.length },
              { id: 'billing', label: 'POS & Billing', count: patientInvoices.length },
            ]}
          />
        </div>
      </div>

      {/* Observe-Only Mode Notice for Lab Scientist */}
      {isLabScientist && tab !== 'labs' ? (
        <div className="px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            <strong>Observe-Only Mode (Lab Scientist):</strong> You can view this patient&apos;s timeline, billed prices (₦), clinical notes, and consumables read-only. Switch to the <strong>Lab Tests</strong> tab to log or verify diagnostic tests.
          </span>
        </div>
      ) : null}

      {/* TAB 1: TIMELINE & CLINICAL FEED */}
      {tab === 'timeline' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold font-display text-[#0F172A]">
                Chronological Activity Feed
              </h2>
              <p className="text-xs text-slate-500">
                Every service requested, vital check, consultation, emergency intervention, consumable used, lab result, prescription, and POS payment.
              </p>
            </div>
          </div>

          {timelineEvents.length === 0 ? (
            <EmptyState
              icon={<ClipboardList className="w-5 h-5" />}
              title="No activity recorded for this patient yet"
              description="Request a service, send to the nurse queue, record vitals, or log a lab test to populate this timeline."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {timelineEvents.map((ev) => (
                <div key={ev.id} className="px-6 py-4 flex items-start gap-4 hover:bg-slate-50/50">
                  <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                    {eventIcon(ev.kind)}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#0F172A]">{ev.title}</p>
                      <div className="flex items-center gap-2">
                        {ev.amountLabel ? (
                          <span className="font-mono text-xs font-semibold text-[#0F172A] bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                            {ev.amountLabel}
                          </span>
                        ) : null}
                        <span className="font-mono text-[11px] text-slate-500">
                          {formatDateTime(ev.timestamp)}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{ev.body}</p>
                    <p className="text-[11px] text-slate-500">By {ev.actor}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* TAB 2: REQUEST SERVICES / CHECK-UP & QUEUE TO NURSE */}
      {tab === 'services' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold font-display text-[#0F172A]">
                Request Services / Check-Up &amp; Queue to Nurse
              </h2>
              <p className="text-xs text-slate-500">
                Select hospital services with transparent Naira (₦) pricing. Submitting bills the patient and places them in the Nurse Triage Queue.
              </p>
            </div>
            {selectedServiceIds.length > 0 ? (
              <span className="font-mono text-sm font-bold text-[#0F172A]">
                Selected Total: {formatCurrency(selectedServiceTotal, currency)}
              </span>
            ) : null}
          </div>

          <div className="p-6 space-y-5">
            {activeServices.length === 0 ? (
              <EmptyState
                icon={<ClipboardList className="w-5 h-5" />}
                title="No active services in catalog"
                description="Ask the Hospital Admin to configure active hospital services in Catalog & Prices."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeServices.map((svc) => {
                  const checked = selectedServiceIds.includes(svc.id);
                  return (
                    <label
                      key={svc.id}
                      className={`p-3.5 rounded-lg border flex items-start justify-between gap-3 transition-colors ${
                        !canRequestServices
                          ? 'bg-slate-50 border-slate-200 opacity-75 cursor-not-allowed'
                          : checked
                          ? 'bg-blue-50/70 border-[#1D4ED8] cursor-pointer'
                          : 'bg-white border-slate-200 hover:bg-slate-50 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          disabled={!canRequestServices}
                          checked={checked}
                          onChange={() => toggleService(svc.id)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
                        />
                        <div>
                          <p className="text-sm font-medium text-[#0F172A]">{svc.name}</p>
                          <p className="text-xs text-slate-500">
                            {svc.category} · Dept: <span className="capitalize">{svc.targetDepartment}</span>
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-semibold text-[#0F172A] tabular-nums shrink-0">
                        {formatCurrency(svc.priceNgn, 'NGN')}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            {canRequestServices ? (
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <FormField label="Notes for Nurse / Triage Desk (optional)" htmlFor="srv-note">
                  <input
                    id="srv-note"
                    type="text"
                    value={serviceNote}
                    onChange={(e) => setServiceNote(e.target.value)}
                    placeholder="e.g. Patient complains of fever and headache since yesterday"
                    className={inputClassName}
                  />
                </FormField>
                {serviceError ? (
                  <p className="text-xs text-red-700">{serviceError}</p>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-600">
                    Total to add to patient bill:{' '}
                    <strong className="font-mono text-[#0F172A]">
                      {formatCurrency(selectedServiceTotal, currency)}
                    </strong>
                  </p>
                  <Button
                    variant="primary"
                    icon={<Send className="w-4 h-4" />}
                    disabled={selectedServiceIds.length === 0}
                    onClick={handleRequestServices}
                  >
                    Request Service &amp; Send to Nurse Queue
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* TAB 3: DOCTOR'S NOTES & VITALS */}
      {tab === 'clinical' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Vitals Column */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold font-display text-[#0F172A]">Triage Vitals History</h2>
              {canRecordVitals ? (
                <Button size="sm" variant="secondary" icon={<Activity className="w-3.5 h-3.5" />} onClick={() => setVitalsOpen(true)}>
                  Record Vitals
                </Button>
              ) : null}
            </div>
            <div className="divide-y divide-slate-100">
              {patient.vitalsHistory.length === 0 ? (
                <p className="p-6 text-xs text-slate-500 text-center">No vitals recorded yet.</p>
              ) : (
                patient.vitalsHistory.map((v) => (
                  <div key={v.id} className="p-4 space-y-1 text-xs">
                    <div className="flex justify-between text-slate-500">
                      <span>{v.recordedBy}</span>
                      <span className="font-mono">{formatDateTime(v.recordedAt)}</span>
                    </div>
                    <p className="font-mono text-[#0F172A]">
                      BP {v.bloodPressure} · Temp {v.temperatureC}°C · HR {v.pulseBpm} · SpO2 {v.spo2Percent}% · RR {v.respiratoryRate} · Wt {v.weightKg}kg
                    </p>
                    {v.notes ? <p className="text-slate-600">{v.notes}</p> : null}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* SOAP Consultations Column */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold font-display text-[#0F172A]">Doctor&apos;s SOAP Notes</h2>
              {canWriteClinical ? (
                <Button size="sm" variant="primary" icon={<Stethoscope className="w-3.5 h-3.5" />} onClick={() => openClinicalForPatient(patient.id)}>
                  Write SOAP Note
                </Button>
              ) : null}
            </div>
            <div className="divide-y divide-slate-100">
              {patientConsults.length === 0 ? (
                <p className="p-6 text-xs text-slate-500 text-center">No consultations recorded yet.</p>
              ) : (
                patientConsults.map((c) => (
                  <div key={c.id} className="p-4 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm text-[#0F172A]">
                        {c.diagnosisCode} — {c.diagnosisName}
                      </span>
                      <span className="font-mono text-slate-500">{formatDate(c.createdAt, true)}</span>
                    </div>
                    <p className="text-slate-700"><strong>S:</strong> {c.subjective}</p>
                    <p className="text-slate-700"><strong>O:</strong> {c.objective}</p>
                    <p className="text-slate-700"><strong>A:</strong> {c.assessment}</p>
                    <p className="text-slate-700"><strong>P:</strong> {c.plan}</p>
                    <p className="text-slate-400">Clinician: {c.doctorName}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 4: CONSUMABLES & TREATMENT ITEMS USED */}
      {tab === 'consumables' ? (
        <div className="space-y-6">
          {canRecordConsumables ? (
            <form onSubmit={handleRecordConsumable} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold font-display text-[#0F172A]">
                  Record Consumables &amp; Treatment Items Used
                </h2>
                <span className="text-xs text-slate-500">Auto-deducts stock &amp; appends ₦ price to bill</span>
              </div>
              {!canViewInventory ? (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
                  Inventory visibility restricted by Hospital Administrator.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-5">
                    <FormField label="Inventory Item" htmlFor="con-med" required>
                      <select
                        id="con-med"
                        value={conMedId}
                        onChange={(e) => setConMedId(e.target.value)}
                        className={inputClassName}
                      >
                        <option value="">Select drug or consumable...</option>
                        {activeData.medications.map((m) => (
                          <option key={m.id} value={m.id} disabled={m.stockQuantity <= 0}>
                            {m.name} {m.strength} — {formatCurrency(m.unitPrice, currency)} ({m.stockQuantity} in stock)
                          </option>
                        ))}
                      </select>
                    </FormField>
                  </div>
                  <div className="md:col-span-2">
                    <FormField label="Quantity" htmlFor="con-qty" required>
                      <input
                        id="con-qty"
                        type="number"
                        min={1}
                        value={conQty}
                        onChange={(e) => setConQty(e.target.value)}
                        className={`${inputClassName} font-mono tabular-nums`}
                      />
                    </FormField>
                  </div>
                  <div className="md:col-span-3">
                    <FormField label="Clinical Note (optional)" htmlFor="con-note">
                      <input
                        id="con-note"
                        type="text"
                        value={conNote}
                        onChange={(e) => setConNote(e.target.value)}
                        placeholder="e.g. IV line setup"
                        className={inputClassName}
                      />
                    </FormField>
                  </div>
                  <div className="md:col-span-2">
                    <Button type="submit" variant="primary" className="w-full justify-center" icon={<PackagePlus className="w-4 h-4" />}>
                      Record
                    </Button>
                  </div>
                </div>
              )}
              {conError ? <p className="text-xs text-red-700">{conError}</p> : null}
            </form>
          ) : null}

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold font-display text-[#0F172A]">Recorded Items Log</h3>
              <span className="font-mono text-xs text-slate-600">
                Total: {formatCurrency(patientConsumables.reduce((s, u) => s + u.total, 0), currency)}
              </span>
            </div>
            {patientConsumables.length === 0 ? (
              <EmptyState
                icon={<Syringe className="w-5 h-5" />}
                title="No consumables recorded yet"
                description="Consumables and treatment items used during triage, consultation, or emergency care will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                      <th className="py-3 px-5">Item</th>
                      <th className="py-3 px-3">Source</th>
                      <th className="py-3 px-3">Recorded By</th>
                      <th className="py-3 px-3 text-right">Qty</th>
                      <th className="py-3 px-5 text-right">Charge</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {patientConsumables.map((u) => (
                      <tr key={u.id}>
                        <td className="py-3 px-5">
                          <p className="font-medium text-sm text-[#0F172A]">{u.name}</p>
                          <p className="text-slate-500">{u.sku}{u.notes ? ` · ${u.notes}` : ''}</p>
                        </td>
                        <td className="py-3 px-3 capitalize text-slate-600">{u.source.replace(/_/g, ' ')}</td>
                        <td className="py-3 px-3 text-slate-600">
                          <p>{u.recordedBy}</p>
                          <p className="text-slate-400 font-mono">{formatDateTime(u.usedAt)}</p>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">{u.quantity}</td>
                        <td className="py-3 px-5 text-right font-mono font-semibold tabular-nums text-[#0F172A]">
                          {formatCurrency(u.total, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 5: LAB TESTS & DIAGNOSTICS */}
      {tab === 'labs' ? (
        <div className="space-y-6">
          {canManageLabs ? (
            <form onSubmit={handleAddLabTest} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold font-display text-[#0F172A]">
                    Add / Log Lab Test Done for {patient.firstName}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Leave Result blank to queue as pending sample, or enter the result now to log and verify immediately.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeServices
                    .filter((s) => s.category === 'Laboratory')
                    .slice(0, 5)
                    .map((svc) => (
                      <button
                        key={svc.id}
                        type="button"
                        onClick={() => handlePickLabService(svc.name, svc.priceNgn)}
                        className="text-[11px] px-2 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700"
                      >
                        {svc.name.replace(' Test', '')} · {formatCurrency(svc.priceNgn, 'NGN')}
                      </button>
                    ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <FormField label="Lab Test Name" htmlFor="p-lab-name" required>
                    <input
                      id="p-lab-name"
                      type="text"
                      value={labName}
                      onChange={(e) => setLabName(e.target.value)}
                      placeholder="Malaria Parasite (MP) Test"
                      className={inputClassName}
                    />
                  </FormField>
                </div>
                <FormField label="Department" htmlFor="p-lab-dept">
                  <select
                    id="p-lab-dept"
                    value={labDept}
                    onChange={(e) => setLabDept(e.target.value as LabTestCatalogItem['department'])}
                    className={inputClassName}
                  >
                    <option value="Haematology">Haematology</option>
                    <option value="Microbiology">Microbiology</option>
                    <option value="Biochemistry">Biochemistry</option>
                    <option value="Immunology">Immunology</option>
                  </select>
                </FormField>
                <FormField label="Price (₦)" htmlFor="p-lab-price">
                  <input
                    id="p-lab-price"
                    type="number"
                    min={0}
                    value={labPrice}
                    onChange={(e) => setLabPrice(e.target.value)}
                    className={`${inputClassName} font-mono tabular-nums`}
                  />
                </FormField>
                <FormField label="Result Value (optional)" htmlFor="p-lab-res">
                  <input
                    id="p-lab-res"
                    type="text"
                    value={labResult}
                    onChange={(e) => setLabResult(e.target.value)}
                    placeholder="e.g. Negative / 12.4"
                    className={inputClassName}
                  />
                </FormField>
                <FormField label="Unit" htmlFor="p-lab-unit">
                  <input id="p-lab-unit" type="text" value={labUnit} onChange={(e) => setLabUnit(e.target.value)} className={inputClassName} />
                </FormField>
                <FormField label="Reference Range" htmlFor="p-lab-ref">
                  <input id="p-lab-ref" type="text" value={labRef} onChange={(e) => setLabRef(e.target.value)} className={inputClassName} />
                </FormField>
                <FormField label="Flag" htmlFor="p-lab-flag">
                  <select id="p-lab-flag" value={labFlag} onChange={(e) => setLabFlag(e.target.value as LabFlag)} className={inputClassName}>
                    <option value="normal">Normal</option>
                    <option value="abnormal">Abnormal</option>
                    <option value="critical">Critical</option>
                  </select>
                </FormField>
                <div className="sm:col-span-2 lg:col-span-3">
                  <FormField label="Scientist Notes" htmlFor="p-lab-note">
                    <input id="p-lab-note" type="text" value={labNotes} onChange={(e) => setLabNotes(e.target.value)} className={inputClassName} />
                  </FormField>
                </div>
                <div className="flex items-end">
                  <Button type="submit" variant="primary" className="w-full justify-center" icon={<Plus className="w-4 h-4" />}>
                    Log Lab Test
                  </Button>
                </div>
              </div>
              {labError ? <p className="text-xs text-red-700">{labError}</p> : null}
            </form>
          ) : null}

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold font-display text-[#0F172A]">Lab Orders &amp; Verified Results</h3>
            </div>
            {patientLabs.length === 0 ? (
              <EmptyState
                icon={<FlaskConical className="w-5 h-5" />}
                title="No lab tests recorded"
                description="Diagnostic tests ordered by physicians or logged by Lab Scientists appear here."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {patientLabs.map((l) => (
                  <div key={l.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1 text-xs">
                      <p className="text-sm font-semibold text-[#0F172A]">
                        {l.testName} <span className="font-mono text-xs text-slate-500">({l.orderNumber})</span>
                      </p>
                      <p className="text-slate-500">
                        {l.department} · Ordered {formatDateTime(l.orderedAt)} · {formatCurrency(l.price, currency)}
                      </p>
                      {l.resultValue ? (
                        <p className="font-mono text-[#0F172A]">
                          Result: <strong>{l.resultValue} {l.unit}</strong> ({(l.flag ?? 'normal').toUpperCase()}) · Ref: {l.referenceRange}
                        </p>
                      ) : null}
                      {l.scientistNotes ? <p className="text-slate-600">{l.scientistNotes}</p> : null}
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <StatusIndicator
                        status={l.status === 'completed' ? 'active' : 'pending'}
                        customLabel={l.status.replace(/_/g, ' ')}
                        compact
                      />
                      {l.status !== 'completed' && (activeRole === 'lab_scientist' || activeRole === 'hospital_admin') ? (
                        <Button
                          size="sm"
                          variant="primary"
                          icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                          onClick={() => {
                            setVerifyTarget(l);
                            setVerifyVal('');
                            setVerifyFlag('normal');
                            setVerifyNote('');
                          }}
                        >
                          Enter Result
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 6: PATIENT POS & BILLING LEDGER */}
      {tab === 'billing' ? (
        <div className="space-y-5">
          {patientInvoices.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg">
              <EmptyState
                icon={<Receipt className="w-5 h-5" />}
                title="No invoices billed yet"
                description="Services requested, consumables used, lab tests, and prescriptions automatically build this patient's itemized ledger."
              />
            </div>
          ) : (
            patientInvoices.map((inv) => (
              <div key={inv.id} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-4 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-sm font-bold text-[#0F172A]">{inv.invoiceNumber}</p>
                    <p className="text-xs text-slate-500">
                      {inv.insuranceProvider} · Created {formatDateTime(inv.createdAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <StatusIndicator
                      status={inv.status === 'paid' ? 'active' : inv.status === 'partially_paid' ? 'expiring' : 'past_due'}
                      customLabel={inv.status.replace(/_/g, ' ')}
                      compact
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<Printer className="w-3.5 h-3.5" />}
                      onClick={() => setReceiptInvoiceId(inv.id)}
                    >
                      Print Receipt
                    </Button>
                    {canCollectPayment && inv.balanceDue > 0 ? (
                      <Button
                        size="sm"
                        variant="primary"
                        icon={<CreditCard className="w-3.5 h-3.5" />}
                        onClick={() => {
                          setPayTarget(inv);
                          setPayAmount(String(inv.balanceDue));
                          setPayMethod('POS Card');
                          setPayRef('');
                          setPayError('');
                        }}
                      >
                        Process Payment
                      </Button>
                    ) : null}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 px-5">Category</th>
                        <th className="py-2.5 px-3">Item / Service</th>
                        <th className="py-2.5 px-3 text-right">Qty</th>
                        <th className="py-2.5 px-3 text-right">Unit (₦)</th>
                        <th className="py-2.5 px-5 text-right">Total (₦)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {inv.items.map((it) => (
                        <tr key={it.id}>
                          <td className="py-2.5 px-5 text-slate-600">{it.category}</td>
                          <td className="py-2.5 px-3 font-medium text-[#0F172A]">{it.description}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{it.quantity}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatCurrency(it.unitPrice, currency)}</td>
                          <td className="py-2.5 px-5 text-right font-mono font-semibold tabular-nums text-[#0F172A]">{formatCurrency(it.total, currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-end gap-6 text-xs">
                  <span>Subtotal: <strong className="font-mono text-[#0F172A]">{formatCurrency(inv.subtotal, currency)}</strong></span>
                  <span>Paid: <strong className="font-mono text-emerald-700">{formatCurrency(inv.totalPaid, currency)}</strong></span>
                  <span>Balance Due: <strong className={`font-mono ${inv.balanceDue > 0 ? 'text-red-700' : 'text-[#0F172A]'}`}>{formatCurrency(inv.balanceDue, currency)}</strong></span>
                </div>
              </div>
            ))
          )}
        </div>
      ) : null}

      {/* Vitals Modal */}
      <VitalsModal open={vitalsOpen} onClose={() => setVitalsOpen(false)} patient={patient} />

      {/* Verify Lab Result Modal */}
      <Modal
        open={Boolean(verifyTarget)}
        onClose={() => setVerifyTarget(null)}
        size="sm"
        title="Verify Lab Result"
        description={verifyTarget ? `${verifyTarget.testName} (${verifyTarget.orderNumber})` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setVerifyTarget(null)}>Cancel</Button>
            <Button
              variant="primary"
              onClick={() => {
                if (!verifyTarget || !verifyVal.trim()) return;
                verifyLabResult(verifyTarget.id, {
                  resultValue: verifyVal.trim(),
                  flag: verifyFlag,
                  scientistNotes: verifyNote.trim(),
                });
                setVerifyTarget(null);
              }}
            >
              Verify &amp; Save
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <FormField label="Result Value" htmlFor="vf-val" required>
            <input id="vf-val" type="text" value={verifyVal} onChange={(e) => setVerifyVal(e.target.value)} className={inputClassName} />
          </FormField>
          <FormField label="Flag" htmlFor="vf-flag">
            <select id="vf-flag" value={verifyFlag} onChange={(e) => setVerifyFlag(e.target.value as LabFlag)} className={inputClassName}>
              <option value="normal">Normal</option>
              <option value="abnormal">Abnormal</option>
              <option value="critical">Critical</option>
            </select>
          </FormField>
          <FormField label="Scientist Notes" htmlFor="vf-note">
            <textarea id="vf-note" rows={2} value={verifyNote} onChange={(e) => setVerifyNote(e.target.value)} className={inputClassName} />
          </FormField>
        </div>
      </Modal>

      {/* In-Profile POS Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        size="sm"
        title="Process Patient Payment"
        description={
          payTarget
            ? `${payTarget.invoiceNumber} · Balance: ${formatCurrency(payTarget.balanceDue, currency)} · Auto-logs to POS Shift Log`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button variant="primary" onClick={handleCollectPayment}>Record Payment &amp; Print</Button>
          </>
        }
      >
        <form onSubmit={handleCollectPayment} className="space-y-3.5">
          {payError ? <p className="text-xs text-red-700">{payError}</p> : null}
          <FormField label={`Amount (${currency})`} htmlFor="pp-amt" required>
            <input
              id="pp-amt"
              type="number"
              min={1}
              max={payTarget?.balanceDue ?? undefined}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className={`${inputClassName} font-mono tabular-nums`}
            />
          </FormField>
          <FormField label="Payment Method" htmlFor="pp-meth" required>
            <select
              id="pp-meth"
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
              className={inputClassName}
            >
              <option value="Cash">Cash</option>
              <option value="POS Card">POS Card</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="HMO Coverage">HMO Coverage</option>
            </select>
          </FormField>
          <FormField label="Reference Note" htmlFor="pp-ref">
            <input id="pp-ref" type="text" value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="POS slip or transfer ref" className={inputClassName} />
          </FormField>
        </form>
      </Modal>

      {/* Receipt Print Modal */}
      <ReceiptPrintModal
        open={Boolean(receiptInvoice)}
        onClose={() => setReceiptInvoiceId(null)}
        hospital={activeHospital}
        invoice={receiptInvoice}
        patient={patient}
        currency={currency}
      />
    </div>
  );
}
