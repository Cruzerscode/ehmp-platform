import React from 'react';
import { Printer, X } from 'lucide-react';
import { HospitalRecord } from '../../types/ehmp';
import { TenantOperationalData } from '../../types/hospitalOps';
import { formatCurrency, formatDateTime, isValidHexColor } from '../../services/formatters';
import { HospitalMark } from '../ui/HospitalMark';

export function ShiftHandoverPrintModal({
  open,
  onClose,
  hospital,
  data,
  preparedBy,
}: {
  open: boolean;
  onClose: () => void;
  hospital: HospitalRecord;
  data: TenantOperationalData;
  preparedBy: string;
}) {
  if (!open) return null;

  const accent = isValidHexColor(hospital.branding.accentColor)
    ? hospital.branding.accentColor
    : '#1D4ED8';
  const displayName = hospital.branding.displayName || hospital.name;
  const currency = data.currency;

  const occupiedBeds = data.beds.filter((b) => b.status === 'occupied').length;
  const totalBeds = data.beds.length;
  const occupancyPct = totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0;

  const activeQueue = data.appointments.filter((a) => a.status !== 'completed');
  const emergencyQueue = activeQueue.filter((a) => a.priority === 'emergency');
  const pendingLabs = data.labOrders.filter((l) => l.status !== 'completed');
  const criticalLabs = data.labOrders.filter((l) => l.flag === 'critical');
  const pendingRadiology = (data.radiologyOrders ?? []).filter((r) => r.status !== 'reported');
  const activeAnc = (data.ancEnrollments ?? []).filter((e) => e.status === 'active');
  const activeSurgeries = (data.surgeries ?? []).filter((s) => s.status !== 'completed');
  const readyBloodUnits = (data.bloodBankUnits ?? []).filter((u) => u.status === 'screened_ready');
  const lowStockMeds = data.medications.filter((m) => m.stockQuantity <= m.reorderLevel);

  // Revenue split: Direct (Cash / POS Card / Bank Transfer) vs HMO Coverage payments
  const allPayments = data.invoices.flatMap((inv) => inv.payments);
  const directCollected = allPayments
    .filter((p) => p.method === 'Cash' || p.method === 'POS Card' || p.method === 'Bank Transfer')
    .reduce((sum, p) => sum + p.amount, 0);
  const hmoCollected = allPayments
    .filter((p) => p.method === 'HMO Coverage')
    .reduce((sum, p) => sum + p.amount, 0);
  const totalCollected = data.invoices.reduce((sum, inv) => sum + inv.totalPaid, 0);
  const hmoClaimsPending = data.invoices.reduce((sum, inv) => sum + inv.hmoPortion, 0);
  const patientBalanceDue = data.invoices.reduce((sum, inv) => sum + inv.balanceDue, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#08101E]/60 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Daily Operations & Shift Handover Report"
    >
      <div className="relative w-full max-w-3xl bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden my-auto">
        <div className="no-print flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-semibold font-display text-[#0F172A]">
            Daily Operations &amp; Shift Handover Report
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md text-white transition-opacity hover:opacity-90 whitespace-nowrap"
              style={{ backgroundColor: accent }}
            >
              <Printer className="w-3.5 h-3.5" />
              Print Report
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close handover report"
              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="ehmp-printable-doc p-6 sm:p-8 bg-white text-[#0F172A] max-h-[80vh] overflow-y-auto space-y-6">
          {/* Letterhead */}
          <div className="flex items-start justify-between gap-4 pb-5 border-b-2 border-[#0F172A]">
            <div className="flex items-center gap-3.5">
              <HospitalMark
                name={displayName}
                logoDataUrl={hospital.branding.logoDataUrl}
                primaryColor={hospital.branding.primaryColor}
                size="md"
              />
              <div>
                <h1 className="text-lg font-bold font-display leading-tight">{displayName}</h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  Daily Operations &amp; Shift Handover Summary
                </p>
                <p className="text-xs font-mono text-slate-500 mt-0.5">
                  Generated {formatDateTime(new Date().toISOString())} · By {preparedBy}
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Facility Code
              </p>
              <p className="text-xs font-mono font-semibold mt-0.5">{hospital.tenantCode}</p>
            </div>
          </div>

          {/* Patient Census & Beds */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <span className="text-slate-500 block">Registered Patients</span>
              <span className="text-lg font-bold font-mono tabular-nums">{data.patients.length}</span>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <span className="text-slate-500 block">Bed Occupancy</span>
              <span className="text-lg font-bold font-mono tabular-nums">{occupancyPct}%</span>
              <span className="text-[11px] text-slate-500 block">{occupiedBeds}/{totalBeds} beds</span>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <span className="text-slate-500 block">Active Queue</span>
              <span className="text-lg font-bold font-mono tabular-nums">{activeQueue.length}</span>
              <span className="text-[11px] text-red-700 block">{emergencyQueue.length} emergency</span>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <span className="text-slate-500 block">Theater &amp; ANC</span>
              <span className="text-lg font-bold font-mono tabular-nums">{activeSurgeries.length} / {activeAnc.length}</span>
              <span className="text-[11px] text-slate-500 block">OR cases / Active ANC</span>
            </div>
          </section>

          {/* Diagnostics & Safety Summary */}
          <section className="space-y-2 text-xs">
            <h2 className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 pb-1 border-b border-slate-200">
              Diagnostic Turnaround &amp; Clinical Alerts
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 py-1">
              <div>
                <span className="text-slate-500 block">Pending Lab Orders</span>
                <span className="font-mono font-semibold text-sm">{pendingLabs.length}</span>
                <span className="text-red-700 ml-1.5">({criticalLabs.length} critical)</span>
              </div>
              <div>
                <span className="text-slate-500 block">Pending Radiology Studies</span>
                <span className="font-mono font-semibold text-sm">{pendingRadiology.length}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Screened Blood Units Ready</span>
                <span className="font-mono font-semibold text-sm">{readyBloodUnits.length}</span>
              </div>
            </div>
          </section>

          {/* Low-Stock Pharmacy Alerts */}
          <section className="space-y-2 text-xs">
            <h2 className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 pb-1 border-b border-slate-200">
              Low-Stock Pharmacy Alerts ({lowStockMeds.length})
            </h2>
            {lowStockMeds.length === 0 ? (
              <p className="text-slate-600">All formulary medications are above reorder levels.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {lowStockMeds.map((med) => (
                  <div key={med.id} className="flex items-center justify-between px-3 py-1.5 border border-slate-200 rounded">
                    <span className="font-medium truncate">{med.name} {med.strength}</span>
                    <span className="font-mono font-semibold text-amber-700 shrink-0 ml-2">
                      {med.stockQuantity} / {med.reorderLevel}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Revenue Split Summary */}
          <section className="space-y-2 text-xs">
            <h2 className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 pb-1 border-b border-slate-200">
              Revenue Collected &amp; Receivables ({currency})
            </h2>
            <table className="w-full border-collapse">
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className="py-2 text-slate-600">Direct Collections (Cash / POS Card / Bank Transfer)</td>
                  <td className="py-2 text-right font-mono font-semibold tabular-nums">
                    {formatCurrency(directCollected, currency)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 text-slate-600">Settled HMO Payments</td>
                  <td className="py-2 text-right font-mono font-semibold tabular-nums">
                    {formatCurrency(hmoCollected, currency)}
                  </td>
                </tr>
                <tr className="font-bold text-[#0F172A]">
                  <td className="py-2">Total Revenue Collected</td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {formatCurrency(totalCollected, currency)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 text-slate-600">Total HMO Claims Exposure</td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {formatCurrency(hmoClaimsPending, currency)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 text-slate-600">Outstanding Patient Balance Due</td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {formatCurrency(patientBalanceDue, currency)}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          {/* Handover Signatures */}
          <div className="pt-6 grid grid-cols-2 gap-8">
            <div>
              <div className="border-b border-slate-400 h-8" />
              <p className="text-xs text-slate-600 mt-1">Outgoing Shift Lead ({preparedBy})</p>
            </div>
            <div>
              <div className="border-b border-slate-400 h-8" />
              <p className="text-xs text-slate-600 mt-1">Incoming Shift Lead / Matron</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
