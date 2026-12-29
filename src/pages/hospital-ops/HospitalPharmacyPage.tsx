import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  EyeOff,
  Lock,
  Pill,
  Plus,
  Receipt,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { checkDrugAllergyConflicts, ROLE_PERMISSIONS } from '../../services/clinicalSafety';
import { formatCurrency, formatDate, formatDateTime } from '../../services/formatters';
import { PharmacyMedication, PrescriptionOrder } from '../../types/hospitalOps';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FormField, inputClassName } from '../../components/ui/FormField';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { Tabs } from '../../components/ui/Tabs';
import {
  filterInventoryItems,
  InventorySearchControls,
} from '../../components/hospital-ops/InventorySearchControls';

export function HospitalPharmacyPage() {
  const {
    activeData,
    activeRole,
    issuePaidDrugOrder,
    sendPrescriptionToCashier,
    restockMedication,
    addMedication,
  } = useHospitalOps();
  const perms = ROLE_PERMISSIONS[activeRole];
  const canIssueDispensary =
    activeRole === 'hospital_admin' || activeRole === 'pharmacist' || activeRole === 'lab_scientist';
  const [tab, setTab] = useState<'queue' | 'inventory'>('queue');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [dispenseError, setDispenseError] = useState<string | null>(null);
  const [allergyReviewTarget, setAllergyReviewTarget] = useState<{
    rx: PrescriptionOrder;
    issuedTo: 'patient' | 'receptionist';
    conflicts: Array<{ allergen: string; medicationName: string; reason: string }>;
  } | null>(null);
  const [overrideChecked, setOverrideChecked] = useState(false);

  const [restockTarget, setRestockTarget] = useState<PharmacyMedication | null>(null);
  const [restockQty, setRestockQty] = useState('100');
  const [restockBatch, setRestockBatch] = useState('');

  const [addMedOpen, setAddMedOpen] = useState(false);
  const [medName, setMedName] = useState('');
  const [genericName, setGenericName] = useState('');
  const [category, setCategory] = useState('Analgesic');
  const [dosageForm, setDosageForm] = useState<PharmacyMedication['dosageForm']>('Tablet');
  const [strength, setStrength] = useState('500 mg');
  const [batchNumber, setBatchNumber] = useState('BCH-2701A');
  const [expiryDate, setExpiryDate] = useState('2028-06-30');
  const [unitPrice, setUnitPrice] = useState('500');
  const [stockQuantity, setStockQuantity] = useState('100');
  const [reorderLevel, setReorderLevel] = useState('25');
  const [supplier, setSupplier] = useState('');

  const filteredMeds = useMemo(() => {
    if (!activeData) return [];
    return filterInventoryItems(activeData.medications, search, categoryFilter);
  }, [activeData, search, categoryFilter]);

  if (!activeData) return null;

  const canViewInventory = (activeData.inventoryVisibleRoles ?? ['hospital_admin']).includes(activeRole);
  const pendingRx = activeData.prescriptions.filter((r) => r.status === 'pending');
  const lowStockCount = activeData.medications.filter((m) => m.stockQuantity <= m.reorderLevel).length;

  const getRxPaymentState = (rx: PrescriptionOrder) => {
    const linkedInvoice = activeData.invoices.find(
      (inv) =>
        inv.id === rx.invoiceId ||
        inv.items.some((item) => item.category === 'Pharmacy' && item.referenceId === rx.id)
    );
    const isPaid = rx.paymentStatus === 'paid' || linkedInvoice?.status === 'paid';
    const receiptRef =
      rx.receiptNumber ||
      linkedInvoice?.payments[linkedInvoice.payments.length - 1]?.receiptNumber ||
      linkedInvoice?.invoiceNumber ||
      '';
    return { isPaid, linkedInvoice, receiptRef };
  };

  const executeIssue = (rxId: string, issuedTo: 'patient' | 'receptionist') => {
    setDispenseError(null);
    const res = issuePaidDrugOrder(rxId, issuedTo);
    if (!res.ok && res.error) {
      setDispenseError(res.error);
    }
  };

  const handleIssueClick = (rx: PrescriptionOrder, issuedTo: 'patient' | 'receptionist') => {
    if (!canIssueDispensary) return;
    const { isPaid } = getRxPaymentState(rx);
    if (!isPaid) {
      setDispenseError('UNPAID — DO NOT ISSUE. Direct patient to Reception / Cashier to complete payment first.');
      return;
    }
    const patient = activeData.patients.find((p) => p.id === rx.patientId);
    if (patient && patient.allergies.length > 0) {
      const conflicts = rx.items.flatMap((item) => {
        const med = activeData.medications.find((m) => m.id === item.medicationId);
        return checkDrugAllergyConflicts(patient.allergies, med);
      });
      if (conflicts.length > 0) {
        setOverrideChecked(false);
        setAllergyReviewTarget({ rx, issuedTo, conflicts });
        return;
      }
    }
    executeIssue(rx.id, issuedTo);
  };

  const handleRestock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockTarget) return;
    const qty = Number(restockQty);
    if (!qty || qty <= 0) return;
    restockMedication(restockTarget.id, qty, restockBatch);
    setRestockTarget(null);
    setRestockBatch('');
  };

  const handleAddMedication = (e: React.FormEvent) => {
    e.preventDefault();
    if (!medName.trim()) return;
    const sku = `PHM-${medName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase()}-${Math.floor(10 + Math.random() * 89)}`;
    addMedication({
      sku,
      name: medName.trim(),
      genericName: genericName.trim() || medName.trim(),
      category,
      dosageForm,
      strength: strength.trim() || 'Standard',
      batchNumber: batchNumber.trim() || 'BCH-NEW',
      expiryDate,
      unitPrice: Number(unitPrice) || 1,
      stockQuantity: Number(stockQuantity) || 0,
      reorderLevel: Number(reorderLevel) || 20,
      supplier: supplier.trim() || 'Approved Supplier',
    });
    setMedName('');
    setGenericName('');
    setAddMedOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`Pharmacy & Dispensary · ${pendingRx.length} pending Rx · ${lowStockCount} low-stock alerts`}
        title="Pharmacy & Inventory"
        description="Dispense incoming e-prescriptions with live stock deduction and automatic billing, monitor batch expiry dates, and restock medications."
        actions={
          perms.canManagePharmacy ? (
            <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setAddMedOpen(true)}>
              Add Medication
            </Button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 border border-slate-200 bg-slate-50 rounded-md px-3 py-1.5">
              <Lock className="w-3.5 h-3.5" />
              Read-only pharmacy stock
            </span>
          )
        }
      />

      {!canIssueDispensary ? (
        <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-md bg-slate-100 border border-slate-200 text-xs text-slate-700">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            <strong>View-only mode:</strong> Only Pharmacists, Lab Scientists, and Hospital Administrators can verify payment receipts and issue dispensary orders.
          </span>
        </div>
      ) : activeRole === 'lab_scientist' ? (
        <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>
            <strong>Dispensary Receipt Gate active:</strong> Verify the green <strong>PAID (Receipt #...)</strong> badge before releasing drugs to the patient or receptionist. Unpaid orders are locked.
          </span>
        </div>
      ) : null}

      {dispenseError ? (
        <div className="px-4 py-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-900 flex items-center justify-between gap-3">
          <span>{dispenseError}</span>
          <button type="button" onClick={() => setDispenseError(null)} className="font-semibold underline">
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <Tabs
            activeId={tab}
            onChange={setTab}
            items={[
              { id: 'queue', label: 'Dispensing Queue', count: pendingRx.length },
              { id: 'inventory', label: 'Drug Inventory', count: canViewInventory ? activeData.medications.length : undefined },
            ]}
          />
        </div>

        {tab === 'queue' ? (
          activeData.prescriptions.length === 0 ? (
            <EmptyState
              icon={<Pill className="w-5 h-5" />}
              title="No prescriptions in queue"
              description="e-Prescriptions submitted from the Clinical EMR appear here immediately."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {activeData.prescriptions.map((rx) => {
                const patient = activeData.patients.find((p) => p.id === rx.patientId);
                const totalEstimate = rx.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
                const { isPaid, linkedInvoice, receiptRef } = getRxPaymentState(rx);
                const isIssued = rx.status === 'dispensed' || rx.status === 'issued_to_receptionist';

                return (
                  <div key={rx.id} className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                        <span className="font-mono text-sm font-semibold text-[#0F172A]">{rx.rxNumber}</span>
                        {isPaid ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 px-2 py-0.5 rounded">
                            <ShieldCheck className="w-3 h-3" />
                            PAID {receiptRef ? `(Receipt #${receiptRef})` : ''}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-800 bg-red-50 border border-red-300 px-2 py-0.5 rounded">
                            <Lock className="w-3 h-3" />
                            UNPAID — DO NOT ISSUE
                          </span>
                        )}
                        {rx.source === 'walk_in_pos' ? (
                          <span className="text-[11px] font-medium text-blue-800 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                            Walk-In POS
                          </span>
                        ) : null}
                        <span className="text-sm font-medium text-slate-800">
                          {patient ? `${patient.firstName} ${patient.lastName}` : 'Unknown Patient'}
                        </span>
                        {patient && patient.allergies.length > 0 ? (
                          <span className="text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
                            Allergy: {patient.allergies.join(', ')}
                          </span>
                        ) : null}
                        <span className="text-xs text-slate-500">
                          · {rx.prescribedByDoctorName} · {formatDate(rx.prescribedAt, true)}
                        </span>
                      </div>
                      <ul className="space-y-1 text-xs text-slate-700">
                        {rx.items.map((item, idx) => {
                          const stockMed = activeData.medications.find((m) => m.id === item.medicationId);
                          const insufficient = rx.status === 'pending' && stockMed && stockMed.stockQuantity < item.quantity;
                          return (
                            <li key={idx} className="flex flex-wrap items-center gap-x-2">
                              <span className="font-medium text-[#0F172A]">{item.medicationName}</span>
                              <span>— {item.dosage}, {item.frequency}</span>
                              <span className="font-mono text-slate-500">× {item.quantity}</span>
                              {insufficient ? (
                                <span className="text-red-700 font-medium">
                                  (Only {stockMed.stockQuantity} in stock)
                                </span>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                      {rx.notes ? <p className="text-xs text-slate-500">Note: {rx.notes}</p> : null}
                      {isIssued ? (
                        <p className="text-xs text-emerald-800 bg-emerald-50/70 border border-emerald-200 rounded px-2.5 py-1 inline-block">
                          Issued to <strong>{rx.issuedTo === 'receptionist' ? 'Receptionist' : 'Patient'}</strong> by {rx.issuedBy || rx.dispensedBy || 'Staff'} · {formatDateTime(rx.issuedAt || rx.dispensedAt || rx.prescribedAt)}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-col sm:flex-row lg:flex-col items-end gap-2 shrink-0">
                      <div className="text-right">
                        <p className="font-mono text-sm font-semibold text-[#0F172A]">
                          {formatCurrency(totalEstimate, activeData.currency)}
                        </p>
                        <StatusIndicator
                          status={isIssued ? 'active' : isPaid ? 'active' : 'past_due'}
                          customLabel={
                            isIssued
                              ? rx.status === 'issued_to_receptionist'
                                ? 'Issued'
                                : 'Dispensed'
                              : isPaid
                              ? 'Ready to Issue'
                              : 'Locked (Unpaid)'
                          }
                          compact
                        />
                      </div>

                      {rx.status === 'pending' && canIssueDispensary ? (
                        isPaid ? (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="primary"
                              icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                              onClick={() => handleIssueClick(rx, 'receptionist')}
                            >
                              Issue Drugs to Receptionist / Patient
                            </Button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {!linkedInvoice && perms.canManagePharmacy ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={<Receipt className="w-3.5 h-3.5" />}
                                onClick={() => sendPrescriptionToCashier(rx.id)}
                              >
                                Send to Cashier
                              </Button>
                            ) : linkedInvoice ? (
                              <span className="text-[11px] font-mono text-amber-800 bg-amber-50 border border-amber-200 px-2 py-1 rounded">
                                Awaiting {linkedInvoice.invoiceNumber}
                              </span>
                            ) : null}
                            <Button size="sm" variant="secondary" disabled icon={<Lock className="w-3.5 h-3.5" />}>
                              Payment Required
                            </Button>
                          </div>
                        )
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : !canViewInventory ? (
          <div className="p-10 text-center space-y-2.5">
            <div className="w-10 h-10 rounded-full bg-red-50 border border-red-200 text-red-700 flex items-center justify-center mx-auto">
              <EyeOff className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-[#0F172A]">
              Inventory visibility restricted by Hospital Administrator
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              The Hospital Administrator has disabled inventory and price list visibility for your role.
            </p>
          </div>
        ) : (
          <div>
            <InventorySearchControls
              medications={activeData.medications}
              query={search}
              onQueryChange={setSearch}
              selectedCategory={categoryFilter}
              onCategoryChange={setCategoryFilter}
              filteredCount={filteredMeds.length}
            />
            {filteredMeds.length === 0 ? (
              <EmptyState
                icon={<Pill className="w-5 h-5" />}
                title={activeData.medications.length === 0 ? 'No medications in inventory yet' : 'No matching medications'}
                description={
                  activeData.medications.length === 0
                    ? 'Add medications with batch numbers, expiry dates, and NGN unit prices to start dispensing e-prescriptions.'
                    : 'Adjust your search query or category filter to locate stock items.'
                }
                action={
                  perms.canManagePharmacy && activeData.medications.length === 0 ? (
                    <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setAddMedOpen(true)}>
                      Add First Medication
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                      <th className="py-3 px-5">Medication &amp; Category</th>
                      <th className="py-3 px-3 hidden md:table-cell">Batch / Expiry</th>
                      <th className="py-3 px-3 text-right">Unit Price ({activeData.currency})</th>
                      <th className="py-3 px-3 text-right">In Stock</th>
                      <th className="py-3 px-3">Stock Level</th>
                      <th className="py-3 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[13.5px]">
                    {filteredMeds.map((med) => {
                      const outOfStock = med.stockQuantity <= 0;
                      const low = !outOfStock && med.stockQuantity <= med.reorderLevel;
                      return (
                        <tr key={med.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-5">
                            <p className="font-medium text-[#0F172A]">
                              {med.name} <span className="text-slate-500 font-normal">{med.strength}</span>
                            </p>
                            <p className="text-xs text-slate-500">
                              {med.genericName} · {med.category} · {med.dosageForm} · <span className="font-mono">{med.sku}</span>
                            </p>
                          </td>
                          <td className="py-3 px-3 font-mono text-xs text-slate-600 hidden md:table-cell">
                            <p>{med.batchNumber}</p>
                            <p className="text-slate-400">Exp {formatDate(med.expiryDate)}</p>
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-sm font-semibold tabular-nums text-[#0F172A]">
                            {formatCurrency(med.unitPrice, activeData.currency)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-xs tabular-nums font-semibold text-[#0F172A]">
                            {med.stockQuantity}
                          </td>
                          <td className="py-3 px-3">
                            {outOfStock ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                                Out of Stock
                              </span>
                            ) : low ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Low Stock ({med.stockQuantity})
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                                Optimal
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-5 text-right">
                            {perms.canManagePharmacy ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                  setRestockTarget(med);
                                  setRestockQty('100');
                                  setRestockBatch(med.batchNumber);
                                }}
                              >
                                + Restock
                              </Button>
                            ) : (
                              <span className="text-xs text-slate-400">View only</span>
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
        )}
      </div>

      {/* Restock Modal */}
      <Modal
        open={Boolean(restockTarget)}
        onClose={() => setRestockTarget(null)}
        size="sm"
        title="Restock Medication"
        description={restockTarget ? `${restockTarget.name} ${restockTarget.strength} (current stock: ${restockTarget.stockQuantity})` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRestockTarget(null)}>Cancel</Button>
            <Button variant="primary" onClick={handleRestock}>Confirm Restock</Button>
          </>
        }
      >
        <form onSubmit={handleRestock} className="space-y-4">
          <FormField label="Quantity to add" htmlFor="rs-qty" required>
            <input id="rs-qty" type="number" min={1} value={restockQty} onChange={(e) => setRestockQty(e.target.value)} className={`${inputClassName} font-mono tabular-nums`} />
          </FormField>
          <FormField label="Batch number" htmlFor="rs-batch">
            <input id="rs-batch" type="text" value={restockBatch} onChange={(e) => setRestockBatch(e.target.value)} className={`${inputClassName} font-mono`} />
          </FormField>
        </form>
      </Modal>

      {/* Add Medication Modal */}
      <Modal
        open={addMedOpen}
        onClose={() => setAddMedOpen(false)}
        size="md"
        title="Add New Medication"
        description="Adds a new SKU to this hospital's live pharmacy inventory."
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddMedOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleAddMedication}>Add to Inventory</Button>
          </>
        }
      >
        <form onSubmit={handleAddMedication} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Brand / Drug name" htmlFor="md-name" required>
              <input id="md-name" type="text" value={medName} onChange={(e) => setMedName(e.target.value)} placeholder="Azithromycin" className={inputClassName} />
            </FormField>
            <FormField label="Generic name" htmlFor="md-gen">
              <input id="md-gen" type="text" value={genericName} onChange={(e) => setGenericName(e.target.value)} placeholder="Azithromycin dihydrate" className={inputClassName} />
            </FormField>
            <FormField label="Category" htmlFor="md-cat">
              <input id="md-cat" type="text" value={category} onChange={(e) => setCategory(e.target.value)} className={inputClassName} />
            </FormField>
            <FormField label="Dosage form" htmlFor="md-form">
              <select id="md-form" value={dosageForm} onChange={(e) => setDosageForm(e.target.value as PharmacyMedication['dosageForm'])} className={inputClassName}>
                <option>Tablet</option>
                <option>Capsule</option>
                <option>Syrup</option>
                <option>Injection</option>
                <option>Inhaler</option>
                <option>IV Fluid</option>
                <option>Consumable</option>
              </select>
            </FormField>
            <FormField label="Strength" htmlFor="md-str">
              <input id="md-str" type="text" value={strength} onChange={(e) => setStrength(e.target.value)} className={inputClassName} />
            </FormField>
            <FormField label={`Unit price (${activeData.currency})`} htmlFor="md-pr">
              <input id="md-pr" type="number" min={0} step="0.5" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} className={`${inputClassName} font-mono tabular-nums`} />
            </FormField>
            <FormField label="Opening stock" htmlFor="md-stk">
              <input id="md-stk" type="number" min={0} value={stockQuantity} onChange={(e) => setStockQuantity(e.target.value)} className={`${inputClassName} font-mono tabular-nums`} />
            </FormField>
            <FormField label="Reorder level" htmlFor="md-reo">
              <input id="md-reo" type="number" min={1} value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} className={`${inputClassName} font-mono tabular-nums`} />
            </FormField>
            <FormField label="Batch number" htmlFor="md-bch">
              <input id="md-bch" type="text" value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} className={`${inputClassName} font-mono`} />
            </FormField>
            <FormField label="Expiry date" htmlFor="md-exp">
              <input id="md-exp" type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className={`${inputClassName} font-mono`} />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Supplier" htmlFor="md-sup">
                <input id="md-sup" type="text" value={supplier} onChange={(e) => setSupplier(e.target.value)} className={inputClassName} />
              </FormField>
            </div>
          </div>
        </form>
      </Modal>

      {/* Drug-Allergy Conflict Dispensing Override Modal */}
      <Modal
        open={Boolean(allergyReviewTarget)}
        onClose={() => setAllergyReviewTarget(null)}
        size="md"
        title="Drug–Allergy Safety Warning"
        description={
          allergyReviewTarget
            ? `Conflict detected prior to dispensing prescription ${allergyReviewTarget.rx.rxNumber}.`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setAllergyReviewTarget(null)}>
              Cancel Dispense
            </Button>
            <Button
              variant="danger"
              disabled={!overrideChecked}
              onClick={() => {
                if (!allergyReviewTarget) return;
                const { rx, issuedTo } = allergyReviewTarget;
                setAllergyReviewTarget(null);
                executeIssue(rx.id, issuedTo);
              }}
            >
              Confirm Override &amp; Dispense
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-xs text-red-950">
          <div className="p-3.5 bg-red-50 border border-red-200 rounded-md space-y-2">
            <div className="flex items-center gap-2 font-semibold text-red-900">
              <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" />
              <span>Potentially hazardous cross-reactivity detected</span>
            </div>
            {allergyReviewTarget?.conflicts.map((c, idx) => (
              <p key={idx} className="text-red-800 leading-relaxed">
                <strong>{c.medicationName}</strong> conflicts with documented allergy{' '}
                <strong>{c.allergen}</strong> — {c.reason}
              </p>
            ))}
          </div>
          <label className="flex items-start gap-2.5 cursor-pointer text-slate-800">
            <input
              type="checkbox"
              checked={overrideChecked}
              onChange={(e) => setOverrideChecked(e.target.checked)}
              className="mt-0.5 rounded border-slate-400"
            />
            <span>
              I have verified this override with the prescribing physician and confirm it is clinically safe to dispense.
            </span>
          </label>
        </div>
      </Modal>
    </div>
  );
}
