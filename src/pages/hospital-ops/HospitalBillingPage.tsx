import React, { useMemo, useState } from 'react';
import { CreditCard, Download, Lock, Plus, Receipt, ShieldCheck } from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { ROLE_PERMISSIONS } from '../../services/clinicalSafety';
import { downloadCsv, formatCurrency } from '../../services/formatters';
import { BillingInvoice, InvoiceLineItem, PaymentMethod } from '../../types/hospitalOps';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FormField, inputClassName } from '../../components/ui/FormField';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { ReceiptPrintModal } from '../../components/hospital-ops/PrintableDocumentModal';

export function HospitalBillingPage() {
  const {
    activeHospital,
    activeData,
    activeRole,
    collectInvoicePayment,
    updateInvoiceHmo,
    addManualCharge,
  } = useHospitalOps();
  const perms = ROLE_PERMISSIONS[activeRole];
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

  const [hmoTarget, setHmoTarget] = useState<BillingInvoice | null>(null);
  const [hmoAuthCode, setHmoAuthCode] = useState('');
  const [hmoPercent, setHmoPercent] = useState('90');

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
    setReceiptInvoiceId(id);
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

      {/* Invoices Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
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
                          onClick={() => setReceiptInvoiceId(inv.id)}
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
        onClose={() => setReceiptInvoiceId(null)}
        hospital={activeHospital}
        invoice={receiptInvoice}
        patient={receiptInvoice ? activeData.patients.find((p) => p.id === receiptInvoice.patientId) : undefined}
        currency={currency}
      />
    </div>
  );
}
