import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  EyeOff,
  PackagePlus,
  Plus,
  Siren,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { ROLE_LABELS } from '../../services/hospitalOpsStorage';
import { formatCurrency, formatDateTime } from '../../services/formatters';
import {
  BloodGroup,
  EmergencyCaseRecord,
  EmergencyTriageLevel,
  HospitalPatient,
} from '../../types/hospitalOps';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FormField, inputClassName } from '../../components/ui/FormField';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusIndicator } from '../../components/ui/StatusIndicator';

const BLOOD_GROUPS: BloodGroup[] = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export function HospitalEmergencyPage() {
  const {
    activeData,
    activeRole,
    logEmergencyCase,
    recordPatientConsumable,
    updateEmergencyCaseStatus,
    openPatientProfile,
  } = useHospitalOps();

  const canLogEmergency = ['hospital_admin', 'doctor', 'nurse', 'receptionist_cashier'].includes(activeRole);
  const canViewInventory = (activeData?.inventoryVisibleRoles ?? ['hospital_admin']).includes(activeRole);

  const [newCaseOpen, setNewCaseOpen] = useState(false);
  const [patientMode, setPatientMode] = useState<'existing' | 'new'>('existing');
  const [existingPtId, setExistingPtId] = useState('');
  const [newFirst, setNewFirst] = useState('');
  const [newLast, setNewLast] = useState('');
  const [newGender, setNewGender] = useState<HospitalPatient['gender']>('Male');
  const [newPhone, setNewPhone] = useState('');
  const [newBg, setNewBg] = useState<BloodGroup>('O+');
  const [triageLevel, setTriageLevel] = useState<EmergencyTriageLevel>('Red');
  const [complaint, setComplaint] = useState('');
  const [actionsTaken, setActionsTaken] = useState('');
  const [draftItems, setDraftItems] = useState<Array<{ medicationId: string; quantity: number }>>([]);
  const [pickMedId, setPickMedId] = useState('');
  const [pickQty, setPickQty] = useState('1');
  const [formError, setFormError] = useState<string | null>(null);

  // Add consumable to existing emergency case modal
  const [addItemCase, setAddItemCase] = useState<EmergencyCaseRecord | null>(null);
  const [extraMedId, setExtraMedId] = useState('');
  const [extraQty, setExtraQty] = useState('1');
  const [extraNote, setExtraNote] = useState('');
  const [extraError, setExtraError] = useState<string | null>(null);

  const emergencyCases = useMemo(() => activeData?.emergencyCases ?? [], [activeData]);

  if (!activeData) return null;
  const currency = activeData.currency;

  const activeCount = emergencyCases.filter((c) => c.status === 'active').length;
  const redCount = emergencyCases.filter((c) => c.triageLevel === 'Red' && c.status === 'active').length;
  const totalEmergencyBilled = emergencyCases.reduce((s, c) => s + c.totalCostNgn, 0);

  const addDraftItem = () => {
    if (!pickMedId) return;
    const qty = Math.max(1, Math.floor(Number(pickQty) || 1));
    setDraftItems((prev) => {
      const existing = prev.find((i) => i.medicationId === pickMedId);
      if (existing) {
        return prev.map((i) => (i.medicationId === pickMedId ? { ...i, quantity: i.quantity + qty } : i));
      }
      return [...prev, { medicationId: pickMedId, quantity: qty }];
    });
    setPickMedId('');
    setPickQty('1');
  };

  const handleCreateEmergency = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const res = logEmergencyCase({
      existingPatientId: patientMode === 'existing' ? existingPtId : undefined,
      newPatient:
        patientMode === 'new'
          ? {
              firstName: newFirst,
              lastName: newLast,
              gender: newGender,
              phone: newPhone,
              bloodGroup: newBg,
            }
          : undefined,
      triageLevel,
      presentingComplaint: complaint,
      actionsTaken,
      consumables: draftItems,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Could not log emergency case.');
      return;
    }
    setComplaint('');
    setActionsTaken('');
    setDraftItems([]);
    setNewFirst('');
    setNewLast('');
    setNewPhone('');
    setNewCaseOpen(false);
  };

  const handleAddExtraItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addItemCase || !extraMedId) return;
    setExtraError(null);
    const res = recordPatientConsumable({
      patientId: addItemCase.patientId,
      medicationId: extraMedId,
      quantity: Number(extraQty) || 1,
      notes: extraNote || `Emergency ${addItemCase.caseNumber}`,
      source: 'emergency',
      emergencyCaseId: addItemCase.id,
    });
    if (!res.ok) {
      setExtraError(res.error ?? 'Could not record item.');
      return;
    }
    setExtraMedId('');
    setExtraQty('1');
    setExtraNote('');
    setAddItemCase(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`Emergency & Resuscitation · ${activeCount} active cases · ${redCount} Triage Red`}
        title="Emergency Cases & Consumables"
        description="Log Triage Red/Yellow emergency admissions, record every drug, IV fluid, oxygen unit, and consumable used, auto-deduct inventory, and post itemized NGN emergency bills."
        actions={
          canLogEmergency ? (
            <Button
              variant="danger"
              icon={<Siren className="w-4 h-4" />}
              onClick={() => {
                setExistingPtId(activeData.patients[0]?.id ?? '');
                setPatientMode(activeData.patients.length > 0 ? 'existing' : 'new');
                setFormError(null);
                setNewCaseOpen(true);
              }}
            >
              Log Emergency Case
            </Button>
          ) : undefined
        }
      />

      {/* Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-1 sm:grid-cols-3 overflow-hidden">
        <div className="p-5">
          <p className="text-xs text-slate-500">Active Emergency Cases</p>
          <p className="mt-1 text-2xl font-semibold font-display text-[#0F172A] tabular-nums">{activeCount}</p>
        </div>
        <div className="p-5 border-t sm:border-t-0 sm:border-l border-slate-200">
          <p className="text-xs text-slate-500">Critical Triage Red</p>
          <p className={`mt-1 text-2xl font-semibold font-display tabular-nums ${redCount > 0 ? 'text-red-700' : 'text-[#0F172A]'}`}>
            {redCount}
          </p>
        </div>
        <div className="p-5 border-t sm:border-t-0 sm:border-l border-slate-200">
          <p className="text-xs text-slate-500">Emergency Charges Logged</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">
            {formatCurrency(totalEmergencyBilled, currency)}
          </p>
        </div>
      </div>

      {/* Cases List */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {emergencyCases.length === 0 ? (
          <EmptyState
            icon={<Siren className="w-5 h-5" />}
            title="No emergency cases logged yet"
            description="Record urgent Triage Red/Yellow cases with every resuscitation drug, fluid, and consumable billed transparently to the patient's profile."
            action={
              canLogEmergency ? (
                <Button variant="danger" icon={<Plus className="w-4 h-4" />} onClick={() => setNewCaseOpen(true)}>
                  Log First Emergency Case
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {emergencyCases.map((ec) => {
              const patient = activeData.patients.find((p) => p.id === ec.patientId);
              return (
                <div key={ec.id} className="p-5 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#0F172A]">{ec.caseNumber}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                            ec.triageLevel === 'Red'
                              ? 'bg-red-600 text-white'
                              : 'bg-amber-400 text-slate-950'
                          }`}
                        >
                          Triage {ec.triageLevel}
                        </span>
                        <StatusIndicator
                          status={ec.status === 'active' ? 'past_due' : 'active'}
                          customLabel={ec.status}
                          compact
                        />
                        {patient ? (
                          <button
                            type="button"
                            onClick={() => openPatientProfile(patient.id, 'timeline')}
                            className="text-sm font-semibold text-[#1D4ED8] hover:underline"
                          >
                            {patient.firstName} {patient.lastName} ({patient.mrn})
                          </button>
                        ) : null}
                      </div>
                      <p className="text-sm font-medium text-[#0F172A]">{ec.presentingComplaint}</p>
                      <p className="text-xs text-slate-600">Actions taken: {ec.actionsTaken}</p>
                      <p className="text-[11px] text-slate-400">
                        Logged by {ec.loggedBy} ({ROLE_LABELS[ec.loggedByRole]}) · {formatDateTime(ec.loggedAt)}
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row lg:flex-col items-end gap-2 shrink-0">
                      <p className="font-mono text-base font-bold text-[#0F172A]">
                        {formatCurrency(ec.totalCostNgn, currency)}
                      </p>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {canLogEmergency ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<PackagePlus className="w-3.5 h-3.5" />}
                            onClick={() => {
                              setAddItemCase(ec);
                              setExtraError(null);
                            }}
                          >
                            Add Item Used
                          </Button>
                        ) : null}
                        {ec.status === 'active' && canLogEmergency ? (
                          <Button
                            size="sm"
                            variant="primary"
                            icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                            onClick={() => updateEmergencyCaseStatus(ec.id, 'stabilized')}
                          >
                            Mark Stabilized
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {ec.consumablesUsed.length > 0 ? (
                    <div className="bg-slate-50 border border-slate-200 rounded-md p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                        Drugs, Fluids &amp; Consumables Recorded
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {ec.consumablesUsed.map((item, idx) => (
                          <span
                            key={`${item.medicationId}-${idx}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white border border-slate-200 text-xs text-slate-800"
                          >
                            <span className="font-medium">{item.name}</span>
                            <span className="font-mono text-slate-500">×{item.quantity}</span>
                            <span className="font-mono font-semibold text-[#0F172A]">
                              {formatCurrency(item.total, currency)}
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Log New Emergency Case Modal */}
      <Modal
        open={newCaseOpen}
        onClose={() => setNewCaseOpen(false)}
        size="lg"
        title="Log Emergency Case & Consumables"
        description="Deducts all used drugs, IV fluids, and consumables from inventory and posts an itemized NGN bill to the patient's profile."
        footer={
          <>
            <Button variant="secondary" onClick={() => setNewCaseOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={handleCreateEmergency}>Save Emergency Case</Button>
          </>
        }
      >
        <form onSubmit={handleCreateEmergency} className="space-y-4">
          {formError ? (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{formError}</p>
          ) : null}

          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">Patient</span>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setPatientMode('existing')}
                className={`px-2.5 py-1 text-xs font-medium rounded ${patientMode === 'existing' ? 'bg-white shadow-sm text-[#0F172A]' : 'text-slate-600'}`}
              >
                Existing
              </button>
              <button
                type="button"
                onClick={() => setPatientMode('new')}
                className={`px-2.5 py-1 text-xs font-medium rounded inline-flex items-center gap-1 ${patientMode === 'new' ? 'bg-white shadow-sm text-[#0F172A]' : 'text-slate-600'}`}
              >
                <UserPlus className="w-3 h-3" />
                Walk-In
              </button>
            </div>
          </div>

          {patientMode === 'existing' ? (
            <FormField label="Select Patient" htmlFor="emg-pt" required>
              <select id="emg-pt" value={existingPtId} onChange={(e) => setExistingPtId(e.target.value)} className={inputClassName}>
                <option value="">Choose patient...</option>
                {activeData.patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.firstName} {p.lastName} ({p.mrn})
                  </option>
                ))}
              </select>
            </FormField>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="First Name" htmlFor="emg-fn" required>
                <input id="emg-fn" type="text" value={newFirst} onChange={(e) => setNewFirst(e.target.value)} className={inputClassName} />
              </FormField>
              <FormField label="Last Name" htmlFor="emg-ln" required>
                <input id="emg-ln" type="text" value={newLast} onChange={(e) => setNewLast(e.target.value)} className={inputClassName} />
              </FormField>
              <FormField label="Gender" htmlFor="emg-gd">
                <select id="emg-gd" value={newGender} onChange={(e) => setNewGender(e.target.value as HospitalPatient['gender'])} className={inputClassName}>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </FormField>
              <FormField label="Blood Group" htmlFor="emg-bg">
                <select id="emg-bg" value={newBg} onChange={(e) => setNewBg(e.target.value as BloodGroup)} className={inputClassName}>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>{bg}</option>
                  ))}
                </select>
              </FormField>
              <div className="sm:col-span-2">
                <FormField label="Phone / Contact" htmlFor="emg-ph">
                  <input id="emg-ph" type="tel" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} className={inputClassName} />
                </FormField>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="Triage Level" htmlFor="emg-lvl" required>
              <select id="emg-lvl" value={triageLevel} onChange={(e) => setTriageLevel(e.target.value as EmergencyTriageLevel)} className={inputClassName}>
                <option value="Red">Red (Immediate / Critical)</option>
                <option value="Yellow">Yellow (Urgent)</option>
              </select>
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Presenting Complaint" htmlFor="emg-cmp" required>
                <input
                  id="emg-cmp"
                  type="text"
                  value={complaint}
                  onChange={(e) => setComplaint(e.target.value)}
                  placeholder="e.g. Severe acute asthma / Road traffic trauma / Hypotension"
                  className={inputClassName}
                />
              </FormField>
            </div>
          </div>

          <FormField label="Emergency Actions Taken" htmlFor="emg-act">
            <textarea
              id="emg-act"
              rows={2}
              value={actionsTaken}
              onChange={(e) => setActionsTaken(e.target.value)}
              placeholder="Airway secured, IV access established, resuscitation initiated..."
              className={inputClassName}
            />
          </FormField>

          <div className="border border-slate-200 rounded-lg p-3.5 space-y-3 bg-slate-50/50">
            <p className="text-xs font-semibold text-[#0F172A]">Emergency Drugs, Fluids &amp; Consumables Used</p>
            {!canViewInventory ? (
              <p className="text-xs text-red-700 inline-flex items-center gap-1.5">
                <EyeOff className="w-3.5 h-3.5" />
                Inventory visibility restricted by Hospital Administrator.
              </p>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select value={pickMedId} onChange={(e) => setPickMedId(e.target.value)} className={`${inputClassName} flex-1`}>
                    <option value="">Select item from inventory...</option>
                    {activeData.medications.map((m) => (
                      <option key={m.id} value={m.id} disabled={m.stockQuantity <= 0}>
                        {m.name} {m.strength} — {formatCurrency(m.unitPrice, currency)} ({m.stockQuantity} avail)
                      </option>
                    ))}
                  </select>
                  <input type="number" min={1} value={pickQty} onChange={(e) => setPickQty(e.target.value)} className={`${inputClassName} w-24 font-mono`} />
                  <Button type="button" variant="secondary" icon={<Plus className="w-3.5 h-3.5" />} onClick={addDraftItem}>
                    Add
                  </Button>
                </div>
                {draftItems.length > 0 ? (
                  <div className="space-y-1.5">
                    {draftItems.map((line) => {
                      const med = activeData.medications.find((m) => m.id === line.medicationId);
                      if (!med) return null;
                      return (
                        <div key={line.medicationId} className="flex items-center justify-between text-xs bg-white border border-slate-200 rounded px-3 py-1.5">
                          <span>{med.name} {med.strength} × <strong>{line.quantity}</strong></span>
                          <div className="flex items-center gap-3">
                            <span className="font-mono font-semibold">{formatCurrency(med.unitPrice * line.quantity, currency)}</span>
                            <button
                              type="button"
                              onClick={() => setDraftItems((prev) => prev.filter((i) => i.medicationId !== line.medicationId))}
                              className="text-slate-400 hover:text-red-600"
                              aria-label="Remove item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </>
            )}
          </div>
        </form>
      </Modal>

      {/* Add Additional Consumable to Existing Emergency Case */}
      <Modal
        open={Boolean(addItemCase)}
        onClose={() => setAddItemCase(null)}
        size="sm"
        title="Add Emergency Consumable / Drug"
        description={addItemCase ? `Case ${addItemCase.caseNumber} — deducts stock & bills patient immediately.` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddItemCase(null)}>Cancel</Button>
            <Button variant="primary" onClick={handleAddExtraItem}>Record Item</Button>
          </>
        }
      >
        <form onSubmit={handleAddExtraItem} className="space-y-3.5">
          {extraError ? <p className="text-xs text-red-700">{extraError}</p> : null}
          <FormField label="Item" htmlFor="ex-med" required>
            <select id="ex-med" value={extraMedId} onChange={(e) => setExtraMedId(e.target.value)} className={inputClassName}>
              <option value="">Choose drug or consumable...</option>
              {activeData.medications.map((m) => (
                <option key={m.id} value={m.id} disabled={m.stockQuantity <= 0}>
                  {m.name} {m.strength} — {formatCurrency(m.unitPrice, currency)} ({m.stockQuantity} avail)
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Quantity" htmlFor="ex-qty" required>
            <input id="ex-qty" type="number" min={1} value={extraQty} onChange={(e) => setExtraQty(e.target.value)} className={`${inputClassName} font-mono`} />
          </FormField>
          <FormField label="Note" htmlFor="ex-note">
            <input id="ex-note" type="text" value={extraNote} onChange={(e) => setExtraNote(e.target.value)} placeholder="e.g. Repeat bolus" className={inputClassName} />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
