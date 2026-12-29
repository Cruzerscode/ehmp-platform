import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Lock, Plus, Send, ShieldAlert, Trash2, Users } from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import {
  checkDrugAllergyConflicts,
  evaluateVitalsAlerts,
  ROLE_PERMISSIONS,
} from '../../services/clinicalSafety';
import { LAB_TEST_CATALOG, RADIOLOGY_CATALOG, scalePrice } from '../../services/hospitalOpsStorage';
import { formatCurrency, formatDate } from '../../services/formatters';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FormField, inputClassName } from '../../components/ui/FormField';
import { PageHeader } from '../../components/ui/PageHeader';

interface RxDraftRow {
  id: string;
  medicationId: string;
  dosage: string;
  frequency: string;
  durationDays: number;
  quantity: number;
  instructions: string;
}

export function HospitalClinicalPage() {
  const {
    activeData,
    activeRole,
    preselectedPatientId,
    preselectedAppointmentId,
    submitConsultation,
    setActivePage,
  } = useHospitalOps();
  const perms = ROLE_PERMISSIONS[activeRole];

  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [linkedAppointmentId, setLinkedAppointmentId] = useState<string | undefined>(undefined);

  const [subjective, setSubjective] = useState('');
  const [objective, setObjective] = useState('');
  const [assessment, setAssessment] = useState('');
  const [diagnosisCode, setDiagnosisCode] = useState('');
  const [diagnosisName, setDiagnosisName] = useState('');
  const [plan, setPlan] = useState('');
  const [selectedLabs, setSelectedLabs] = useState<string[]>([]);
  const [selectedRadiology, setSelectedRadiology] = useState<string[]>([]);
  const [rxRows, setRxRows] = useState<RxDraftRow[]>([]);
  const [rxNotes, setRxNotes] = useState('');
  const [allergyOverrideConfirmed, setAllergyOverrideConfirmed] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!activeData) return;
    if (preselectedPatientId) {
      setSelectedPatientId(preselectedPatientId);
      setLinkedAppointmentId(preselectedAppointmentId ?? undefined);
    } else if (!selectedPatientId) {
      const queued = activeData.appointments.find((a) => a.status === 'in_consultation' || a.status === 'triage_done');
      setSelectedPatientId(queued?.patientId ?? activeData.patients[0]?.id ?? '');
      setLinkedAppointmentId(queued?.id);
    }
  }, [activeData, preselectedPatientId, preselectedAppointmentId, selectedPatientId]);

  const patient = useMemo(
    () => activeData?.patients.find((p) => p.id === selectedPatientId) ?? null,
    [activeData, selectedPatientId]
  );

  const patientConsults = useMemo(
    () => activeData?.consultations.filter((c) => c.patientId === selectedPatientId) ?? [],
    [activeData, selectedPatientId]
  );

  const allergyConflicts = useMemo(() => {
    if (!activeData || !patient || patient.allergies.length === 0) return [];
    const results = rxRows.flatMap((row) => {
      const med = activeData.medications.find((m) => m.id === row.medicationId);
      return checkDrugAllergyConflicts(patient.allergies, med);
    });
    return results;
  }, [activeData, patient, rxRows]);

  const criticalLabs = useMemo(
    () => activeData?.labOrders.filter((l) => l.flag === 'critical') ?? [],
    [activeData]
  );

  if (!activeData) return null;

  const latestVitals = patient?.vitalsHistory[0] ?? null;
  const vitalsAlerts = evaluateVitalsAlerts(latestVitals);

  const toggleLab = (code: string) => {
    setSelectedLabs((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const toggleRadiology = (code: string) => {
    setSelectedRadiology((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const addRxRow = () => {
    const firstMed = activeData.medications[0];
    if (!firstMed) return;
    setRxRows((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        medicationId: firstMed.id,
        dosage: '1 tablet',
        frequency: 'Twice daily',
        durationDays: 5,
        quantity: 10,
        instructions: 'Take after meals.',
      },
    ]);
  };

  const updateRxRow = (id: string, updates: Partial<RxDraftRow>) => {
    setRxRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...updates } : r)));
    setAllergyOverrideConfirmed(false);
  };

  const removeRxRow = (id: string) => {
    setRxRows((prev) => prev.filter((r) => r.id !== id));
    setAllergyOverrideConfirmed(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!perms.canWriteClinical) {
      setError('Only physicians and hospital administrators can sign SOAP notes and submit prescriptions.');
      return;
    }
    if (!patient) {
      setError('Select a patient first.');
      return;
    }
    if (!subjective.trim() || !diagnosisName.trim() || !plan.trim()) {
      setError('Subjective findings, primary diagnosis name, and treatment plan are required.');
      return;
    }
    if (allergyConflicts.length > 0 && !allergyOverrideConfirmed) {
      setError('Drug-allergy conflict detected. Remove the flagged medication or explicitly confirm clinical override.');
      return;
    }
    setError('');
    submitConsultation({
      patientId: patient.id,
      appointmentId: linkedAppointmentId,
      subjective: subjective.trim(),
      objective: objective.trim() || (latestVitals ? `BP ${latestVitals.bloodPressure}, Temp ${latestVitals.temperatureC}°C, HR ${latestVitals.pulseBpm} bpm, SpO2 ${latestVitals.spo2Percent}%` : 'Clinical examination documented.'),
      assessment: assessment.trim() || diagnosisName.trim(),
      diagnosisCode: diagnosisCode.trim() || 'R69',
      diagnosisName: diagnosisName.trim(),
      plan: plan.trim(),
      selectedLabCodes: selectedLabs,
      selectedRadiologyCodes: selectedRadiology,
      prescriptionItems: rxRows.map((r) => ({
        medicationId: r.medicationId,
        dosage: r.dosage,
        frequency: r.frequency,
        durationDays: Number(r.durationDays) || 5,
        quantity: Number(r.quantity) || 1,
        instructions: r.instructions,
      })),
      prescriptionNotes: rxNotes.trim() || undefined,
    });

    setSubjective('');
    setObjective('');
    setAssessment('');
    setDiagnosisCode('');
    setDiagnosisName('');
    setPlan('');
    setSelectedLabs([]);
    setSelectedRadiology([]);
    setRxRows([]);
    setRxNotes('');
    setAllergyOverrideConfirmed(false);
    setLinkedAppointmentId(undefined);
  };

  const estLabTotal = selectedLabs.reduce((sum, code) => {
    const item = LAB_TEST_CATALOG.find((c) => c.code === code);
    return sum + (item ? scalePrice(item.price, activeData.currency) : 0);
  }, 0);

  const estRadiologyTotal = selectedRadiology.reduce((sum, code) => {
    const item = RADIOLOGY_CATALOG.find((c) => c.code === code);
    return sum + (item ? scalePrice(item.price, activeData.currency) : 0);
  }, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Electronic Medical Records · Integrated Order Entry"
        title="Clinical Consultation Desk"
        description="Document structured SOAP notes while simultaneously dispatching lab orders, sending e-prescriptions to Pharmacy, and updating the patient's invoice."
        actions={
          <Button variant="secondary" onClick={() => setActivePage('appointments')}>
            View OPD Queue
          </Button>
        }
      />

      {/* Critical Lab Alert Banner */}
      {criticalLabs.length > 0 ? (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 rounded-lg bg-red-50 border border-red-200 text-red-950"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-900">
                Critical Lab Alert — Immediate Physician Review Required ({criticalLabs.length})
              </p>
              <p className="text-xs text-red-800 mt-0.5">
                {criticalLabs
                  .slice(0, 3)
                  .map((lab) => {
                    const pt = activeData.patients.find((p) => p.id === lab.patientId);
                    return `${lab.testName}: ${lab.resultValue ?? 'Critical'} (${pt ? `${pt.firstName} ${pt.lastName}` : 'Patient'})`;
                  })
                  .join(' · ')}
              </p>
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={() => setActivePage('lab')} className="border-red-300 text-red-900 hover:bg-red-100">
            Open Lab Worklist
          </Button>
        </div>
      ) : null}

      {/* Read-only notice for nurses */}
      {!perms.canWriteClinical ? (
        <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-md bg-slate-100 border border-slate-200 text-xs text-slate-700">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            <strong>View-only mode:</strong> Your role ({activeRole}) can review patient charts and encounter history, but only doctors or hospital administrators may sign SOAP notes and submit prescriptions.
          </span>
        </div>
      ) : null}

      {/* Patient Selector & Clinical Banner */}
      {activeData.patients.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg">
          <EmptyState
            icon={<Users className="w-5 h-5" />}
            title="No patients registered yet"
            description="Register a patient first so you can document SOAP notes, order lab/radiology studies, and issue e-prescriptions."
            action={
              <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setActivePage('patients')}>
                Register First Patient
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-end gap-4">
          <div className="flex-1 max-w-md">
            <FormField label="Active patient" htmlFor="emr-patient">
              <select
                id="emr-patient"
                value={selectedPatientId}
                onChange={(e) => {
                  setSelectedPatientId(e.target.value);
                  setLinkedAppointmentId(undefined);
                  setAllergyOverrideConfirmed(false);
                }}
                className={inputClassName}
              >
                {activeData.patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.firstName} {p.lastName} ({p.mrn}) · {p.insuranceProvider}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          {patient ? (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 pb-2">
              <span>Blood: <strong className="font-mono text-[#0F172A]">{patient.bloodGroup} / {patient.genotype}</strong></span>
              <span>Conditions: <strong className="text-[#0F172A]">{patient.chronicConditions.length > 0 ? patient.chronicConditions.join(', ') : 'None'}</strong></span>
              {latestVitals ? (
                <span className="font-mono text-[#0F172A]">
                  Latest BP {latestVitals.bloodPressure} · {latestVitals.temperatureC}°C · SpO2 {latestVitals.spo2Percent}%
                </span>
              ) : (
                <span className="text-amber-700">No triage vitals recorded</span>
              )}
            </div>
          ) : null}
        </div>

        {patient && vitalsAlerts.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <strong className="font-semibold">Abnormal Vitals:</strong>
            {vitalsAlerts.map((a) => (
              <span key={a.metric} className="font-mono font-semibold text-amber-900">
                {a.label} ({a.value})
              </span>
            ))}
          </div>
        ) : null}

        {patient && patient.allergies.length > 0 ? (
          <div className="px-4 py-2.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-900">
            <strong className="font-semibold">Allergy Alert:</strong> {patient.allergies.join(', ')} — automated cross-reactivity check active on e-Prescription items.
          </div>
        ) : null}
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* SOAP Note Column */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <h2 className="text-base font-semibold text-[#0F172A] font-display pb-2 border-b border-slate-200">
            SOAP Encounter Note
          </h2>

          {error ? (
            <p className="text-xs text-red-700" role="alert">
              {error}
            </p>
          ) : null}

          <FormField label="Subjective (presenting complaints & history)" htmlFor="soap-s" required>
            <textarea id="soap-s" rows={3} value={subjective} onChange={(e) => setSubjective(e.target.value)} placeholder="Patient symptoms, onset, duration, and pertinent history..." className={inputClassName} />
          </FormField>

          <FormField label="Objective (examination findings)" htmlFor="soap-o">
            <textarea id="soap-o" rows={2} value={objective} onChange={(e) => setObjective(e.target.value)} placeholder="Physical exam observations (auto-includes latest vitals if left blank)..." className={inputClassName} />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <FormField label="ICD-10 code" htmlFor="soap-code">
              <input id="soap-code" type="text" value={diagnosisCode} onChange={(e) => setDiagnosisCode(e.target.value.toUpperCase())} placeholder="e.g. J06.9" className={`${inputClassName} font-mono uppercase`} />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Primary diagnosis" htmlFor="soap-dx" required>
                <input id="soap-dx" type="text" value={diagnosisName} onChange={(e) => setDiagnosisName(e.target.value)} placeholder="e.g. Acute upper respiratory infection" className={inputClassName} />
              </FormField>
            </div>
          </div>

          <FormField label="Assessment (clinical impression)" htmlFor="soap-a">
            <textarea id="soap-a" rows={2} value={assessment} onChange={(e) => setAssessment(e.target.value)} placeholder="Differential diagnoses and severity assessment..." className={inputClassName} />
          </FormField>

          <FormField label="Treatment plan & follow-up" htmlFor="soap-p" required>
            <textarea id="soap-p" rows={3} value={plan} onChange={(e) => setPlan(e.target.value)} placeholder="Care plan, warning signs, dietary/lifestyle advice, and review date..." className={inputClassName} />
          </FormField>
        </section>

        {/* Integrated Orders Column */}
        <section className="xl:col-span-5 space-y-6">
          {/* Lab Orders */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-[#0F172A] font-display">
                Diagnostic Lab Orders ({selectedLabs.length})
              </h2>
              <span className="font-mono text-xs text-slate-500">
                Est. {formatCurrency(estLabTotal, activeData.currency)}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
              {LAB_TEST_CATALOG.map((test) => {
                const checked = selectedLabs.includes(test.code);
                return (
                  <label
                    key={test.code}
                    className={`flex items-start gap-2 px-2.5 py-2 rounded border text-xs cursor-pointer transition-colors ${
                      checked ? 'bg-slate-50 border-[#0B1628]/40 text-[#0F172A]' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleLab(test.code)}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-[#0F172A] truncate">{test.name}</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {test.code} · {formatCurrency(scalePrice(test.price, activeData.currency), activeData.currency)}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Radiology / Imaging Orders */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-[#0F172A] font-display">
                Radiology &amp; Imaging Orders ({selectedRadiology.length})
              </h2>
              <span className="font-mono text-xs text-slate-500">
                Est. {formatCurrency(estRadiologyTotal, activeData.currency)}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
              {RADIOLOGY_CATALOG.map((study) => {
                const checked = selectedRadiology.includes(study.code);
                return (
                  <label
                    key={study.code}
                    className={`flex items-start gap-2 px-2.5 py-2 rounded border text-xs cursor-pointer transition-colors ${
                      checked ? 'bg-slate-50 border-[#0B1628]/40 text-[#0F172A]' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleRadiology(study.code)}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-[#0F172A] truncate">{study.name}</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {study.modality} · {formatCurrency(scalePrice(study.price, activeData.currency), activeData.currency)}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* e-Prescriptions */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-[#0F172A] font-display">
                e-Prescription ({rxRows.length} items)
              </h2>
              <Button variant="secondary" size="sm" icon={<Plus className="w-3.5 h-3.5" />} onClick={addRxRow}>
                Add Drug
              </Button>
            </div>

            {rxRows.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No medications added yet. Drugs pull live stock from Pharmacy inventory.
              </p>
            ) : (
              <div className="space-y-3">
                {rxRows.map((row) => (
                  <div key={row.id} className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Medication"
                        value={row.medicationId}
                        onChange={(e) => updateRxRow(row.id, { medicationId: e.target.value })}
                        className="flex-1 text-xs px-2 py-1.5 bg-white border border-slate-300 rounded"
                      >
                        {activeData.medications.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} {m.strength} ({m.stockQuantity} in stock)
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => removeRxRow(row.id)}
                        aria-label="Remove medication"
                        className="p-1 text-slate-400 hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        placeholder="Dose"
                        value={row.dosage}
                        onChange={(e) => updateRxRow(row.id, { dosage: e.target.value })}
                        className="text-xs px-2 py-1.5 bg-white border border-slate-300 rounded"
                      />
                      <input
                        type="text"
                        placeholder="Frequency"
                        value={row.frequency}
                        onChange={(e) => updateRxRow(row.id, { frequency: e.target.value })}
                        className="text-xs px-2 py-1.5 bg-white border border-slate-300 rounded"
                      />
                      <input
                        type="number"
                        min={1}
                        placeholder="Qty"
                        value={row.quantity}
                        onChange={(e) => updateRxRow(row.id, { quantity: Number(e.target.value) })}
                        className="text-xs px-2 py-1.5 bg-white border border-slate-300 rounded font-mono tabular-nums"
                      />
                    </div>
                  </div>
                ))}
                <input
                  type="text"
                  placeholder="Optional pharmacist note..."
                  value={rxNotes}
                  onChange={(e) => setRxNotes(e.target.value)}
                  className={inputClassName}
                />
              </div>
            )}

            {/* Drug-Allergy Cross-Check Warning */}
            {allergyConflicts.length > 0 ? (
              <div role="alert" className="p-3.5 rounded-md bg-red-50 border border-red-300 space-y-2.5 text-xs text-red-950">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold text-red-900">
                      Clinical Decision Support: Drug–Allergy Conflict Detected
                    </p>
                    {allergyConflicts.map((c, idx) => (
                      <p key={`${c.allergen}-${idx}`} className="text-red-800">
                        <strong>{c.medicationName}</strong> conflicts with documented allergy{' '}
                        <strong>{c.allergen}</strong>: {c.reason}
                      </p>
                    ))}
                  </div>
                </div>
                <label className="flex items-start gap-2 pt-1.5 border-t border-red-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allergyOverrideConfirmed}
                    onChange={(e) => setAllergyOverrideConfirmed(e.target.checked)}
                    className="mt-0.5 rounded border-red-400"
                  />
                  <span className="font-medium text-red-900">
                    I acknowledge the allergy conflict and confirm clinical override.
                  </span>
                </label>
              </div>
            ) : null}
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full"
            disabled={!perms.canWriteClinical || (allergyConflicts.length > 0 && !allergyOverrideConfirmed)}
            icon={<Send className="w-4 h-4" />}
          >
            Sign Encounter &amp; Dispatch Orders
          </Button>
          <p className="text-[11px] text-slate-500 text-center">
            Dispatches Lab &amp; Radiology orders, queues e-Prescriptions, appends charges to Billing, and marks linked appointment completed.
          </p>
        </section>
      </form>

      {/* Previous Notes */}
      {patientConsults.length > 0 ? (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-[#0F172A] font-display">
              Prior Encounters — {patient?.firstName} {patient?.lastName}
            </h2>
          </div>
          <div className="divide-y divide-slate-100">
            {patientConsults.map((c) => (
              <div key={c.id} className="px-6 py-4 space-y-1 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-[#0F172A]">
                    <span className="font-mono text-xs text-slate-500 mr-2">{c.diagnosisCode}</span>
                    {c.diagnosisName}
                  </p>
                  <span className="font-mono text-xs text-slate-500">{formatDate(c.createdAt, true)}</span>
                </div>
                <p className="text-xs text-slate-600">{c.assessment} — <strong>Plan:</strong> {c.plan}</p>
                <p className="text-xs text-slate-400">
                  {c.doctorName} · {c.labOrderIds.length} lab order(s) · {c.prescriptionIds.length} Rx order(s)
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
        </>
      )}
    </div>
  );
}
