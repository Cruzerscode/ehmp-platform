import React, { useMemo, useState } from 'react';
import { BedDouble, CheckCircle2, LogOut, UserPlus } from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { ROLE_PERMISSIONS } from '../../services/clinicalSafety';
import { formatCurrency, formatDate } from '../../services/formatters';
import { DischargeSummaryRecord, HospitalWardBed, WardName } from '../../types/hospitalOps';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FormField, inputClassName } from '../../components/ui/FormField';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { DischargeSummaryPrintModal } from '../../components/hospital-ops/PrintableDocumentModal';

const WARDS: Array<'all' | WardName> = [
  'all',
  'Male Medical',
  'Female Medical',
  'Surgical',
  'Private Suite',
];

export function HospitalWardsPage() {
  const { activeHospital, activeData, activeRole, admitPatientToBed, dischargePatientFromBed, setBedStatus } = useHospitalOps();
  const perms = ROLE_PERMISSIONS[activeRole];
  const [wardFilter, setWardFilter] = useState<'all' | WardName>('all');
  const [admitBed, setAdmitBed] = useState<HospitalWardBed | null>(null);
  const [dischargeBed, setDischargeBed] = useState<HospitalWardBed | null>(null);
  const [printSummary, setPrintSummary] = useState<DischargeSummaryRecord | null>(null);

  const [patientId, setPatientId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const [dischargeDiagnosis, setDischargeDiagnosis] = useState('');
  const [dischargePlan, setDischargePlan] = useState('');
  const [followUpDate, setFollowUpDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [dischargeError, setDischargeError] = useState('');

  const counts = useMemo(() => {
    if (!activeData) return { total: 0, occupied: 0, available: 0, cleaning: 0 };
    return {
      total: activeData.beds.length,
      occupied: activeData.beds.filter((b) => b.status === 'occupied').length,
      available: activeData.beds.filter((b) => b.status === 'available').length,
      cleaning: activeData.beds.filter((b) => b.status === 'cleaning').length,
    };
  }, [activeData]);

  if (!activeHospital || !activeData) return null;

  const doctors = activeData.staff.filter((s) => s.role === 'doctor');
  const eligiblePatients = activeData.patients.filter((p) => p.admissionStatus !== 'admitted');

  const filteredBeds = activeData.beds.filter((b) =>
    wardFilter === 'all' ? true : b.ward === wardFilter
  );

  const openAdmit = (bed: HospitalWardBed) => {
    setAdmitBed(bed);
    setPatientId(eligiblePatients[0]?.id ?? '');
    setDoctorId(doctors[0]?.id ?? '');
    setReason('');
    setError('');
  };

  const handleAdmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!admitBed) return;
    if (!patientId || !reason.trim()) {
      setError('Select a patient and specify the admission reason.');
      return;
    }
    admitPatientToBed(admitBed.id, patientId, doctorId, reason.trim());
    setAdmitBed(null);
  };

  const openDischarge = (bed: HospitalWardBed) => {
    setDischargeBed(bed);
    setDischargeDiagnosis(bed.admissionReason ?? '');
    setDischargePlan('Continue prescribed discharge medications, maintain adequate hydration, and return immediately if fever, chest pain, or worsening symptoms occur.');
    setDischargeError('');
  };

  const handleDischarge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dischargeBed) return;
    if (!dischargeDiagnosis.trim() || !dischargePlan.trim()) {
      setDischargeError('Enter the final discharge diagnosis and follow-up plan.');
      return;
    }
    const summary = dischargePatientFromBed(dischargeBed.id, {
      dischargeDiagnosis: dischargeDiagnosis.trim(),
      dischargePlan: dischargePlan.trim(),
      followUpDate,
    });
    setDischargeBed(null);
    if (summary) setPrintSummary(summary);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`Inpatient Census · ${counts.occupied}/${counts.total} beds occupied`}
        title="Wards & Bed Management"
        description="Monitor live bed occupancy across wards, admit patients with automatic daily bed-rate billing, and coordinate discharges and bed turnover."
      />

      {/* Occupancy Strip */}
      <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 lg:grid-cols-4 overflow-hidden">
        {[
          { label: 'Total capacity', value: counts.total },
          { label: 'Occupied', value: counts.occupied },
          { label: 'Available', value: counts.available },
          { label: 'Cleaning / turnover', value: counts.cleaning },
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

      {/* Ward Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md w-fit overflow-x-auto max-w-full">
        {WARDS.map((ward) => (
          <button
            key={ward}
            type="button"
            onClick={() => setWardFilter(ward)}
            className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap transition-colors ${
              wardFilter === ward ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600 hover:text-[#0F172A]'
            }`}
          >
            {ward === 'all' ? 'All Wards' : ward}
          </button>
        ))}
      </div>

      {/* Visual Bed Grid */}
      {filteredBeds.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg">
          <EmptyState
            icon={<BedDouble className="w-5 h-5" />}
            title={activeData.beds.length === 0 ? 'No inpatient ward beds configured' : 'No beds in this ward filter'}
            description={
              activeData.beds.length === 0
                ? 'This hospital currently has a bed capacity of 0. Update its bed capacity in the Control Plane to initialize inpatient wards.'
                : 'Select another ward tab to inspect available beds.'
            }
          />
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {filteredBeds.map((bed) => {
          const patient = bed.patientId
            ? activeData.patients.find((p) => p.id === bed.patientId)
            : null;
          const doctor = bed.attendingDoctorId
            ? activeData.staff.find((s) => s.id === bed.attendingDoctorId)
            : null;

          return (
            <div
              key={bed.id}
              className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <BedDouble className="w-4 h-4 text-slate-400" />
                      <h3 className="font-mono font-semibold text-base text-[#0F172A]">
                        {bed.bedCode}
                      </h3>
                      <span className="text-xs text-slate-500">· Room {bed.roomNumber}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{bed.ward}</p>
                  </div>
                  <StatusIndicator
                    status={
                      bed.status === 'occupied'
                        ? 'active'
                        : bed.status === 'available'
                        ? 'trial'
                        : bed.status === 'cleaning'
                        ? 'pending'
                        : 'maintenance'
                    }
                    customLabel={bed.status}
                    compact
                  />
                </div>

                {bed.status === 'occupied' && patient ? (
                  <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-md space-y-1 text-xs">
                    <p className="font-semibold text-sm text-[#0F172A]">
                      {patient.firstName} {patient.lastName}
                    </p>
                    <p className="font-mono text-slate-500">{patient.mrn}</p>
                    {bed.admissionReason ? (
                      <p className="text-slate-600 pt-1">{bed.admissionReason}</p>
                    ) : null}
                    <p className="text-slate-400 pt-1">
                      {doctor?.name ?? 'Attending Physician'} · Admitted {formatDate(bed.admittedAt)}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-4">
                    {bed.status === 'available'
                      ? 'Sanitized and ready for inpatient admission.'
                      : bed.status === 'cleaning'
                      ? 'Housekeeping turnover in progress.'
                      : 'Temporarily offline for maintenance.'}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-slate-600">
                  {formatCurrency(bed.dailyRate, activeData.currency)} / day
                </span>

                {perms.canManageWards ? (
                  bed.status === 'available' ? (
                    <Button
                      size="sm"
                      variant="primary"
                      icon={<UserPlus className="w-3.5 h-3.5" />}
                      onClick={() => openAdmit(bed)}
                    >
                      Admit Patient
                    </Button>
                  ) : bed.status === 'occupied' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<LogOut className="w-3.5 h-3.5" />}
                      onClick={() => openDischarge(bed)}
                    >
                      Discharge
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                      onClick={() => setBedStatus(bed.id, 'available')}
                    >
                      Mark Ready
                    </Button>
                  )
                ) : (
                  <span className="text-xs text-slate-400">Read only</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Admit Patient Modal */}
      <Modal
        open={Boolean(admitBed)}
        onClose={() => setAdmitBed(null)}
        size="sm"
        title={admitBed ? `Admit Patient to ${admitBed.bedCode}` : 'Admit Patient'}
        description={
          admitBed
            ? `${admitBed.ward} · Daily rate ${formatCurrency(admitBed.dailyRate, activeData.currency)} is automatically posted to the patient's invoice.`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setAdmitBed(null)}>Cancel</Button>
            <Button variant="primary" onClick={handleAdmit} disabled={eligiblePatients.length === 0}>
              Confirm Admission
            </Button>
          </>
        }
      >
        <form onSubmit={handleAdmit} className="space-y-4">
          {error ? <p className="text-xs text-red-700">{error}</p> : null}
          {eligiblePatients.length === 0 ? (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded p-3">
              All registered patients are currently admitted. Register a new patient first.
            </p>
          ) : (
            <>
              <FormField label="Patient" htmlFor="adm-pt" required>
                <select id="adm-pt" value={patientId} onChange={(e) => setPatientId(e.target.value)} className={inputClassName}>
                  {eligiblePatients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.firstName} {p.lastName} ({p.mrn})
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Attending doctor" htmlFor="adm-doc" required>
                <select id="adm-doc" value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className={inputClassName}>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Admission reason / diagnosis" htmlFor="adm-rsn" required>
                <textarea id="adm-rsn" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Observation for acute gastroenteritis & IV rehydration" className={inputClassName} />
              </FormField>
            </>
          )}
        </form>
      </Modal>

      {/* Discharge Patient & Summary Generator Modal */}
      <Modal
        open={Boolean(dischargeBed)}
        onClose={() => setDischargeBed(null)}
        size="md"
        title={`Discharge Patient — Bed ${dischargeBed?.bedCode ?? ''}`}
        description="Generates a print-ready Discharge Summary, releases the patient record, and marks the bed for housekeeping turnover."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDischargeBed(null)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleDischarge}>
              Discharge &amp; Generate Summary
            </Button>
          </>
        }
      >
        <form onSubmit={handleDischarge} className="space-y-4">
          {dischargeError ? (
            <p className="text-xs text-red-700" role="alert">
              {dischargeError}
            </p>
          ) : null}
          <FormField label="Final discharge diagnosis" htmlFor="dis-dx" required>
            <input
              id="dis-dx"
              type="text"
              value={dischargeDiagnosis}
              onChange={(e) => setDischargeDiagnosis(e.target.value)}
              placeholder="e.g. Resolved hyperglycaemia, Type 2 Diabetes stable"
              className={inputClassName}
            />
          </FormField>
          <FormField label="Discharge medications & follow-up instructions" htmlFor="dis-plan" required>
            <textarea
              id="dis-plan"
              rows={3}
              value={dischargePlan}
              onChange={(e) => setDischargePlan(e.target.value)}
              className={inputClassName}
            />
          </FormField>
          <FormField label="Follow-up appointment date" htmlFor="dis-fu">
            <input
              id="dis-fu"
              type="date"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
              className={`${inputClassName} font-mono`}
            />
          </FormField>
        </form>
      </Modal>

      <DischargeSummaryPrintModal
        open={Boolean(printSummary)}
        onClose={() => setPrintSummary(null)}
        hospital={activeHospital}
        summary={printSummary}
        patient={printSummary ? activeData.patients.find((p) => p.id === printSummary.patientId) : undefined}
      />
    </div>
  );
}
