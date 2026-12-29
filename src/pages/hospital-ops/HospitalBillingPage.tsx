import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  Download,
  EyeOff,
  Lock,
  Minus,
  Plus,
  Receipt,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { ROLE_PERMISSIONS } from '../../services/clinicalSafety';
import { NIGERIAN_HMO_PROVIDERS } from '../../services/hospitalOpsStorage';
import { downloadCsv, formatCurrency, formatDate, formatDateTime } from '../../services/formatters';
import {
  BillingInvoice,
  HospitalPatient,
  InsuranceProvider,
  InvoiceLineItem,
  PaymentMethod,
} from '../../types/hospitalOps';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FormField, inputClassName } from '../../components/ui/FormField';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { Tabs } from '../../components/ui/Tabs';
import { ReceiptPrintModal } from '../../components/hospital-ops/PrintableDocumentModal';
import {
  filterInventoryItems,
  InventorySearchControls,
} from '../../components/hospital-ops/InventorySearchControls';

export function HospitalBillingPage() {
  const {
    activeHospital,
    activeData,
    activeRole,
    collectInvoicePayment,
    updateInvoiceHmo,
    addManualCharge,
    createWalkInDrugSale,
  } = useHospitalOps();
  const perms = ROLE_PERMISSIONS[activeRole];
  const [pageTab, setPageTab] = useState<'invoices' | 'pos' | 'inventory' | 'shift_log'>('invoices');
  const [statusFilter, setStatusFilter] = useState<'all' | BillingInvoice['status']>('all');

  const [payTarget, setPayTarget] = useState<BillingInvoice | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('POS Card');
  const [payRef, setPayRef] = useState('');
  const [payError, setPayError] = useState('');

  const [chargeOpen, setChargeOpen] = useState(false);
  const [chargePatientId, setChargePatientId] = useState('');
  const [chargeCategory, setChargeCategory] = useState<InvoiceLineItem['category']>('Procedure');
  const [chargeDesc, setChargeDesc] = useState('');
  const [chargeQty, setChargeQty] = useState('1');
  const [chargePrice, setChargePrice] = useState('');

  const [receiptInvoiceId, setReceiptInvoiceId] = useState<string | null>(null);
  const [receiptStampText, setReceiptStampText] = useState<string | undefined>(undefined);

  const [hmoTarget, setHmoTarget] = useState<BillingInvoice | null>(null);
  const [hmoAuthCode, setHmoAuthCode] = useState('');
  const [hmoPercent, setHmoPercent] = useState('90');

  // Walk-In Drug Sale / POS State
  const [posPatientMode, setPosPatientMode] = useState<'existing' | 'new'>('existing');
  const [posPatientSearch, setPosPatientSearch] = useState('');
  const [posPatientId, setPosPatientId] = useState('');
  const [newPtFirst, setNewPtFirst] = useState('');
  const [newPtLast, setNewPtLast] = useState('');
  const [newPtGender, setNewPtGender] = useState<HospitalPatient['gender']>('Female');
  const [newPtPhone, setNewPtPhone] = useState('');
  const [newPtDob, setNewPtDob] = useState('1995-01-01');
  const [newPtHmo, setNewPtHmo] = useState<InsuranceProvider>('Self-Pay');
  const [posMedSearch, setPosMedSearch] = useState('');
  const [posMedCategory, setPosMedCategory] = useState('All');
  const [posCart, setPosCart] = useState<Array<{ medicationId: string; quantity: number }>>([]);
  const [posPayMethod, setPosPayMethod] = useState<PaymentMethod>('Cash');
  const [posRefNote, setPosRefNote] = useState('');
  const [posError, setPosError] = useState<string | null>(null);

  // Live Inventory Search Tab
  const [invSearch, setInvSearch] = useState('');
  const [invCategory, setInvCategory] = useState('All');

  const summary = useMemo(() => {
    const invoices = activeData?.invoices ?? [];
    const grossBilled = invoices.reduce((s, i) => s + i.subtotal, 0);
    const collected = invoices.reduce((s, i) => s + i.totalPaid, 0);
    const hmoClaims = invoices.reduce((s, i) => s + i.hmoPortion, 0);
    const due = invoices.reduce((s, i) => s + i.balanceDue, 0);
    return { grossBilled, collected, hmoClaims, due };
  }, [activeData]);

  const filtered = useMemo(
    () =>
      (activeData?.invoices ?? []).filter((inv) =>
        statusFilter === 'all' ? true : inv.status === statusFilter
      ),
    [activeData, statusFilter]
  );

  const receiptInvoice = useMemo(
    () => (activeData?.invoices ?? []).find((i) => i.id === receiptInvoiceId) ?? null,
    [activeData, receiptInvoiceId]
  );

  const posFilteredPatients = useMemo(() => {
    const pts = activeData?.patients ?? [];
    const q = posPatientSearch.trim().toLowerCase();
    if (!q) return pts;
    return pts.filter(
      (p) =>
        `${p.firstName} ${p.lastName}`.toLowerCase().includes(q) ||
        p.mrn.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q)
    );
  }, [activeData, posPatientSearch]);

  const posFilteredMeds = useMemo(() => {
    return filterInventoryItems(activeData?.medications ?? [], posMedSearch, posMedCategory);
  }, [activeData, posMedSearch, posMedCategory]);

  const liveFilteredMeds = useMemo(() => {
    return filterInventoryItems(activeData?.medications ?? [], invSearch, invCategory);
  }, [activeData, invSearch, invCategory]);

  if (!activeHospital || !activeData) return null;

  const currency = activeData.currency;

  const handleExportCsv = () => {
    downloadCsv(
      `${activeData.tenantCode}-billing-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Invoice Number',
        'Patient Name',
        'MRN',
        'Payer Type',
        'HMO Coverage %',
        'HMO Auth Code',
        `Gross Total (${currency})`,
        `HMO Share (${currency})`,
        `Amount Paid (${currency})`,
        `Balance Due (${currency})`,
        'Status',
        'Created At',
      ],
      filtered.map((inv) => {
        const pt = activeData.patients.find((p) => p.id === inv.patientId);
        return [
          inv.invoiceNumber,
          pt ? `${pt.firstName} ${pt.lastName}` : 'Unknown',
          pt?.mrn ?? '',
          inv.insuranceProvider,
          inv.hmoCoveragePercent,
          inv.hmoAuthCode ?? '',
          inv.subtotal,
          inv.hmoPortion,
          inv.totalPaid,
          inv.balanceDue,
          inv.status,
          inv.createdAt,
        ];
      })
    );
  };

  const openPay = (inv: BillingInvoice) => {
    setPayTarget(inv);
    setPayAmount(String(inv.balanceDue));
    setPayMethod(inv.insuranceProvider !== 'Self-Pay' ? 'HMO Coverage' : 'POS Card');
    setPayRef('');
    setPayError('');
  };

  const handlePay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const res = collectInvoicePayment(payTarget.id, {
      amount: Number(payAmount),
      method: payMethod,
      referenceNote: payRef.trim() || undefined,
    });
    if (!res.ok) {
      setPayError(res.error ?? 'Could not record payment.');
      return;
    }
    const id = payTarget.id;
    setPayTarget(null);
    setReceiptStampText(undefined);
    setReceiptInvoiceId(id);
  };

  const canViewInventory = (activeData.inventoryVisibleRoles ?? ['hospital_admin']).includes(activeRole);
  const canUsePos = activeRole === 'hospital_admin' || activeRole === 'receptionist_cashier';
  const posShiftLogs = activeData.posShiftLogs ?? [];

  const posCartTotal = posCart.reduce((sum, line) => {
    const med = activeData.medications.find((m) => m.id === line.medicationId);
    return sum + (med ? med.unitPrice * line.quantity : 0);
  }, 0);

  const addToPosCart = (medicationId: string) => {
    const med = activeData.medications.find((m) => m.id === medicationId);
    if (!med || med.stockQuantity <= 0) return;
    setPosError(null);
    setPosCart((prev) => {
      const existing = prev.find((item) => item.medicationId === medicationId);
      if (existing) {
        if (existing.quantity >= med.stockQuantity) return prev;
        return prev.map((item) =>
          item.medicationId === medicationId ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { medicationId, quantity: 1 }];
    });
  };

  const updateCartQty = (medicationId: string, nextQty: number) => {
    const med = activeData.medications.find((m) => m.id === medicationId);
    if (!med) return;
    if (nextQty <= 0) {
      setPosCart((prev) => prev.filter((item) => item.medicationId !== medicationId));
      return;
    }
    const clamped = Math.min(nextQty, med.stockQuantity);
    setPosCart((prev) =>
      prev.map((item) => (item.medicationId === medicationId ? { ...item, quantity: clamped } : item))
    );
  };

  const handleCompletePosSale = () => {
    setPosError(null);
    if (posCart.length === 0) {
      setPosError('Add at least one drug or consumable to the POS cart.');
      return;
    }
    const res = createWalkInDrugSale({
      patientId: posPatientMode === 'existing' ? posPatientId : undefined,
      newPatient:
        posPatientMode === 'new'
          ? {
              firstName: newPtFirst,
              lastName: newPtLast,
              gender: newPtGender,
              phone: newPtPhone,
              dateOfBirth: newPtDob,
              insuranceProvider: newPtHmo,
            }
          : undefined,
      items: posCart,
      paymentMethod: posPayMethod,
      referenceNote: posRefNote,
    });
    if (!res.ok) {
      setPosError(res.error ?? 'Could not complete walk-in sale.');
      return;
    }
    setPosCart([]);
    setPosRefNote('');
    setNewPtFirst('');
    setNewPtLast('');
    setNewPtPhone('');
    if (res.invoiceId) {
      setReceiptStampText('PAID — PRESENT AT DISPENSARY');
      setReceiptInvoiceId(res.invoiceId);
    }
  };

  const handleAddCharge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chargePatientId || !chargeDesc.trim() || Number(chargePrice) <= 0) return;
    addManualCharge(chargePatientId, {
      category: chargeCategory,
      description: chargeDesc.trim(),
      quantity: Number(chargeQty) || 1,
      unitPrice: Number(chargePrice),
    });
    setChargeDesc('');
    setChargePrice('');
    setChargeQty('1');
    setChargeOpen(false);
  };

  const openHmoEditor = (inv: BillingInvoice) => {
    setHmoTarget(inv);
    setHmoAuthCode(inv.hmoAuthCode ?? '');
    setHmoPercent(String(inv.hmoCoveragePercent));
  };

  const handleSaveHmo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hmoTarget) return;
    updateInvoiceHmo(hmoTarget.id, hmoAuthCode, Number(hmoPercent));
    setHmoTarget(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`Revenue Cycle & Cashier · Currency: ${currency}`}
        title="Billing, Cashier & HMO"
        description="Review auto-aggregated clinical, lab, pharmacy, and bed charges, track HMO coverage vs. self-pay balances, collect payments, and issue itemized receipts."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" icon={<Download className="w-4 h-4" />} onClick={handleExportCsv}>
              Export CSV
            </Button>
            {perms.canManageBilling ? (
              <Button
                variant="primary"
                icon={<Plus className="w-4 h-4" />}
                onClick={() => {
                  setChargePatientId(activeData.patients[0]?.id ?? '');
                  setChargeOpen(true);
                }}
              >
                Add Manual Charge
              </Button>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 border border-slate-200 bg-slate-50 rounded-md px-3 py-1.5">
                <Lock className="w-3.5 h-3.5" />
                Read-only billing view
              </span>
            )}
          </div>
        }
      />

      {!perms.canManageBilling ? (
        <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-md bg-slate-100 border border-slate-200 text-xs text-slate-700">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            <strong>View-only mode:</strong> Only Cashier / Reception staff and Hospital Administrators can collect payments, post manual charges, or modify HMO co-pay splits.
          </span>
        </div>
      ) : null}

      {/* Financial Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 lg:grid-cols-4 overflow-hidden">
        {[
          { label: 'Gross billed', value: formatCurrency(summary.grossBilled, currency) },
          { label: 'Payments collected', value: formatCurrency(summary.collected, currency) },
          { label: 'HMO claimable', value: formatCurrency(summary.hmoClaims, currency) },
          { label: 'Patient balance due', value: formatCurrency(summary.due, currency) },
        ].map((item, idx) => (
          <div
            key={item.label}
            className={`p-5 ${idx % 2 === 1 ? 'border-l border-slate-200' : idx > 0 ? 'lg:border-l lg:border-slate-200' : ''} ${
              idx >= 2 ? 'border-t border-slate-200 lg:border-t-0' : ''
            }`}
          >
            <p className="text-xs font-medium text-slate-500">{item.label}</p>
            <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {/* Navigation Tabs */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 pt-2 border-b border-slate-200">
          <Tabs
            activeId={pageTab}
            onChange={setPageTab}
            items={[
              { id: 'invoices', label: 'Invoices & HMO', count: activeData.invoices.length },
              { id: 'pos', label: 'Walk-In Drug Sale / POS', count: posCart.reduce((s, i) => s + i.quantity, 0) },
              { id: 'inventory', label: 'Live Inventory & Prices', count: canViewInventory ? activeData.medications.length : undefined },
              { id: 'shift_log', label: 'POS Shift Log', count: posShiftLogs.length },
            ]}
          />
        </div>

        {pageTab === 'invoices' ? (
          <>
            <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
                {(['all', 'unpaid', 'partially_paid', 'paid'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={`px-3 py-1.5 text-xs font-medium rounded capitalize transition-colors whitespace-nowrap ${
                      statusFilter === s ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {s.replace(/_/g, ' ')}
                  </button>
                ))}
              </div>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {filtered.length} invoices
              </span>
            </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Receipt className="w-5 h-5" />}
            title="No invoices found"
            description="Charges from consultations, laboratory, pharmacy, and admissions automatically generate invoices here."
            action={
              perms.canManageBilling && activeData.patients.length > 0 ? (
                <Button
                  variant="primary"
                  icon={<Plus className="w-4 h-4" />}
                  onClick={() => {
                    setChargePatientId(activeData.patients[0]?.id ?? '');
                    setChargeOpen(true);
                  }}
                >
                  Add Manual Charge
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                  <th className="py-3 px-5">Invoice &amp; Patient</th>
                  <th className="py-3 px-3 hidden md:table-cell">Payer / HMO</th>
                  <th className="py-3 px-3 text-right">Subtotal</th>
                  <th className="py-3 px-3 text-right hidden lg:table-cell">HMO Share</th>
                  <th className="py-3 px-3 text-right">Paid</th>
                  <th className="py-3 px-3 text-right">Balance</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13.5px]">
                {filtered.map((inv) => {
                  const patient = activeData.patients.find((p) => p.id === inv.patientId);
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-5">
                        <p className="font-mono text-xs font-semibold text-[#0F172A]">{inv.invoiceNumber}</p>
                        <p className="text-sm font-medium text-slate-800">
                          {patient ? `${patient.firstName} ${patient.lastName}` : 'Unknown'}
                        </p>
                        <p className="text-xs text-slate-500">{inv.items.length} line item(s)</p>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-700 hidden md:table-cell">
                        <p className="font-medium">{inv.insuranceProvider}</p>
                        {inv.insuranceProvider !== 'Self-Pay' ? (
                          <>
                            <p className="text-slate-500">
                              {inv.hmoCoveragePercent}% HMO / {100 - inv.hmoCoveragePercent}% Co-pay
                            </p>
                            {inv.hmoAuthCode ? (
                              <p className="font-mono text-[11px] text-slate-500">
                                Auth: {inv.hmoAuthCode}
                              </p>
                            ) : null}
                          </>
                        ) : (
                          <p className="text-slate-400">100% self-pay</p>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-[#0F172A]">
                        {formatCurrency(inv.subtotal, currency)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-slate-600 hidden lg:table-cell">
                        {formatCurrency(inv.hmoPortion, currency)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-emerald-700">
                        {formatCurrency(inv.totalPaid, currency)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums font-semibold text-[#0F172A]">
                        {formatCurrency(inv.balanceDue, currency)}
                      </td>
                      <td className="py-3.5 px-3">
                        <StatusIndicator
                          status={
                            inv.status === 'paid'
                              ? 'active'
                              : inv.status === 'partially_paid'
                              ? 'expiring'
                              : 'past_due'
                          }
                          customLabel={inv.status.replace(/_/g, ' ')}
                          compact
                        />
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                        {perms.canManageBilling && inv.insuranceProvider !== 'Self-Pay' ? (
                          <button
                            type="button"
                            onClick={() => openHmoEditor(inv)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-[#0F172A] hover:underline"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            HMO
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            setReceiptStampText(undefined);
                            setReceiptInvoiceId(inv.id);
                          }}
                          className="text-xs font-medium text-slate-700 hover:underline"
                        >
                          Receipt
                        </button>
                        {inv.balanceDue > 0 && perms.canManageBilling ? (
                          <Button
                            size="sm"
                            variant="primary"
                            icon={<CreditCard className="w-3.5 h-3.5" />}
                            onClick={() => openPay(inv)}
                          >
                            Collect
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
          </>
        ) : null}

        {/* WALK-IN DRUG SALE / POS TAB */}
        {pageTab === 'pos' ? (
          !canUsePos ? (
            <div className="p-8 text-center space-y-2">
              <Lock className="w-6 h-6 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-[#0F172A]">Cashier / Reception Access Only</p>
              <p className="text-xs text-slate-500">
                Only Reception / Cashier and Hospital Administrators can process walk-in drug sales and issue POS payment receipts.
              </p>
            </div>
          ) : !canViewInventory ? (
            <div className="p-10 text-center space-y-2.5">
              <div className="w-10 h-10 rounded-full bg-red-50 border border-red-200 text-red-700 flex items-center justify-center mx-auto">
                <EyeOff className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-[#0F172A]">
                Inventory visibility restricted by Hospital Administrator
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Ask your Hospital Administrator to enable inventory and price list visibility for your role in Catalog &amp; Prices.
              </p>
            </div>
          ) : (
            <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Patient Selection & Live Stock Search */}
              <div className="lg:col-span-7 space-y-5">
                {/* Patient Card */}
                <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                      1. Select or Quick-Register Patient
                    </h3>
                    <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md">
                      <button
                        type="button"
                        onClick={() => setPosPatientMode('existing')}
                        className={`px-2.5 py-1 text-xs font-medium rounded ${
                          posPatientMode === 'existing' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
                        }`}
                      >
                        Existing Patient
                      </button>
                      <button
                        type="button"
                        onClick={() => setPosPatientMode('new')}
                        className={`px-2.5 py-1 text-xs font-medium rounded inline-flex items-center gap-1 ${
                          posPatientMode === 'new' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
                        }`}
                      >
                        <UserPlus className="w-3 h-3" />
                        Quick-Register
                      </button>
                    </div>
                  </div>

                  {posPatientMode === 'existing' ? (
                    <div className="space-y-2">
                      <input
                        type="search"
                        value={posPatientSearch}
                        onChange={(e) => setPosPatientSearch(e.target.value)}
                        placeholder="Search by patient name, MRN, or phone..."
                        className={inputClassName}
                      />
                      <select
                        value={posPatientId}
                        onChange={(e) => setPosPatientId(e.target.value)}
                        className={inputClassName}
                      >
                        <option value="">Choose existing patient...</option>
                        {posFilteredPatients.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.firstName} {p.lastName} — {p.mrn} ({p.insuranceProvider})
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <FormField label="First Name" htmlFor="pos-fn" required>
                        <input
                          id="pos-fn"
                          type="text"
                          value={newPtFirst}
                          onChange={(e) => setNewPtFirst(e.target.value)}
                          placeholder="Chinedu"
                          className={inputClassName}
                        />
                      </FormField>
                      <FormField label="Last Name" htmlFor="pos-ln" required>
                        <input
                          id="pos-ln"
                          type="text"
                          value={newPtLast}
                          onChange={(e) => setNewPtLast(e.target.value)}
                          placeholder="Okafor"
                          className={inputClassName}
                        />
                      </FormField>
                      <FormField label="Phone" htmlFor="pos-ph" required>
                        <input
                          id="pos-ph"
                          type="tel"
                          value={newPtPhone}
                          onChange={(e) => setNewPtPhone(e.target.value)}
                          placeholder="0803 000 0000"
                          className={inputClassName}
                        />
                      </FormField>
                      <FormField label="Gender" htmlFor="pos-gd">
                        <select
                          id="pos-gd"
                          value={newPtGender}
                          onChange={(e) => setNewPtGender(e.target.value as HospitalPatient['gender'])}
                          className={inputClassName}
                        >
                          <option value="Female">Female</option>
                          <option value="Male">Male</option>
                          <option value="Other">Other</option>
                        </select>
                      </FormField>
                      <FormField label="Date of Birth" htmlFor="pos-dob">
                        <input
                          id="pos-dob"
                          type="date"
                          value={newPtDob}
                          onChange={(e) => setNewPtDob(e.target.value)}
                          className={inputClassName}
                        />
                      </FormField>
                      <FormField label="Payer / HMO" htmlFor="pos-hmo">
                        <select
                          id="pos-hmo"
                          value={newPtHmo}
                          onChange={(e) => setNewPtHmo(e.target.value as InsuranceProvider)}
                          className={inputClassName}
                        >
                          {NIGERIAN_HMO_PROVIDERS.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </FormField>
                    </div>
                  )}
                </div>

                {/* Live Inventory Search */}
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    2. Add Drugs / Consumables to Cart
                  </h3>
                  <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                    <InventorySearchControls
                      medications={activeData.medications}
                      query={posMedSearch}
                      onQueryChange={setPosMedSearch}
                      selectedCategory={posMedCategory}
                      onCategoryChange={setPosMedCategory}
                      filteredCount={posFilteredMeds.length}
                    />
                  </div>
                  {posFilteredMeds.length === 0 ? (
                    <div className="border border-dashed border-slate-300 rounded-md p-6 text-center text-xs text-slate-500">
                      No matching inventory items. Ask Hospital Admin to stock drugs or consumables in Catalog &amp; Prices.
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-80 overflow-y-auto">
                      {posFilteredMeds.map((med) => {
                        const outOfStock = med.stockQuantity <= 0;
                        return (
                          <div
                            key={med.id}
                            className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-[#0F172A] truncate">
                                {med.name} <span className="font-normal text-slate-500">{med.strength}</span>
                              </p>
                              <p className="text-xs text-slate-500">
                                <span className="font-mono">{med.sku}</span> · {med.dosageForm} ·{' '}
                                <span className={outOfStock ? 'text-red-600 font-semibold' : ''}>
                                  {med.stockQuantity} in stock
                                </span>
                              </p>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                                {formatCurrency(med.unitPrice, currency)}
                              </span>
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={outOfStock}
                                icon={<Plus className="w-3.5 h-3.5" />}
                                onClick={() => addToPosCart(med.id)}
                              >
                                Add
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Right: POS Cart & Checkout */}
              <div className="lg:col-span-5">
                <div className="border border-slate-200 rounded-lg p-5 space-y-4 bg-white sticky top-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#0F172A] inline-flex items-center gap-2">
                      <ShoppingCart className="w-4 h-4 text-slate-600" />
                      Walk-In Sale Cart
                    </h3>
                    <span className="font-mono text-xs text-slate-500">
                      {posCart.reduce((s, i) => s + i.quantity, 0)} unit(s)
                    </span>
                  </div>

                  {posCart.length === 0 ? (
                    <div className="border border-dashed border-slate-200 rounded-md py-8 text-center text-xs text-slate-500">
                      Cart is empty. Select drugs or consumables from inventory on the left.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-md max-h-64 overflow-y-auto">
                      {posCart.map((line) => {
                        const med = activeData.medications.find((m) => m.id === line.medicationId);
                        if (!med) return null;
                        return (
                          <div key={line.medicationId} className="p-3 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#0F172A] truncate">
                                {med.name} {med.strength}
                              </p>
                              <p className="font-mono text-[11px] text-slate-500">
                                {formatCurrency(med.unitPrice, currency)} each · {med.stockQuantity} avail
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => updateCartQty(line.medicationId, line.quantity - 1)}
                                className="p-1 rounded border border-slate-200 hover:bg-slate-100"
                                aria-label="Decrease quantity"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="w-7 text-center font-mono text-xs font-semibold tabular-nums">
                                {line.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQty(line.medicationId, line.quantity + 1)}
                                className="p-1 rounded border border-slate-200 hover:bg-slate-100"
                                aria-label="Increase quantity"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => updateCartQty(line.medicationId, 0)}
                                className="p-1 text-slate-400 hover:text-red-600 ml-1"
                                aria-label="Remove item"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-700">Total Payable</span>
                    <span className="text-xl font-bold font-mono tabular-nums text-[#0F172A]">
                      {formatCurrency(posCartTotal, currency)}
                    </span>
                  </div>

                  <div className="space-y-3">
                    <FormField label="Payment Method" htmlFor="pos-method" required>
                      <select
                        id="pos-method"
                        value={posPayMethod}
                        onChange={(e) => setPosPayMethod(e.target.value as PaymentMethod)}
                        className={inputClassName}
                      >
                        <option value="Cash">Cash</option>
                        <option value="POS Card">POS Card</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="HMO Coverage">HMO Coverage</option>
                      </select>
                    </FormField>
                    <FormField label="Reference / Note (optional)" htmlFor="pos-ref">
                      <input
                        id="pos-ref"
                        type="text"
                        value={posRefNote}
                        onChange={(e) => setPosRefNote(e.target.value)}
                        placeholder="POS slip or transfer ref..."
                        className={inputClassName}
                      />
                    </FormField>
                  </div>

                  {posError ? (
                    <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                      {posError}
                    </p>
                  ) : null}

                  <Button
                    variant="primary"
                    className="w-full justify-center"
                    icon={<Receipt className="w-4 h-4" />}
                    onClick={handleCompletePosSale}
                    disabled={posCart.length === 0}
                  >
                    Complete Payment &amp; Print Receipt
                  </Button>
                  <p className="text-[11px] text-slate-500 text-center">
                    Generates a Paid Drug Order stamped <strong>PAID — PRESENT AT DISPENSARY</strong>. Stock deducts when Pharmacy/Dispensary verifies receipt and issues drugs.
                  </p>
                </div>
              </div>
            </div>
          )
        ) : null}

        {/* LIVE INVENTORY & PRICES TAB */}
        {pageTab === 'inventory' ? (
          !canViewInventory ? (
            <div className="p-10 text-center space-y-2.5">
              <div className="w-10 h-10 rounded-full bg-red-50 border border-red-200 text-red-700 flex items-center justify-center mx-auto">
                <EyeOff className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-[#0F172A]">
                Inventory visibility restricted by Hospital Administrator
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Access to live pharmacy stock quantities and unit prices has been turned off for your role.
              </p>
            </div>
          ) : (
            <div>
              <InventorySearchControls
                medications={activeData.medications}
                query={invSearch}
                onQueryChange={setInvSearch}
                selectedCategory={invCategory}
                onCategoryChange={setInvCategory}
                filteredCount={liveFilteredMeds.length}
              />
              {liveFilteredMeds.length === 0 ? (
                <EmptyState
                  icon={<Receipt className="w-5 h-5" />}
                  title="No matching inventory items"
                  description="Try a different search term or category filter, or ask the Hospital Admin to stock items."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                        <th className="py-3 px-5">SKU / Item &amp; Category</th>
                        <th className="py-3 px-3">Form</th>
                        <th className="py-3 px-3 hidden md:table-cell">Batch / Expiry</th>
                        <th className="py-3 px-3">Stock Level</th>
                        <th className="py-3 px-5 text-right">Unit Price ({currency})</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[13.5px]">
                      {liveFilteredMeds.map((med) => {
                        const outOfStock = med.stockQuantity <= 0;
                        const low = !outOfStock && med.stockQuantity <= med.reorderLevel;
                        return (
                          <tr key={med.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-5">
                              <p className="font-medium text-[#0F172A]">
                                {med.name} <span className="font-normal text-slate-500">{med.strength}</span>
                              </p>
                              <p className="text-xs text-slate-500">
                                <span className="font-mono">{med.sku}</span> · {med.genericName} · {med.category}
                              </p>
                            </td>
                            <td className="py-3 px-3 text-xs text-slate-600">{med.dosageForm}</td>
                            <td className="py-3 px-3 text-xs font-mono text-slate-500 hidden md:table-cell">
                              <p>{med.batchNumber}</p>
                              <p className="text-slate-400">Exp {formatDate(med.expiryDate)}</p>
                            </td>
                            <td className="py-3 px-3">
                              {outOfStock ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                                  Out of Stock
                                </span>
                              ) : low ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                                  Low Stock ({med.stockQuantity})
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                                  In Stock ({med.stockQuantity})
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-5 text-right font-mono text-sm font-semibold tabular-nums text-[#0F172A]">
                              {formatCurrency(med.unitPrice, currency)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )
        ) : null}

        {/* POS SHIFT LOG TAB */}
        {pageTab === 'shift_log' ? (
          posShiftLogs.length === 0 ? (
            <EmptyState
              icon={<ShoppingCart className="w-5 h-5" />}
              title="No walk-in POS sales logged yet"
              description="Completed Walk-In Drug Sales appear here with receipt numbers, linked dispensary Rx orders, and payment methods."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                    <th className="py-3 px-5">Receipt / Rx</th>
                    <th className="py-3 px-3">Patient</th>
                    <th className="py-3 px-3 hidden md:table-cell">Items</th>
                    <th className="py-3 px-3 hidden sm:table-cell">Cashier / Time</th>
                    <th className="py-3 px-3">Method</th>
                    <th className="py-3 px-5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {posShiftLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5 font-mono text-xs">
                        <p className="font-semibold text-emerald-800">{log.receiptNumber}</p>
                        <p className="text-slate-500">{log.rxNumber || log.invoiceNumber}</p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-medium text-[#0F172A]">{log.patientName}</p>
                        <p className="font-mono text-[11px] text-slate-500">{log.mrn}</p>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 hidden md:table-cell max-w-xs truncate">
                        {log.summary}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 hidden sm:table-cell">
                        <p>{log.cashierName}</p>
                        <p className="text-[11px] text-slate-400">{formatDateTime(log.timestamp)}</p>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-700">{log.method}</td>
                      <td className="py-3 px-5 text-right font-mono font-semibold tabular-nums text-[#0F172A]">
                        {formatCurrency(log.amount, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : null}
      </div>

      {/* Collect Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        size="sm"
        title="Collect Payment"
        description={
          payTarget
            ? `${payTarget.invoiceNumber} · Patient balance due: ${formatCurrency(payTarget.balanceDue, currency)}`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button variant="primary" onClick={handlePay}>Record Payment</Button>
          </>
        }
      >
        <form onSubmit={handlePay} className="space-y-4">
          {payError ? <p className="text-xs text-red-700">{payError}</p> : null}
          <FormField label={`Amount (${currency})`} htmlFor="pay-amt" required>
            <input
              id="pay-amt"
              type="number"
              min={1}
              max={payTarget?.balanceDue ?? undefined}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className={`${inputClassName} font-mono tabular-nums`}
            />
          </FormField>
          <FormField label="Payment method" htmlFor="pay-meth" required>
            <select
              id="pay-meth"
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
          <FormField label="Reference / Auth code" htmlFor="pay-ref">
            <input
              id="pay-ref"
              type="text"
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              placeholder="POS slip, transfer ref, or HMO pre-auth"
              className={inputClassName}
            />
          </FormField>
        </form>
      </Modal>

      {/* Manual Charge Modal */}
      <Modal
        open={chargeOpen}
        onClose={() => setChargeOpen(false)}
        size="sm"
        title="Add Manual Charge"
        description="Posts an itemized fee directly to the patient's open invoice."
        footer={
          <>
            <Button variant="secondary" onClick={() => setChargeOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleAddCharge}>Post Charge</Button>
          </>
        }
      >
        <form onSubmit={handleAddCharge} className="space-y-4">
          <FormField label="Patient" htmlFor="chg-pt" required>
            <select id="chg-pt" value={chargePatientId} onChange={(e) => setChargePatientId(e.target.value)} className={inputClassName}>
              {activeData.patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.firstName} {p.lastName} ({p.mrn})
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Category" htmlFor="chg-cat">
            <select id="chg-cat" value={chargeCategory} onChange={(e) => setChargeCategory(e.target.value as InvoiceLineItem['category'])} className={inputClassName}>
              <option>Procedure</option>
              <option>Consultation</option>
              <option>Laboratory</option>
              <option>Pharmacy</option>
              <option>Inpatient Bed</option>
              <option>Triage</option>
              <option>Other</option>
            </select>
          </FormField>
          <FormField label="Description" htmlFor="chg-desc" required>
            <input id="chg-desc" type="text" value={chargeDesc} onChange={(e) => setChargeDesc(e.target.value)} placeholder="e.g. Wound Dressing & Suturing" className={inputClassName} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Quantity" htmlFor="chg-qty">
              <input id="chg-qty" type="number" min={1} value={chargeQty} onChange={(e) => setChargeQty(e.target.value)} className={`${inputClassName} font-mono tabular-nums`} />
            </FormField>
            <FormField label={`Unit price (${currency})`} htmlFor="chg-pr" required>
              <input id="chg-pr" type="number" min={1} value={chargePrice} onChange={(e) => setChargePrice(e.target.value)} className={`${inputClassName} font-mono tabular-nums`} />
            </FormField>
          </div>
        </form>
      </Modal>

      {/* HMO Authorization & Co-Pay Split Modal */}
      <Modal
        open={Boolean(hmoTarget)}
        onClose={() => setHmoTarget(null)}
        size="sm"
        title="HMO Authorization & Co-Pay Split"
        description={
          hmoTarget
            ? `${hmoTarget.invoiceNumber} · ${hmoTarget.insuranceProvider} · Gross: ${formatCurrency(hmoTarget.subtotal, currency)}`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setHmoTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSaveHmo}>
              Update HMO Split
            </Button>
          </>
        }
      >
        {hmoTarget ? (
          <form onSubmit={handleSaveHmo} className="space-y-4">
            <FormField label="HMO Authorization Code" htmlFor="hmo-auth">
              <input
                id="hmo-auth"
                type="text"
                value={hmoAuthCode}
                onChange={(e) => setHmoAuthCode(e.target.value)}
                placeholder="e.g. HYG-AUTH-2026-4412"
                className={`${inputClassName} font-mono`}
              />
            </FormField>
            <FormField label="HMO Coverage (%)" htmlFor="hmo-pct" required>
              <input
                id="hmo-pct"
                type="number"
                min={0}
                max={100}
                value={hmoPercent}
                onChange={(e) => setHmoPercent(e.target.value)}
                className={`${inputClassName} font-mono tabular-nums`}
              />
            </FormField>
            <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-xs space-y-1.5">
              <div className="flex justify-between text-slate-600">
                <span>HMO Claimable ({Math.max(0, Math.min(100, Number(hmoPercent) || 0))}%)</span>
                <span className="font-mono font-semibold text-[#0F172A]">
                  {formatCurrency(
                    Math.round((hmoTarget.subtotal * Math.max(0, Math.min(100, Number(hmoPercent) || 0))) / 100),
                    currency
                  )}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Patient Co-Pay ({100 - Math.max(0, Math.min(100, Number(hmoPercent) || 0))}%)</span>
                <span className="font-mono font-semibold text-[#0F172A]">
                  {formatCurrency(
                    hmoTarget.subtotal -
                      Math.round((hmoTarget.subtotal * Math.max(0, Math.min(100, Number(hmoPercent) || 0))) / 100),
                    currency
                  )}
                </span>
              </div>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* Print-Ready Official Receipt Modal */}
      <ReceiptPrintModal
        open={Boolean(receiptInvoice)}
        onClose={() => {
          setReceiptInvoiceId(null);
          setReceiptStampText(undefined);
        }}
        hospital={activeHospital}
        invoice={receiptInvoice}
        patient={receiptInvoice ? activeData.patients.find((p) => p.id === receiptInvoice.patientId) : undefined}
        currency={currency}
        stampText={receiptStampText}
      />
    </div>
  );
}
