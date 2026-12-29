import React from 'react';
import { Printer, X } from 'lucide-react';
import { HospitalRecord } from '../../types/ehmp';
import {
  BillingInvoice,
  DischargeSummaryRecord,
  HospitalPatient,
  LabTestOrder,
  RadiologyOrder,
} from '../../types/hospitalOps';
import { formatCurrency, formatDate, formatDateTime, isValidHexColor } from '../../services/formatters';
import { HospitalMark } from '../ui/HospitalMark';

interface BasePrintModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  hospital: HospitalRecord;
  children: React.ReactNode;
}

function PrintModalShell({ open, onClose, title, hospital, children }: BasePrintModalProps) {
  if (!open) return null;

  const accent = isValidHexColor(hospital.branding.accentColor)
    ? hospital.branding.accentColor
    : '#1D4ED8';
  const displayName = hospital.branding.displayName || hospital.name;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#08101E]/60 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="relative w-full max-w-3xl bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden my-auto">
        {/* Modal Chrome (Hidden on Print) */}
        <div className="no-print flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-semibold font-display text-[#0F172A]">{title}</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md text-white transition-opacity hover:opacity-90 whitespace-nowrap"
              style={{ backgroundColor: accent }}
            >
              <Printer className="w-3.5 h-3.5" />
              Print Document
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close print preview"
              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="ehmp-printable-doc p-6 sm:p-8 bg-white text-[#0F172A] max-h-[80vh] overflow-y-auto">
          {/* Hospital Branded Letterhead */}
          <div className="flex items-start justify-between gap-4 pb-5 border-b-2 border-[#0F172A]">
            <div className="flex items-center gap-3.5">
              <HospitalMark
                name={displayName}
                logoDataUrl={hospital.branding.logoDataUrl}
                primaryColor={hospital.branding.primaryColor}
                size="md"
              />
              <div>
                <h1 className="text-lg font-bold font-display text-[#0F172A] leading-tight">
                  {displayName}
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  {hospital.address}, {hospital.city}, {hospital.state}, {hospital.country}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">
                  Tel: {hospital.telephone} · {hospital.branding.supportEmail || hospital.email}
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Facility Code
              </p>
              <p className="text-xs font-mono font-semibold text-[#0F172A] mt-0.5">
                {hospital.tenantCode}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Printed {formatDateTime(new Date().toISOString())}
              </p>
            </div>
          </div>

          <div className="mt-6">{children}</div>

          {/* Document Footer */}
          <div className="mt-8 pt-4 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
            <span>{displayName} — Official Clinical &amp; Financial Record</span>
            <span className="font-mono">Confidential Medical Document</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ReceiptPrintModal({
  open,
  onClose,
  hospital,
  invoice,
  patient,
  currency,
  stampText,
}: {
  open: boolean;
  onClose: () => void;
  hospital: HospitalRecord;
  invoice: BillingInvoice | null;
  patient: HospitalPatient | undefined;
  currency: string;
  stampText?: string;
}) {
  if (!invoice) return null;
  const lastPayment = invoice.payments[invoice.payments.length - 1];
  const hasPharmacyItems = invoice.items.some((item) => item.category === 'Pharmacy');
  const resolvedStamp =
    stampText ||
    (invoice.status === 'paid' && hasPharmacyItems ? 'PAID — PRESENT AT DISPENSARY' : undefined);

  return (
    <PrintModalShell
      open={open}
      onClose={onClose}
      title={`Official Payment Receipt — ${invoice.invoiceNumber}`}
      hospital={hospital}
    >
      {resolvedStamp ? (
        <div className="mb-5 px-4 py-2.5 rounded-md border-2 border-emerald-700 bg-emerald-50 text-emerald-900 flex items-center justify-between gap-3">
          <span className="text-sm font-bold tracking-wider uppercase">{resolvedStamp}</span>
          {lastPayment ? (
            <span className="font-mono text-xs font-semibold">
              Receipt #{lastPayment.receiptNumber}
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
            Official Payment Receipt
          </p>
          <p className="text-base font-bold font-mono text-[#0F172A] mt-0.5">
            {invoice.invoiceNumber}
          </p>
          <p className="text-xs text-slate-600 mt-1">
            Status:{' '}
            <span className="font-semibold uppercase">
              {invoice.status.replace(/_/g, ' ')}
            </span>
          </p>
        </div>
        <div className="text-sm text-right">
          <p className="font-semibold text-[#0F172A]">
            {patient ? `${patient.firstName} ${patient.lastName}` : 'Patient Record'}
          </p>
          <p className="text-xs font-mono text-slate-600">{patient?.mrn ?? '—'}</p>
          <p className="text-xs text-slate-600 mt-0.5">
            Payer: <span className="font-medium">{invoice.insuranceProvider}</span>
            {invoice.hmoAuthCode ? ` · Auth: ${invoice.hmoAuthCode}` : ''}
          </p>
        </div>
      </div>

      <table className="w-full text-sm mt-5 border-collapse">
        <thead>
          <tr className="border-b border-slate-300 text-left text-[11px] uppercase tracking-wider text-slate-500">
            <th className="py-2 pr-3 font-semibold">Category</th>
            <th className="py-2 pr-3 font-semibold">Description</th>
            <th className="py-2 pr-3 font-semibold text-right">Qty</th>
            <th className="py-2 pr-3 font-semibold text-right">Unit</th>
            <th className="py-2 font-semibold text-right">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {invoice.items.map((item) => (
            <tr key={item.id}>
              <td className="py-2.5 pr-3 text-xs text-slate-600">{item.category}</td>
              <td className="py-2.5 pr-3 text-[#0F172A]">{item.description}</td>
              <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{item.quantity}</td>
              <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                {formatCurrency(item.unitPrice, currency)}
              </td>
              <td className="py-2.5 text-right font-mono tabular-nums font-medium">
                {formatCurrency(item.total, currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-5 ml-auto max-w-xs space-y-1.5 text-sm border-t border-slate-200 pt-3">
        <div className="flex justify-between text-slate-600">
          <span>Gross Subtotal</span>
          <span className="font-mono tabular-nums">{formatCurrency(invoice.subtotal, currency)}</span>
        </div>
        {invoice.hmoCoveragePercent > 0 ? (
          <div className="flex justify-between text-slate-600">
            <span>HMO Share ({invoice.hmoCoveragePercent}%)</span>
            <span className="font-mono tabular-nums">
              −{formatCurrency(invoice.hmoPortion, currency)}
            </span>
          </div>
        ) : null}
        <div className="flex justify-between font-medium text-[#0F172A]">
          <span>Patient Co-Pay ({100 - invoice.hmoCoveragePercent}%)</span>
          <span className="font-mono tabular-nums">{formatCurrency(invoice.patientPortion, currency)}</span>
        </div>
        <div className="flex justify-between text-emerald-700 font-medium">
          <span>Amount Paid</span>
          <span className="font-mono tabular-nums">{formatCurrency(invoice.totalPaid, currency)}</span>
        </div>
        <div className="flex justify-between font-bold text-[#0F172A] border-t border-slate-300 pt-2">
          <span>Balance Due</span>
          <span className="font-mono tabular-nums">{formatCurrency(invoice.balanceDue, currency)}</span>
        </div>
      </div>

      {invoice.payments.length > 0 ? (
        <div className="mt-6 pt-4 border-t border-slate-200">
          <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 mb-2">
            Payment Ledger
          </p>
          <div className="space-y-1.5 text-xs">
            {invoice.payments.map((pay) => (
              <div key={pay.id} className="flex flex-wrap items-center justify-between gap-2 py-1 border-b border-dashed border-slate-200">
                <span className="font-mono font-semibold">{pay.receiptNumber}</span>
                <span className="text-slate-600">{formatDateTime(pay.paidAt)}</span>
                <span className="text-slate-700">{pay.method}</span>
                <span className="text-slate-600">Cashier: {pay.collectedBy}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatCurrency(pay.amount, currency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-10 grid grid-cols-2 gap-8 pt-4">
        <div>
          <div className="border-b border-slate-400 h-8" />
          <p className="text-xs text-slate-600 mt-1">
            Cashier Signature ({lastPayment?.collectedBy ?? 'Accounts Officer'})
          </p>
        </div>
        <div>
          <div className="border-b border-slate-400 h-8" />
          <p className="text-xs text-slate-600 mt-1">Patient / Representative Acknowledgement</p>
        </div>
      </div>
    </PrintModalShell>
  );
}

export function LabReportPrintModal({
  open,
  onClose,
  hospital,
  order,
  patient,
}: {
  open: boolean;
  onClose: () => void;
  hospital: HospitalRecord;
  order: LabTestOrder | null;
  patient: HospitalPatient | undefined;
}) {
  if (!order) return null;

  return (
    <PrintModalShell
      open={open}
      onClose={onClose}
      title={`Verified Laboratory Report — ${order.orderNumber}`}
      hospital={hospital}
    >
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
            Verified Diagnostic Laboratory Report
          </p>
          <p className="text-base font-bold font-mono text-[#0F172A] mt-0.5">
            {order.orderNumber}
          </p>
          <p className="text-xs text-slate-600 mt-1">
            Department: <span className="font-medium">{order.department}</span> · Priority:{' '}
            <span className="font-medium uppercase">{order.priority}</span>
          </p>
        </div>
        <div className="text-sm text-right">
          <p className="font-semibold text-[#0F172A]">
            {patient ? `${patient.firstName} ${patient.lastName}` : 'Patient Record'}
          </p>
          <p className="text-xs font-mono text-slate-600">{patient?.mrn ?? '—'}</p>
          <p className="text-xs text-slate-600 mt-0.5">
            {patient ? `${patient.gender} · DOB ${patient.dateOfBirth} · Blood ${patient.bloodGroup}` : ''}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-b border-slate-200 text-xs">
        <div>
          <span className="text-slate-500 block">Ordering Clinician</span>
          <span className="font-medium text-[#0F172A]">{order.orderedByDoctorName}</span>
        </div>
        <div>
          <span className="text-slate-500 block">Ordered At</span>
          <span className="font-mono text-[#0F172A]">{formatDateTime(order.orderedAt)}</span>
        </div>
        <div>
          <span className="text-slate-500 block">Specimen Collected</span>
          <span className="font-mono text-[#0F172A]">
            {order.sampleCollectedAt ? formatDateTime(order.sampleCollectedAt) : '—'}
          </span>
        </div>
        <div>
          <span className="text-slate-500 block">Result Verified</span>
          <span className="font-mono text-[#0F172A]">
            {order.completedAt ? formatDateTime(order.completedAt) : '—'}
          </span>
        </div>
      </div>

      <table className="w-full text-sm mt-5 border-collapse">
        <thead>
          <tr className="border-b border-slate-300 text-left text-[11px] uppercase tracking-wider text-slate-500">
            <th className="py-2 pr-3 font-semibold">Code</th>
            <th className="py-2 pr-3 font-semibold">Investigation</th>
            <th className="py-2 pr-3 font-semibold">Result</th>
            <th className="py-2 pr-3 font-semibold">Reference Range</th>
            <th className="py-2 font-semibold">Flag</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-slate-200">
            <td className="py-3 pr-3 font-mono font-semibold text-xs">{order.testCode}</td>
            <td className="py-3 pr-3 font-medium text-[#0F172A]">{order.testName}</td>
            <td className="py-3 pr-3 font-mono font-semibold text-[#0F172A]">
              {order.resultValue ?? '—'} {order.unit !== 'panel' && order.unit !== 'qualitative' && order.unit !== 'report' ? order.unit : ''}
            </td>
            <td className="py-3 pr-3 text-xs font-mono text-slate-600">{order.referenceRange}</td>
            <td className="py-3">
              <span
                className={`text-xs font-bold uppercase ${
                  order.flag === 'critical'
                    ? 'text-red-700'
                    : order.flag === 'abnormal'
                    ? 'text-amber-700'
                    : 'text-emerald-700'
                }`}
              >
                {order.flag ?? 'normal'}
              </span>
            </td>
          </tr>
        </tbody>
      </table>

      {order.scientistNotes ? (
        <div className="mt-5 p-3.5 bg-slate-50 border border-slate-200 rounded-md">
          <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 mb-1">
            Scientist Interpretation &amp; Remarks
          </p>
          <p className="text-sm text-slate-700 leading-relaxed">{order.scientistNotes}</p>
        </div>
      ) : null}

      <div className="mt-10 grid grid-cols-2 gap-8 pt-4">
        <div>
          <div className="border-b border-slate-400 h-8" />
          <p className="text-xs text-slate-700 font-medium mt-1">
            Verified by: {order.verifiedBy ?? 'Medical Laboratory Scientist'}
          </p>
          <p className="text-[11px] text-slate-500">Diagnostic Laboratory Services</p>
        </div>
        <div>
          <div className="border-b border-slate-400 h-8" />
          <p className="text-xs text-slate-600 mt-1">Reviewed by Attending Clinician</p>
        </div>
      </div>
    </PrintModalShell>
  );
}

export function DischargeSummaryPrintModal({
  open,
  onClose,
  hospital,
  summary,
  patient,
}: {
  open: boolean;
  onClose: () => void;
  hospital: HospitalRecord;
  summary: DischargeSummaryRecord | null;
  patient: HospitalPatient | undefined;
}) {
  if (!summary) return null;

  return (
    <PrintModalShell
      open={open}
      onClose={onClose}
      title={`Patient Discharge Summary — ${summary.summaryNumber}`}
      hospital={hospital}
    >
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
            Inpatient Discharge Summary
          </p>
          <p className="text-base font-bold font-mono text-[#0F172A] mt-0.5">
            {summary.summaryNumber}
          </p>
          <p className="text-xs text-slate-600 mt-1">
            Ward: <span className="font-medium">{summary.ward}</span> · Bed:{' '}
            <span className="font-mono font-semibold">{summary.bedCode}</span>
          </p>
        </div>
        <div className="text-sm text-right">
          <p className="font-semibold text-[#0F172A]">
            {patient ? `${patient.firstName} ${patient.lastName}` : 'Patient Record'}
          </p>
          <p className="text-xs font-mono text-slate-600">{patient?.mrn ?? '—'}</p>
          <p className="text-xs text-slate-600 mt-0.5">
            {patient ? `${patient.gender} · DOB ${patient.dateOfBirth} · ${patient.bloodGroup} / ${patient.genotype}` : ''}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-b border-slate-200 text-xs">
        <div>
          <span className="text-slate-500 block">Admission Date</span>
          <span className="font-mono text-[#0F172A]">{formatDate(summary.admittedAt)}</span>
        </div>
        <div>
          <span className="text-slate-500 block">Discharge Date</span>
          <span className="font-mono text-[#0F172A]">{formatDate(summary.dischargedAt)}</span>
        </div>
        <div>
          <span className="text-slate-500 block">Attending Physician</span>
          <span className="font-medium text-[#0F172A]">{summary.attendingDoctorName}</span>
        </div>
        <div>
          <span className="text-slate-500 block">Follow-up Date</span>
          <span className="font-mono font-semibold text-[#0F172A]">
            {summary.followUpDate || 'As scheduled'}
          </span>
        </div>
      </div>

      <div className="mt-5 space-y-4 text-sm">
        <div>
          <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 mb-1">
            Admission Reason
          </p>
          <p className="text-[#0F172A] leading-relaxed">{summary.admissionReason}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 mb-1">
            Final Discharge Diagnosis
          </p>
          <p className="text-[#0F172A] font-medium leading-relaxed">{summary.dischargeDiagnosis}</p>
        </div>
        {summary.lastVitalsSnapshot ? (
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 mb-1">
              Vitals on Discharge
            </p>
            <p className="text-xs font-mono text-[#0F172A]">{summary.lastVitalsSnapshot}</p>
          </div>
        ) : null}
        <div>
          <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 mb-1">
            Discharge Medications, Instructions &amp; Follow-Up Plan
          </p>
          <p className="text-slate-700 leading-relaxed whitespace-pre-line">{summary.dischargePlan}</p>
        </div>
      </div>

      <div className="mt-10 grid grid-cols-2 gap-8 pt-4">
        <div>
          <div className="border-b border-slate-400 h-8" />
          <p className="text-xs font-medium text-slate-700 mt-1">{summary.attendingDoctorName}</p>
          <p className="text-[11px] text-slate-500">Attending Physician</p>
        </div>
        <div>
          <div className="border-b border-slate-400 h-8" />
          <p className="text-xs font-medium text-slate-700 mt-1">{summary.dischargedBy}</p>
          <p className="text-[11px] text-slate-500">Discharging Officer</p>
        </div>
      </div>
    </PrintModalShell>
  );
}

export function RadiologyReportPrintModal({
  open,
  onClose,
  hospital,
  order,
  patient,
}: {
  open: boolean;
  onClose: () => void;
  hospital: HospitalRecord;
  order: RadiologyOrder | null;
  patient: HospitalPatient | undefined;
}) {
  if (!order) return null;

  return (
    <PrintModalShell
      open={open}
      onClose={onClose}
      title={`Diagnostic Imaging Report — ${order.studyNumber}`}
      hospital={hospital}
    >
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
            Radiology &amp; Diagnostic Imaging Report
          </p>
          <p className="text-base font-bold font-mono text-[#0F172A] mt-0.5">
            {order.studyNumber}
          </p>
          <p className="text-xs text-slate-600 mt-1">
            Modality: <span className="font-medium">{order.modality}</span> · Region:{' '}
            <span className="font-medium">{order.bodyRegion}</span> · Priority:{' '}
            <span className="font-medium uppercase">{order.priority}</span>
          </p>
        </div>
        <div className="text-sm text-right">
          <p className="font-semibold text-[#0F172A]">
            {patient ? `${patient.firstName} ${patient.lastName}` : 'Patient Record'}
          </p>
          <p className="text-xs font-mono text-slate-600">{patient?.mrn ?? '—'}</p>
          <p className="text-xs text-slate-600 mt-0.5">
            {patient ? `${patient.gender} · DOB ${patient.dateOfBirth} · Blood ${patient.bloodGroup}` : ''}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-b border-slate-200 text-xs">
        <div>
          <span className="text-slate-500 block">Ordering Clinician</span>
          <span className="font-medium text-[#0F172A]">{order.orderedByDoctorName}</span>
        </div>
        <div>
          <span className="text-slate-500 block">Study Requested</span>
          <span className="font-mono text-[#0F172A]">{formatDateTime(order.orderedAt)}</span>
        </div>
        <div>
          <span className="text-slate-500 block">Imaging Started</span>
          <span className="font-mono text-[#0F172A]">
            {order.startedAt ? formatDateTime(order.startedAt) : '—'}
          </span>
        </div>
        <div>
          <span className="text-slate-500 block">Report Signed</span>
          <span className="font-mono text-[#0F172A]">
            {order.reportedAt ? formatDateTime(order.reportedAt) : '—'}
          </span>
        </div>
      </div>

      <div className="mt-5 space-y-4 text-sm">
        <div>
          <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 mb-1">
            Examination Performed
          </p>
          <p className="font-semibold text-[#0F172A]">{order.studyName}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 mb-1">
            Clinical Indication
          </p>
          <p className="text-slate-700 leading-relaxed">{order.clinicalIndication}</p>
        </div>
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3">
          <div>
            <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 mb-1">
              Imaging Findings
            </p>
            <p className="text-[#0F172A] leading-relaxed whitespace-pre-line">
              {order.findings || 'No detailed findings documented.'}
            </p>
          </div>
          <div className="pt-3 border-t border-slate-200">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 mb-1">
              Radiological Impression
            </p>
            <p className="text-[#0F172A] font-semibold leading-relaxed whitespace-pre-line">
              {order.impression || 'Pending final impression.'}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-10 grid grid-cols-2 gap-8 pt-4">
        <div>
          <div className="border-b border-slate-400 h-8" />
          <p className="text-xs font-medium text-slate-700 mt-1">
            {order.radiologistName ?? 'Consultant Radiologist'}
          </p>
          <p className="text-[11px] text-slate-500">Department of Radiology &amp; Imaging</p>
        </div>
        <div>
          <div className="border-b border-slate-400 h-8" />
          <p className="text-xs text-slate-600 mt-1">Reviewed by Ordering Clinician</p>
        </div>
      </div>
    </PrintModalShell>
  );
}
