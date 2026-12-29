import React, { useMemo, useState } from 'react';
import {
  FileText,
  Lock,
  Play,
  Plus,
  Printer,
  ScanLine,
} from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { RADIOLOGY_CATALOG, scalePrice } from '../../services/hospitalOpsStorage';
import { formatCurrency, formatDateTime } from '../../services/formatters';
import {
  ImagingModality,
  RadiologyOrder,
  VisitPriority,
} from '../../types/hospitalOps';
import { RadiologyReportPrintModal } from '../../components/hospital-ops/PrintableDocumentModal';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FormField, inputClassName } from '../../components/ui/FormField';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { Tabs } from '../../components/ui/Tabs';

const MODALITIES: ImagingModality[] = [
  'X-Ray',
  'Obstetric Ultrasound',
  'Abdominal Ultrasound',
  'CT Scan',
  'MRI',
  'Echocardiography',
];

export function HospitalRadiologyPage() {
  const {
    activeHospital,
    activeData,
    activeRole,
    orderRadiologyStudy,
    updateRadiologyStatus,
    submitRadiologyReport,
  } = useHospitalOps();

  const canOrder = activeRole === 'hospital_admin' || activeRole === 'doctor';
  const canReport = activeRole === 'hospital_admin' || activeRole === 'doctor' || activeRole === 'lab_scientist';

  const [tab, setTab] = useState<'active' | 'reported'>('active');
  const [modalityFilter, setModalityFilter] = useState<string>('all');
  const [orderOpen, setOrderOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<RadiologyOrder | null>(null);
  const [printTarget, setPrintTarget] = useState<RadiologyOrder | null>(null);

  // Order Form State
  const [patientId, setPatientId] = useState('');
  const [studyCode, setStudyCode] = useState(RADIOLOGY_CATALOG[0].code);
  const [priority, setPriority] = useState<VisitPriority>('normal');
  const [indication, setIndication] = useState('');

  // Report Form State
  const [findings, setFindings] = useState('');
  const [impression, setImpression] = useState('');

  const orders = useMemo(() => activeData?.radiologyOrders ?? [], [activeData]);

  const filteredOrders = useMemo(() => {
    return orders.filter((ord) => {
      const matchesTab = tab === 'reported' ? ord.status === 'reported' : ord.status !== 'reported';
      const matchesModality = modalityFilter === 'all' || ord.modality === modalityFilter;
      return matchesTab && matchesModality;
    });
  }, [orders, tab, modalityFilter]);

  const stats = useMemo(() => {
    const ordered = orders.filter((o) => o.status === 'ordered').length;
    const inProgress = orders.filter((o) => o.status === 'imaging_in_progress').length;
    const reported = orders.filter((o) => o.status === 'reported').length;
    const urgent = orders.filter((o) => o.status !== 'reported' && o.priority !== 'normal').length;
    return { ordered, inProgress, reported, urgent };
  }, [orders]);

  if (!activeData || !activeHospital) return null;

  const selectedCatalog = RADIOLOGY_CATALOG.find((c) => c.code === studyCode) ?? RADIOLOGY_CATALOG[0];
  const findPatient = (id: string) => activeData.patients.find((p) => p.id === id);

  const handleOpenOrder = () => {
    setPatientId(activeData.patients[0]?.id ?? '');
    setStudyCode(RADIOLOGY_CATALOG[0].code);
    setPriority('normal');
    setIndication('');
    setOrderOpen(true);
  };

  const handleOrderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientId || !studyCode) return;
    orderRadiologyStudy({
      patientId,
      studyCode,
      clinicalIndication: indication,
      priority,
    });
    setOrderOpen(false);
    setTab('active');
  };

  const handleReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || !findings.trim() || !impression.trim()) return;
    submitRadiologyReport(reportTarget.id, { findings, impression });
    setReportTarget(null);
    setFindings('');
    setImpression('');
    setTab('reported');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Diagnostic Imaging · X-Ray · Ultrasound · CT · MRI · Echo"
        title="Radiology & Medical Imaging"
        description="Manage imaging requests, modality workflows, structured radiologist findings, and print-ready diagnostic reports linked directly to billing."
        actions={
          canOrder ? (
            <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={handleOpenOrder}>
              Order Imaging Study
            </Button>
          ) : null
        }
      />

      {!canReport ? (
        <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-md bg-slate-100 border border-slate-200 text-xs text-slate-700">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            <strong>View-only mode:</strong> Your role can track study progress and print finalized reports. Ordering and signing imaging reports require a Doctor, Radiologist/Lab Scientist, or Hospital Admin.
          </span>
        </div>
      ) : null}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Pending Requests</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">{stats.ordered}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Imaging in Progress</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#1D4ED8]">{stats.inProgress}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Reported Studies</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-emerald-700">{stats.reported}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Urgent / STAT Active</p>
          <p className={`mt-2 text-2xl font-semibold font-mono tabular-nums ${stats.urgent > 0 ? 'text-amber-700' : 'text-[#0F172A]'}`}>
            {stats.urgent}
          </p>
        </div>
      </div>

      {/* Worklist Card */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 pt-2 flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-slate-200">
          <div className="-mb-px">
            <Tabs
              activeId={tab}
              onChange={setTab}
              items={[
                { id: 'active', label: 'Active Worklist', count: stats.ordered + stats.inProgress },
                { id: 'reported', label: 'Reported Studies', count: stats.reported },
              ]}
            />
          </div>
          <div className="pb-2.5 flex items-center gap-2">
            <label htmlFor="rad-modality-filter" className="text-xs text-slate-500 whitespace-nowrap">
              Modality:
            </label>
            <select
              id="rad-modality-filter"
              value={modalityFilter}
              onChange={(e) => setModalityFilter(e.target.value)}
              className="text-xs px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-[#0F172A]"
            >
              <option value="all">All modalities</option>
              {MODALITIES.map((mod) => (
                <option key={mod} value={mod}>{mod}</option>
              ))}
            </select>
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <EmptyState
            icon={<ScanLine className="w-5 h-5" />}
            title={tab === 'active' ? 'No pending imaging studies' : 'No finalized reports matching filter'}
            description={
              tab === 'active'
                ? 'Orders dispatched from the Clinical Consultation Desk or Radiology will queue here automatically.'
                : 'Completed imaging studies with radiologist impressions will appear here for review and printing.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-5">Study #</th>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Study &amp; Modality</th>
                  <th className="py-3 px-4">Indication</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Fee</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((ord) => {
                  const pt = findPatient(ord.patientId);
                  return (
                    <tr key={ord.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-5 font-mono text-xs font-semibold text-[#0F172A] whitespace-nowrap">
                        {ord.studyNumber}
                        <span className="block font-sans font-normal text-[11px] text-slate-400">
                          {formatDateTime(ord.orderedAt)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-[#0F172A]">
                          {pt ? `${pt.firstName} ${pt.lastName}` : 'Patient Record'}
                        </p>
                        <p className="font-mono text-xs text-slate-500">{pt?.mrn ?? '—'}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-[#0F172A]">{ord.studyName}</p>
                        <p className="text-xs text-slate-500">{ord.modality} · {ord.bodyRegion}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs">
                        <p className="line-clamp-2">{ord.clinicalIndication}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">By {ord.orderedByDoctorName}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusIndicator
                          compact
                          status={
                            ord.priority === 'emergency'
                              ? 'suspended'
                              : ord.priority === 'urgent'
                              ? 'expiring'
                              : 'draft'
                          }
                          customLabel={ord.priority}
                        />
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#0F172A] whitespace-nowrap">
                        {formatCurrency(ord.price, activeData.currency)}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusIndicator
                          compact
                          status={
                            ord.status === 'reported'
                              ? 'active'
                              : ord.status === 'imaging_in_progress'
                              ? 'trial'
                              : 'pending'
                          }
                          customLabel={
                            ord.status === 'imaging_in_progress'
                              ? 'In progress'
                              : ord.status === 'reported'
                              ? 'Reported'
                              : 'Ordered'
                          }
                        />
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {ord.status === 'ordered' && canReport ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={<Play className="w-3.5 h-3.5" />}
                              onClick={() => updateRadiologyStatus(ord.id, 'imaging_in_progress')}
                            >
                              Start Imaging
                            </Button>
                          ) : null}
                          {ord.status === 'imaging_in_progress' && canReport ? (
                            <Button
                              size="sm"
                              variant="primary"
                              icon={<FileText className="w-3.5 h-3.5" />}
                              onClick={() => {
                                setFindings(ord.findings ?? '');
                                setImpression(ord.impression ?? '');
                                setReportTarget(ord);
                              }}
                            >
                              Enter Report
                            </Button>
                          ) : null}
                          {ord.status === 'reported' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={<Printer className="w-3.5 h-3.5" />}
                              onClick={() => setPrintTarget(ord)}
                            >
                              Print Report
                            </Button>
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

      {/* Order Study Modal */}
      <Modal
        open={orderOpen}
        onClose={() => setOrderOpen(false)}
        title="Order Diagnostic Imaging Study"
        description="Creates a radiology worklist entry and automatically appends the study fee to the patient's open invoice."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOrderOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="rad-order-form">Queue Study &amp; Bill</Button>
          </>
        }
      >
        <form id="rad-order-form" onSubmit={handleOrderSubmit} className="space-y-4">
          <FormField label="Patient" htmlFor="rad-patient" required>
            <select id="rad-patient" value={patientId} onChange={(e) => setPatientId(e.target.value)} className={inputClassName} required>
              {activeData.patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.firstName} {p.lastName} ({p.mrn}) · {p.insuranceProvider}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Imaging study" htmlFor="rad-study" required>
            <select id="rad-study" value={studyCode} onChange={(e) => setStudyCode(e.target.value)} className={inputClassName} required>
              {RADIOLOGY_CATALOG.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.modality} — {item.name} ({formatCurrency(scalePrice(item.price, activeData.currency), activeData.currency)})
                </option>
              ))}
            </select>
          </FormField>

          <div className="grid grid-cols-2 gap-4">
            <FormField label="Priority" htmlFor="rad-priority">
              <select id="rad-priority" value={priority} onChange={(e) => setPriority(e.target.value as VisitPriority)} className={inputClassName}>
                <option value="normal">Routine / Normal</option>
                <option value="urgent">Urgent</option>
                <option value="emergency">Emergency / STAT</option>
              </select>
            </FormField>
            <div className="flex flex-col justify-end pb-1">
              <span className="text-xs text-slate-500">Auto-posted Fee</span>
              <span className="font-mono font-bold text-base text-[#0F172A]">
                {formatCurrency(scalePrice(selectedCatalog.price, activeData.currency), activeData.currency)}
              </span>
            </div>
          </div>

          <FormField label="Clinical indication" htmlFor="rad-indication" required>
            <textarea
              id="rad-indication"
              rows={3}
              value={indication}
              onChange={(e) => setIndication(e.target.value)}
              placeholder="Relevant clinical history, suspected pathology, or specific question for the radiologist..."
              className={inputClassName}
              required
            />
          </FormField>
        </form>
      </Modal>

      {/* Enter Report Modal */}
      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        size="lg"
        title={`Sign Radiology Report — ${reportTarget?.studyNumber ?? ''}`}
        description={
          reportTarget
            ? `${reportTarget.studyName} (${reportTarget.modality}) · ${findPatient(reportTarget.patientId)?.firstName ?? ''} ${findPatient(reportTarget.patientId)?.lastName ?? ''}`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setReportTarget(null)}>Cancel</Button>
            <Button variant="primary" type="submit" form="rad-report-form">Sign &amp; Finalize Report</Button>
          </>
        }
      >
        <form id="rad-report-form" onSubmit={handleReportSubmit} className="space-y-4">
          {reportTarget ? (
            <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-600">
              <strong className="text-[#0F172A]">Clinical Indication:</strong> {reportTarget.clinicalIndication}
            </div>
          ) : null}

          <FormField label="Imaging findings" htmlFor="rad-findings" required>
            <textarea
              id="rad-findings"
              rows={5}
              value={findings}
              onChange={(e) => setFindings(e.target.value)}
              placeholder="Structured anatomical observations, measurements, contrast enhancement, or fetal biometry..."
              className={inputClassName}
              required
            />
          </FormField>

          <FormField label="Final radiological impression" htmlFor="rad-impression" required>
            <textarea
              id="rad-impression"
              rows={3}
              value={impression}
              onChange={(e) => setImpression(e.target.value)}
              placeholder="Concise diagnostic summary and recommended clinical follow-up..."
              className={inputClassName}
              required
            />
          </FormField>
        </form>
      </Modal>

      {/* Print Preview Modal */}
      <RadiologyReportPrintModal
        open={Boolean(printTarget)}
        onClose={() => setPrintTarget(null)}
        hospital={activeHospital}
        order={printTarget}
        patient={printTarget ? findPatient(printTarget.patientId) : undefined}
      />
    </div>
  );
}
