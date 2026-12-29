import React, { useMemo, useState } from 'react';
import { CheckCircle2, Droplets, FlaskConical, Lock, Play, Plus, Printer } from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { BLOOD_TRANSFUSION_FEE_USD, scalePrice } from '../../services/hospitalOpsStorage';
import { ROLE_PERMISSIONS } from '../../services/clinicalSafety';
import { formatCurrency, formatDate } from '../../services/formatters';
import { BloodBankUnit, BloodGroup, LabFlag, LabTestOrder } from '../../types/hospitalOps';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FormField, inputClassName } from '../../components/ui/FormField';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { Tabs } from '../../components/ui/Tabs';
import { LabReportPrintModal } from '../../components/hospital-ops/PrintableDocumentModal';

const BLOOD_GROUPS: BloodGroup[] = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];
const BLOOD_COMPONENTS: BloodBankUnit['component'][] = [
  'Whole Blood',
  'Packed RBC',
  'Fresh Frozen Plasma',
  'Platelets',
];

export function HospitalLabPage() {
  const {
    activeHospital,
    activeData,
    activeRole,
    updateLabOrderStatus,
    verifyLabResult,
    logBloodUnit,
    reserveBloodUnit,
    issueBloodUnit,
  } = useHospitalOps();
  const perms = ROLE_PERMISSIONS[activeRole];
  const [tab, setTab] = useState<'pending' | 'completed' | 'blood_bank'>('pending');
  const [resultTarget, setResultTarget] = useState<LabTestOrder | null>(null);
  const [printOrder, setPrintOrder] = useState<LabTestOrder | null>(null);
  const [resultValue, setResultValue] = useState('');
  const [flag, setFlag] = useState<LabFlag>('normal');
  const [scientistNotes, setScientistNotes] = useState('');
  const [error, setError] = useState('');

  // Blood Bank modals
  const [logUnitOpen, setLogUnitOpen] = useState(false);
  const [bbGroup, setBbGroup] = useState<BloodGroup>('O+');
  const [bbComponent, setBbComponent] = useState<BloodBankUnit['component']>('Whole Blood');
  const [bbVolume, setBbVolume] = useState('450');
  const [bbExpiry, setBbExpiry] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 35);
    return d.toISOString().slice(0, 10);
  });
  const [bbNotes, setBbNotes] = useState('');

  const [assignTarget, setAssignTarget] = useState<{ unit: BloodBankUnit; mode: 'reserve' | 'issue' } | null>(null);
  const [assignPatientId, setAssignPatientId] = useState('');

  const pendingOrders = useMemo(
    () => (activeData?.labOrders ?? []).filter((l) => l.status !== 'completed'),
    [activeData]
  );
  const completedOrders = useMemo(
    () => (activeData?.labOrders ?? []).filter((l) => l.status === 'completed'),
    [activeData]
  );
  const bloodUnits = useMemo(() => activeData?.bloodBankUnits ?? [], [activeData]);

  if (!activeHospital || !activeData) return null;

  const transfusionFee = scalePrice(BLOOD_TRANSFUSION_FEE_USD, activeData.currency);

  const openResultModal = (order: LabTestOrder) => {
    setResultTarget(order);
    setResultValue(order.resultValue ?? '');
    setFlag(order.flag ?? 'normal');
    setScientistNotes(order.scientistNotes ?? '');
    setError('');
  };

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resultTarget) return;
    if (!resultValue.trim()) {
      setError('Enter a verified result value before signing off.');
      return;
    }
    verifyLabResult(resultTarget.id, {
      resultValue: resultValue.trim(),
      flag,
      scientistNotes: scientistNotes.trim(),
    });
    setResultTarget(null);
  };

  const handleLogBloodUnit = (e: React.FormEvent) => {
    e.preventDefault();
    logBloodUnit({
      bloodGroup: bbGroup,
      component: bbComponent,
      volumeMl: Number(bbVolume) || 450,
      expiryDate: bbExpiry,
      notes: bbNotes,
    });
    setBbNotes('');
    setLogUnitOpen(false);
  };

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget) return;
    const ptId = assignPatientId || assignTarget.unit.reservedForPatientId || activeData.patients[0]?.id;
    if (!ptId) return;
    if (assignTarget.mode === 'reserve') {
      reserveBloodUnit(assignTarget.unit.id, ptId);
    } else {
      issueBloodUnit(assignTarget.unit.id, ptId);
    }
    setAssignTarget(null);
  };

  const visibleOrders = tab === 'pending' ? pendingOrders : completedOrders;

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`Diagnostic Worklist · ${pendingOrders.length} active · ${bloodUnits.filter((u) => u.status === 'screened_ready').length} blood units ready`}
        title="Laboratory & Diagnostics"
        description="Track sample collection, processing status, structured result verification, blood bank inventory, and finalized diagnostic reports."
        actions={
          tab === 'blood_bank' && perms.canVerifyLabs ? (
            <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setLogUnitOpen(true)}>
              Log New Blood Unit
            </Button>
          ) : undefined
        }
      />

      {!perms.canVerifyLabs ? (
        <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-md bg-slate-100 border border-slate-200 text-xs text-slate-700">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            <strong>View-only diagnostics access:</strong> Only Laboratory Scientists and Hospital Administrators can collect specimens, verify lab results, or manage blood bank stock.
          </span>
        </div>
      ) : null}

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 pt-2">
          <Tabs
            activeId={tab}
            onChange={setTab}
            items={[
              { id: 'pending', label: 'Pending & Processing', count: pendingOrders.length },
              { id: 'completed', label: 'Completed Reports', count: completedOrders.length },
              { id: 'blood_bank', label: 'Blood Bank & Crossmatch', count: bloodUnits.length },
            ]}
          />
        </div>

        {tab === 'blood_bank' ? (
          <div className="space-y-0">
            {/* Compact ABO/Rh Stock Overview */}
            <div className="grid grid-cols-4 sm:grid-cols-8 border-b border-slate-200 bg-slate-50/70">
              {BLOOD_GROUPS.map((bg, i) => {
                const readyCount = bloodUnits.filter((u) => u.bloodGroup === bg && u.status === 'screened_ready').length;
                return (
                  <div
                    key={bg}
                    className={`py-3 px-2 text-center ${i > 0 ? 'border-l border-slate-200' : ''}`}
                  >
                    <p className="text-[11px] font-mono font-bold text-[#0F172A]">{bg}</p>
                    <p className={`text-sm font-mono tabular-nums font-semibold ${readyCount > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                      {readyCount}
                    </p>
                  </div>
                );
              })}
            </div>

            {bloodUnits.length === 0 ? (
              <EmptyState
                icon={<Droplets className="w-5 h-5" />}
                title="No blood units logged"
                description="Log screened blood bank units to track ABO/Rh stock, reservations, and transfusion billing."
                action={
                  perms.canVerifyLabs ? (
                    <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setLogUnitOpen(true)}>
                      Log First Blood Unit
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                      <th className="py-3 px-5">Bag Code</th>
                      <th className="py-3 px-3">Blood Group</th>
                      <th className="py-3 px-3">Component</th>
                      <th className="py-3 px-3">Expiry</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[13.5px]">
                    {bloodUnits.map((unit) => {
                      const pt = unit.reservedForPatientId
                        ? activeData.patients.find((p) => p.id === unit.reservedForPatientId)
                        : null;
                      return (
                        <tr key={unit.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-5 font-mono text-xs font-semibold text-[#0F172A] whitespace-nowrap">
                            {unit.bagCode}
                            {unit.notes ? (
                              <span className="block font-sans font-normal text-[11px] text-slate-500 max-w-xs truncate">
                                {unit.notes}
                              </span>
                            ) : null}
                          </td>
                          <td className="py-3.5 px-3 font-mono font-bold text-[#0F172A] whitespace-nowrap">
                            {unit.bloodGroup}
                          </td>
                          <td className="py-3.5 px-3 text-xs text-slate-700 whitespace-nowrap">
                            {unit.component} · <span className="font-mono">{unit.volumeMl} mL</span>
                          </td>
                          <td className="py-3.5 px-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                            {unit.expiryDate}
                          </td>
                          <td className="py-3.5 px-3 text-xs">
                            <StatusIndicator
                              compact
                              status={
                                unit.status === 'screened_ready'
                                  ? 'active'
                                  : unit.status === 'reserved'
                                  ? 'trial'
                                  : unit.status === 'quarantined'
                                  ? 'suspended'
                                  : 'disabled'
                              }
                              customLabel={
                                unit.status === 'screened_ready'
                                  ? 'Screened & Ready'
                                  : unit.status === 'reserved'
                                  ? 'Reserved'
                                  : unit.status === 'quarantined'
                                  ? 'Quarantined'
                                  : 'Issued'
                              }
                            />
                            {pt ? (
                              <span className="block text-[11px] text-slate-500 mt-0.5">
                                {pt.firstName} {pt.lastName}
                              </span>
                            ) : null}
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                            {unit.status === 'screened_ready' && perms.canVerifyLabs ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => {
                                    setAssignPatientId(activeData.patients[0]?.id ?? '');
                                    setAssignTarget({ unit, mode: 'reserve' });
                                  }}
                                >
                                  Reserve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="primary"
                                  onClick={() => {
                                    setAssignPatientId(activeData.patients[0]?.id ?? '');
                                    setAssignTarget({ unit, mode: 'issue' });
                                  }}
                                >
                                  Issue &amp; Bill
                                </Button>
                              </>
                            ) : unit.status === 'reserved' && perms.canVerifyLabs ? (
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => {
                                  setAssignPatientId(unit.reservedForPatientId ?? activeData.patients[0]?.id ?? '');
                                  setAssignTarget({ unit, mode: 'issue' });
                                }}
                              >
                                Issue &amp; Bill
                              </Button>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : visibleOrders.length === 0 ? (
          <EmptyState
            icon={<FlaskConical className="w-5 h-5" />}
            title={tab === 'pending' ? 'No pending lab orders' : 'No completed lab reports yet'}
            description={
              tab === 'pending'
                ? 'Orders dispatched from the Clinical EMR consultation desk appear here automatically.'
                : 'Verified reports will appear here after lab scientist sign-off.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                  <th className="py-3 px-5">Order &amp; Test</th>
                  <th className="py-3 px-3">Patient</th>
                  <th className="py-3 px-3 hidden md:table-cell">Ordered By</th>
                  <th className="py-3 px-3">{tab === 'completed' ? 'Verified Result' : 'Reference Range'}</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13.5px]">
                {visibleOrders.map((order) => {
                  const patient = activeData.patients.find((p) => p.id === order.patientId);
                  return (
                    <tr key={order.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-5">
                        <p className="font-medium text-[#0F172A]">
                          {order.testName}
                          {order.priority === 'urgent' || order.priority === 'emergency' ? (
                            <span className="ml-2 text-xs text-red-700 font-medium capitalize">
                              · {order.priority}
                            </span>
                          ) : null}
                        </p>
                        <p className="text-xs font-mono text-slate-500">
                          {order.orderNumber} · {order.department} · {formatCurrency(order.price, activeData.currency)}
                        </p>
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="text-[#0F172A]">{patient ? `${patient.firstName} ${patient.lastName}` : 'Unknown'}</p>
                        <p className="text-xs font-mono text-slate-500">{patient?.mrn}</p>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-600 hidden md:table-cell">
                        <p>{order.orderedByDoctorName}</p>
                        <p className="font-mono text-slate-400">{formatDate(order.orderedAt, true)}</p>
                      </td>
                      <td className="py-3.5 px-3 text-xs">
                        {tab === 'completed' ? (
                          <div>
                            <p className="font-mono font-semibold text-[#0F172A]">
                              {order.resultValue} {order.unit}{' '}
                              <span
                                className={`ml-1 font-sans capitalize ${
                                  order.flag === 'critical'
                                    ? 'text-red-700'
                                    : order.flag === 'abnormal'
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                                }`}
                              >
                                ({order.flag})
                              </span>
                            </p>
                            {order.scientistNotes ? (
                              <p className="text-slate-500 mt-0.5 max-w-xs truncate">{order.scientistNotes}</p>
                            ) : null}
                          </div>
                        ) : (
                          <span className="font-mono text-slate-600">{order.referenceRange}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        <StatusIndicator
                          status={
                            order.status === 'completed'
                              ? 'active'
                              : order.status === 'processing'
                              ? 'trial'
                              : 'pending'
                          }
                          customLabel={order.status.replace(/_/g, ' ')}
                          compact
                        />
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                        {order.status === 'pending_sample' ? (
                          perms.canVerifyLabs ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={<Play className="w-3.5 h-3.5" />}
                              onClick={() => updateLabOrderStatus(order.id, 'processing')}
                            >
                              Collect Sample
                            </Button>
                          ) : (
                            <span className="text-xs text-slate-400">Awaiting Lab</span>
                          )
                        ) : order.status === 'processing' ? (
                          perms.canVerifyLabs ? (
                            <Button
                              size="sm"
                              variant="primary"
                              icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                              onClick={() => openResultModal(order)}
                            >
                              Enter Result
                            </Button>
                          ) : (
                            <span className="text-xs text-slate-400">Processing</span>
                          )
                        ) : (
                          <>
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={<Printer className="w-3.5 h-3.5" />}
                              onClick={() => setPrintOrder(order)}
                            >
                              Print Report
                            </Button>
                            {perms.canVerifyLabs ? (
                              <button
                                type="button"
                                onClick={() => openResultModal(order)}
                                className="text-xs font-medium text-[#1D4ED8] hover:underline"
                              >
                                Edit
                              </button>
                            ) : null}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(resultTarget)}
        onClose={() => setResultTarget(null)}
        size="md"
        title="Enter & Verify Lab Result"
        description={resultTarget ? `${resultTarget.testName} (${resultTarget.orderNumber}) · Ref: ${resultTarget.referenceRange}` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setResultTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleVerify}>
              Verify &amp; Release Report
            </Button>
          </>
        }
      >
        <form onSubmit={handleVerify} className="space-y-4">
          {error ? (
            <p className="text-xs text-red-700" role="alert">
              {error}
            </p>
          ) : null}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label={`Result value (${resultTarget?.unit ?? ''})`} htmlFor="lab-res-val" required>
              <input
                id="lab-res-val"
                type="text"
                value={resultValue}
                onChange={(e) => setResultValue(e.target.value)}
                placeholder="e.g. 92 or Negative"
                className={`${inputClassName} font-mono`}
              />
            </FormField>
            <FormField label="Interpretation flag" htmlFor="lab-res-flag" required>
              <select
                id="lab-res-flag"
                value={flag}
                onChange={(e) => setFlag(e.target.value as LabFlag)}
                className={inputClassName}
              >
                <option value="normal">Normal</option>
                <option value="abnormal">Abnormal</option>
                <option value="critical">Critical</option>
              </select>
            </FormField>
          </div>
          <FormField label="Lab scientist comments" htmlFor="lab-res-notes">
            <textarea
              id="lab-res-notes"
              rows={3}
              value={scientistNotes}
              onChange={(e) => setScientistNotes(e.target.value)}
              placeholder="Methodology note, haemolysis check, or repeat recommendation..."
              className={inputClassName}
            />
          </FormField>
        </form>
      </Modal>

      <LabReportPrintModal
        open={Boolean(printOrder)}
        onClose={() => setPrintOrder(null)}
        hospital={activeHospital}
        order={printOrder}
        patient={printOrder ? activeData.patients.find((p) => p.id === printOrder.patientId) : undefined}
      />

      {/* Log New Blood Unit Modal */}
      <Modal
        open={logUnitOpen}
        onClose={() => setLogUnitOpen(false)}
        size="sm"
        title="Log Screened Blood Unit"
        description="Adds a verified donor unit into the hospital blood bank inventory."
        footer={
          <>
            <Button variant="secondary" onClick={() => setLogUnitOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="bb-log-form">Add Unit</Button>
          </>
        }
      >
        <form id="bb-log-form" onSubmit={handleLogBloodUnit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3.5">
            <FormField label="Blood group" htmlFor="bb-bg" required>
              <select id="bb-bg" value={bbGroup} onChange={(e) => setBbGroup(e.target.value as BloodGroup)} className={inputClassName}>
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Volume (mL)" htmlFor="bb-vol" required>
              <input id="bb-vol" type="number" min={100} max={600} value={bbVolume} onChange={(e) => setBbVolume(e.target.value)} className={`${inputClassName} font-mono tabular-nums`} required />
            </FormField>
          </div>
          <FormField label="Component" htmlFor="bb-comp" required>
            <select id="bb-comp" value={bbComponent} onChange={(e) => setBbComponent(e.target.value as BloodBankUnit['component'])} className={inputClassName}>
              {BLOOD_COMPONENTS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Expiry date" htmlFor="bb-exp" required>
            <input id="bb-exp" type="date" value={bbExpiry} onChange={(e) => setBbExpiry(e.target.value)} className={`${inputClassName} font-mono`} required />
          </FormField>
          <FormField label="Screening notes" htmlFor="bb-notes">
            <textarea id="bb-notes" rows={2} value={bbNotes} onChange={(e) => setBbNotes(e.target.value)} placeholder="Serology screening clear, cold chain verified..." className={inputClassName} />
          </FormField>
        </form>
      </Modal>

      {/* Reserve / Issue Blood Unit Modal */}
      <Modal
        open={Boolean(assignTarget)}
        onClose={() => setAssignTarget(null)}
        size="sm"
        title={
          assignTarget?.mode === 'issue'
            ? `Issue & Bill Blood Unit — ${assignTarget.unit.bagCode}`
            : `Reserve Blood Unit — ${assignTarget?.unit.bagCode ?? ''}`
        }
        description={
          assignTarget?.mode === 'issue'
            ? `Issues ${assignTarget.unit.bloodGroup} ${assignTarget.unit.component} and posts ${formatCurrency(transfusionFee, activeData.currency)} crossmatch & transfusion fee to the patient's invoice.`
            : 'Places a temporary crossmatch hold on this unit for the selected patient.'
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setAssignTarget(null)}>Cancel</Button>
            <Button variant="primary" type="submit" form="bb-assign-form">
              {assignTarget?.mode === 'issue' ? 'Confirm Issue & Bill' : 'Confirm Reservation'}
            </Button>
          </>
        }
      >
        <form id="bb-assign-form" onSubmit={handleAssignSubmit} className="space-y-4">
          <FormField label="Recipient patient" htmlFor="bb-patient" required>
            <select
              id="bb-patient"
              value={assignPatientId || activeData.patients[0]?.id || ''}
              onChange={(e) => setAssignPatientId(e.target.value)}
              className={inputClassName}
              required
            >
              {activeData.patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.firstName} {p.lastName} ({p.mrn}) · Blood {p.bloodGroup}
                </option>
              ))}
            </select>
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
