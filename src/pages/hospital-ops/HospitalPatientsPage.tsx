import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Download,
  Lock,
  Plus,
  Printer,
  Search,
  Stethoscope,
  Users,
} from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { evaluateVitalsAlerts, ROLE_PERMISSIONS } from '../../services/clinicalSafety';
import { NIGERIAN_HMO_PROVIDERS } from '../../services/hospitalOpsStorage';
import { downloadCsv, formatCurrency, formatDate } from '../../services/formatters';
import {
  BloodGroup,
  DischargeSummaryRecord,
  Genotype,
  HospitalPatient,
  InsuranceProvider,
} from '../../types/hospitalOps';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FormField, inputClassName } from '../../components/ui/FormField';
import { HospitalMark } from '../../components/ui/HospitalMark';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { Tabs } from '../../components/ui/Tabs';
import { VitalsModal } from '../../components/hospital-ops/VitalsModal';
import { DischargeSummaryPrintModal } from '../../components/hospital-ops/PrintableDocumentModal';

const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const GENOTYPES: Genotype[] = ['AA', 'AS', 'AC', 'SS', 'SC'];
const INSURERS: InsuranceProvider[] = NIGERIAN_HMO_PROVIDERS;

export function HospitalPatientsPage() {
  const {
    activeHospital,
    activeData,
    activeRole,
    preselectedEhrPatientId,
    clearPreselectedEhrPatient,
    registerPatient,
    openClinicalForPatient,
  } = useHospitalOps();
  const perms = ROLE_PERMISSIONS[activeRole];
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'outpatient' | 'admitted' | 'discharged'>('all');
  const [registerOpen, setRegisterOpen] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedEhrPatientId) {
      setSelectedPatientId(preselectedEhrPatientId);
      setEhrTab('summary');
      clearPreselectedEhrPatient();
    }
  }, [preselectedEhrPatientId, clearPreselectedEhrPatient]);
  const [ehrTab, setEhrTab] = useState<'summary' | 'vitals' | 'consults' | 'labs' | 'rx' | 'discharges' | 'billing'>('summary');
  const [vitalsTarget, setVitalsTarget] = useState<HospitalPatient | null>(null);
  const [printDischarge, setPrintDischarge] = useState<DischargeSummaryRecord | null>(null);

  // Register form state
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Female');
  const [dateOfBirth, setDateOfBirth] = useState('1990-05-15');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [nextOfKinName, setNextOfKinName] = useState('');
  const [nextOfKinPhone, setNextOfKinPhone] = useState('');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');
  const [genotype, setGenotype] = useState<Genotype>('AA');
  const [allergiesText, setAllergiesText] = useState('');
  const [conditionsText, setConditionsText] = useState('');
  const [insuranceProvider, setInsuranceProvider] = useState<InsuranceProvider>('Self-Pay');
  const [policyNumber, setPolicyNumber] = useState('');
  const [error, setError] = useState('');

  const filtered = useMemo(() => {
    if (!activeData) return [];
    const q = search.trim().toLowerCase();
    return activeData.patients.filter((p) => {
      if (statusFilter !== 'all' && p.admissionStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        `${p.firstName} ${p.lastName}`.toLowerCase().includes(q) ||
        p.mrn.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.insuranceProvider.toLowerCase().includes(q)
      );
    });
  }, [activeData, search, statusFilter]);

  const selectedPatient = useMemo(
    () => activeData?.patients.find((p) => p.id === selectedPatientId) ?? null,
    [activeData, selectedPatientId]
  );

  if (!activeData) return null;

  const handleExportCsv = () => {
    downloadCsv(
      `${activeData.tenantCode}-patients-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'MRN',
        'First Name',
        'Last Name',
        'Gender',
        'Date of Birth',
        'Phone',
        'Email',
        'Blood Group',
        'Genotype',
        'HMO / Payer',
        'Policy Number',
        'Allergies',
        'Admission Status',
        'Registered At',
      ],
      filtered.map((p) => [
        p.mrn,
        p.firstName,
        p.lastName,
        p.gender,
        p.dateOfBirth,
        p.phone,
        p.email,
        p.bloodGroup,
        p.genotype,
        p.insuranceProvider,
        p.insurancePolicyNumber ?? '',
        p.allergies.join('; '),
        p.admissionStatus,
        p.registeredAt,
      ])
    );
  };

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim() || !phone.trim()) {
      setError('First name, last name, and telephone number are required.');
      return;
    }
    setError('');
    const created = registerPatient({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      gender,
      dateOfBirth,
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim() || 'Not provided',
      nextOfKinName: nextOfKinName.trim() || 'Not recorded',
      nextOfKinPhone: nextOfKinPhone.trim() || phone.trim(),
      bloodGroup,
      genotype,
      allergies: allergiesText.split(',').map((s) => s.trim()).filter(Boolean),
      chronicConditions: conditionsText.split(',').map((s) => s.trim()).filter(Boolean),
      insuranceProvider,
      insurancePolicyNumber: insuranceProvider === 'Self-Pay' ? undefined : policyNumber.trim() || undefined,
    });
    if (created) {
      setFirstName('');
      setLastName('');
      setPhone('');
      setEmail('');
      setAddress('');
      setNextOfKinName('');
      setNextOfKinPhone('');
      setAllergiesText('');
      setConditionsText('');
      setPolicyNumber('');
      setRegisterOpen(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`Master Patient Index · ${activeData.patients.length} registered records`}
        title="Patients & EHR"
        description="Search patient records, register new patients with auto-generated MRNs, capture longitudinal triage vitals, and review unified EHR histories."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" icon={<Download className="w-4 h-4" />} onClick={handleExportCsv}>
              Export CSV
            </Button>
            {perms.canRegisterPatients ? (
              <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setRegisterOpen(true)}>
                Register New Patient
              </Button>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 border border-slate-200 bg-slate-50 rounded-md px-3 py-1.5">
                <Lock className="w-3.5 h-3.5" />
                Read-only registration
              </span>
            )}
          </div>
        }
      />

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, MRN, phone, or HMO..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <select
            aria-label="Filter patient status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          >
            <option value="all">All statuses</option>
            <option value="outpatient">Outpatient</option>
            <option value="admitted">Admitted</option>
            <option value="discharged">Discharged</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Users className="w-5 h-5" />}
            title={activeData.patients.length === 0 ? 'No patients registered yet' : 'No matching patients'}
            description={
              activeData.patients.length === 0
                ? 'Register your first patient to generate an MRN, record triage vitals, and start clinical care.'
                : 'Adjust your search filter or register a new patient into the EHR.'
            }
            action={
              perms.canRegisterPatients && activeData.patients.length === 0 ? (
                <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setRegisterOpen(true)}>
                  Register First Patient
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                  <th className="py-3 px-5">Patient &amp; MRN</th>
                  <th className="py-3 px-3 hidden md:table-cell">Blood / Genotype</th>
                  <th className="py-3 px-3">Payer / HMO</th>
                  <th className="py-3 px-3 hidden lg:table-cell">Latest Vitals</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13.5px]">
                {filtered.map((p) => {
                  const latest = p.vitalsHistory[0];
                  const vitalAlerts = evaluateVitalsAlerts(latest);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPatientId(p.id);
                            setEhrTab('summary');
                          }}
                          className="flex items-center gap-3 text-left group"
                        >
                          <HospitalMark name={`${p.firstName} ${p.lastName}`} primaryColor="#1E3A5F" size="sm" />
                          <div>
                            <p className="font-medium text-[#0F172A] group-hover:text-[#1D4ED8]">
                              {p.firstName} {p.lastName}
                            </p>
                            <p className="text-xs font-mono text-slate-500">
                              {p.mrn} · {p.gender}
                              {p.allergies.length > 0 ? (
                                <span className="ml-1.5 font-sans font-semibold text-red-700">
                                  · Allergy: {p.allergies[0]}
                                </span>
                              ) : null}
                            </p>
                          </div>
                        </button>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-700 hidden md:table-cell">
                        {p.bloodGroup} · {p.genotype}
                      </td>
                      <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                        {p.insuranceProvider}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-600 hidden lg:table-cell">
                        {latest ? (
                          <div>
                            <span className="whitespace-nowrap">
                              {latest.bloodPressure} · {latest.temperatureC}°C · {latest.spo2Percent}%
                            </span>
                            {vitalAlerts.length > 0 ? (
                              <span
                                className={`flex items-center gap-1 mt-0.5 font-sans text-[11px] font-semibold ${
                                  vitalAlerts.some((a) => a.severity === 'critical')
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                                }`}
                              >
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                {vitalAlerts.map((a) => a.label).join(', ')}
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          'No vitals yet'
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <StatusIndicator
                          status={p.admissionStatus === 'admitted' ? 'active' : p.admissionStatus === 'outpatient' ? 'trial' : 'disabled'}
                          customLabel={p.admissionStatus}
                          compact
                        />
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap space-x-2">
                        {perms.canRecordVitals ? (
                          <button
                            type="button"
                            onClick={() => setVitalsTarget(p)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-[#0B1628]"
                          >
                            <Activity className="w-3.5 h-3.5" />
                            Vitals
                          </button>
                        ) : null}
                        {perms.canWriteClinical ? (
                          <button
                            type="button"
                            onClick={() => openClinicalForPatient(p.id)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline"
                          >
                            <Stethoscope className="w-3.5 h-3.5" />
                            Consult
                          </button>
                        ) : null}
                        {!perms.canRecordVitals && !perms.canWriteClinical ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPatientId(p.id);
                              setEhrTab('summary');
                            }}
                            className="text-xs font-medium text-[#1D4ED8] hover:underline"
                          >
                            View Summary
                          </button>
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

      {/* Register Patient Modal */}
      <Modal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        size="lg"
        title="Register New Patient"
        description={`Auto-assigns next MRN in sequence (${activeData.tenantCode}-2026-${String(activeData.nextMrnSequence).padStart(4, '0')}).`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRegisterOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleRegister}>
              Register Patient
            </Button>
          </>
        }
      >
        <form onSubmit={handleRegister} className="space-y-5">
          {error ? (
            <p className="text-xs text-red-700" role="alert">
              {error}
            </p>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="First name" htmlFor="pt-fn" required>
              <input id="pt-fn" type="text" value={firstName} onChange={(e) => setFirstName(e.target.value)} className={inputClassName} />
            </FormField>
            <FormField label="Last name" htmlFor="pt-ln" required>
              <input id="pt-ln" type="text" value={lastName} onChange={(e) => setLastName(e.target.value)} className={inputClassName} />
            </FormField>
            <FormField label="Gender" htmlFor="pt-gen">
              <select id="pt-gen" value={gender} onChange={(e) => setGender(e.target.value as typeof gender)} className={inputClassName}>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </FormField>
            <FormField label="Date of birth" htmlFor="pt-dob">
              <input id="pt-dob" type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className={`${inputClassName} font-mono`} />
            </FormField>
            <FormField label="Phone number" htmlFor="pt-ph" required>
              <input id="pt-ph" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={`${inputClassName} font-mono`} />
            </FormField>
            <FormField label="Email address" htmlFor="pt-em">
              <input id="pt-em" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClassName} />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Home address" htmlFor="pt-addr">
                <input id="pt-addr" type="text" value={address} onChange={(e) => setAddress(e.target.value)} className={inputClassName} />
              </FormField>
            </div>
            <FormField label="Blood group" htmlFor="pt-bg">
              <select id="pt-bg" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value as BloodGroup)} className={inputClassName}>
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Genotype" htmlFor="pt-gt">
              <select id="pt-gt" value={genotype} onChange={(e) => setGenotype(e.target.value as Genotype)} className={inputClassName}>
                {GENOTYPES.map((gt) => (
                  <option key={gt} value={gt}>{gt}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Insurance / HMO" htmlFor="pt-ins">
              <select id="pt-ins" value={insuranceProvider} onChange={(e) => setInsuranceProvider(e.target.value as InsuranceProvider)} className={inputClassName}>
                {INSURERS.map((ins) => (
                  <option key={ins} value={ins}>{ins}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Policy number" htmlFor="pt-pol">
              <input
                id="pt-pol"
                type="text"
                disabled={insuranceProvider === 'Self-Pay'}
                value={policyNumber}
                onChange={(e) => setPolicyNumber(e.target.value)}
                placeholder={insuranceProvider === 'Self-Pay' ? 'Not applicable' : 'e.g. HYG-2026-8841'}
                className={`${inputClassName} font-mono`}
              />
            </FormField>
            <FormField label="Allergies (comma-separated)" htmlFor="pt-alg">
              <input id="pt-alg" type="text" value={allergiesText} onChange={(e) => setAllergiesText(e.target.value)} placeholder="Penicillin, Latex" className={inputClassName} />
            </FormField>
            <FormField label="Chronic conditions" htmlFor="pt-cond">
              <input id="pt-cond" type="text" value={conditionsText} onChange={(e) => setConditionsText(e.target.value)} placeholder="Hypertension, Asthma" className={inputClassName} />
            </FormField>
            <FormField label="Next of kin name" htmlFor="pt-nok">
              <input id="pt-nok" type="text" value={nextOfKinName} onChange={(e) => setNextOfKinName(e.target.value)} className={inputClassName} />
            </FormField>
            <FormField label="Next of kin phone" htmlFor="pt-nokp">
              <input id="pt-nokp" type="tel" value={nextOfKinPhone} onChange={(e) => setNextOfKinPhone(e.target.value)} className={`${inputClassName} font-mono`} />
            </FormField>
          </div>
        </form>
      </Modal>

      {/* Patient EHR Modal */}
      {selectedPatient ? (
        <Modal
          open={Boolean(selectedPatient)}
          onClose={() => setSelectedPatientId(null)}
          size="xl"
          title={`${selectedPatient.firstName} ${selectedPatient.lastName}`}
          description={`${selectedPatient.mrn} · ${selectedPatient.gender} · DOB ${formatDate(selectedPatient.dateOfBirth)} · ${selectedPatient.insuranceProvider}`}
          footer={
            <>
              {perms.canRecordVitals ? (
                <Button variant="secondary" onClick={() => setVitalsTarget(selectedPatient)}>
                  Record Vitals
                </Button>
              ) : null}
              {perms.canWriteClinical ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    const id = selectedPatient.id;
                    setSelectedPatientId(null);
                    openClinicalForPatient(id);
                  }}
                >
                  Open Consultation Desk
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => setSelectedPatientId(null)}>
                  Close
                </Button>
              )}
            </>
          }
        >
          <div className="space-y-5">
            {selectedPatient.allergies.length > 0 ? (
              <div className="px-4 py-2.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-900">
                <strong className="font-semibold">Allergy Alert:</strong> {selectedPatient.allergies.join(', ')}
              </div>
            ) : null}

            <Tabs
              activeId={ehrTab}
              onChange={setEhrTab}
              items={[
                { id: 'summary', label: 'Summary' },
                { id: 'vitals', label: 'Vitals', count: selectedPatient.vitalsHistory.length },
                { id: 'consults', label: 'Consultations', count: activeData.consultations.filter((c) => c.patientId === selectedPatient.id).length },
                { id: 'labs', label: 'Lab Reports', count: activeData.labOrders.filter((l) => l.patientId === selectedPatient.id).length },
                { id: 'rx', label: 'Prescriptions', count: activeData.prescriptions.filter((r) => r.patientId === selectedPatient.id).length },
                { id: 'discharges', label: 'Discharges', count: (activeData.dischargeSummaries ?? []).filter((d) => d.patientId === selectedPatient.id).length },
                { id: 'billing', label: 'Invoices', count: activeData.invoices.filter((i) => i.patientId === selectedPatient.id).length },
              ]}
            />

            {ehrTab === 'summary' ? (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Contact</dt>
                  <dd className="mt-0.5 font-mono text-xs text-[#0F172A]">{selectedPatient.phone}</dd>
                  <dd className="text-xs text-slate-600">{selectedPatient.email || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Address</dt>
                  <dd className="mt-0.5 text-[#0F172A]">{selectedPatient.address}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Blood Group &amp; Genotype</dt>
                  <dd className="mt-0.5 font-mono text-[#0F172A]">{selectedPatient.bloodGroup} · {selectedPatient.genotype}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Chronic Conditions</dt>
                  <dd className="mt-0.5 text-[#0F172A]">
                    {selectedPatient.chronicConditions.length > 0 ? selectedPatient.chronicConditions.join(', ') : 'None recorded'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Next of Kin</dt>
                  <dd className="mt-0.5 text-[#0F172A]">{selectedPatient.nextOfKinName} · {selectedPatient.nextOfKinPhone}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Coverage</dt>
                  <dd className="mt-0.5 text-[#0F172A]">
                    {selectedPatient.insuranceProvider}
                    {selectedPatient.insurancePolicyNumber ? ` (${selectedPatient.insurancePolicyNumber})` : ''}
                  </dd>
                </div>
              </dl>
            ) : null}

            {ehrTab === 'vitals' ? (
              <div className="divide-y divide-slate-100">
                {selectedPatient.vitalsHistory.length === 0 ? (
                  <p className="py-6 text-sm text-slate-500 text-center">No vitals recorded yet.</p>
                ) : (
                  selectedPatient.vitalsHistory.map((v) => {
                    const rowAlerts = evaluateVitalsAlerts(v);
                    return (
                      <div key={v.id} className="py-3 text-sm space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span>Recorded by {v.recordedBy}</span>
                          <span className="font-mono">{formatDate(v.recordedAt, true)}</span>
                        </div>
                        <p className="font-mono text-xs text-[#0F172A]">
                          BP {v.bloodPressure} mmHg · Temp {v.temperatureC}°C · Pulse {v.pulseBpm} bpm · SpO2 {v.spo2Percent}% · RR {v.respiratoryRate}/min · Wt {v.weightKg}kg
                        </p>
                        {rowAlerts.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-2">
                            {rowAlerts.map((alert) => (
                              <span
                                key={alert.metric}
                                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border ${
                                  alert.severity === 'critical'
                                    ? 'bg-red-50 border-red-200 text-red-800'
                                    : 'bg-amber-50 border-amber-200 text-amber-800'
                                }`}
                              >
                                <AlertTriangle className="w-3 h-3" />
                                {alert.label}: {alert.value}
                              </span>
                            ))}
                          </div>
                        ) : null}
                        {v.notes ? <p className="text-xs text-slate-600">{v.notes}</p> : null}
                      </div>
                    );
                  })
                )}
              </div>
            ) : null}

            {ehrTab === 'consults' ? (
              !perms.canViewClinicalNotes ? (
                <div className="py-10 px-6 text-center bg-slate-50 border border-slate-200 rounded-md">
                  <Lock className="w-5 h-5 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-[#0F172A]">
                    Restricted to Clinical Staff
                  </p>
                  <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                    Physician SOAP notes and diagnosis records are masked for confidentiality under your current role permission scope.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {activeData.consultations.filter((c) => c.patientId === selectedPatient.id).length === 0 ? (
                    <p className="py-6 text-sm text-slate-500 text-center">No consultations recorded yet.</p>
                  ) : (
                    activeData.consultations
                      .filter((c) => c.patientId === selectedPatient.id)
                      .map((c) => (
                        <div key={c.id} className="py-3.5 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-sm text-[#0F172A]">
                              {c.diagnosisCode} — {c.diagnosisName}
                            </span>
                            <span className="font-mono text-slate-500">{formatDate(c.createdAt, true)}</span>
                          </div>
                          <p className="text-slate-600"><strong>S:</strong> {c.subjective}</p>
                          <p className="text-slate-600"><strong>O:</strong> {c.objective}</p>
                          <p className="text-slate-600"><strong>A:</strong> {c.assessment}</p>
                          <p className="text-slate-600"><strong>P:</strong> {c.plan}</p>
                          <p className="text-slate-400">Clinician: {c.doctorName}</p>
                        </div>
                      ))
                  )}
                </div>
              )
            ) : null}

            {ehrTab === 'labs' ? (
              <div className="divide-y divide-slate-100">
                {activeData.labOrders.filter((l) => l.patientId === selectedPatient.id).length === 0 ? (
                  <p className="py-6 text-sm text-slate-500 text-center">No lab orders for this patient.</p>
                ) : (
                  activeData.labOrders
                    .filter((l) => l.patientId === selectedPatient.id)
                    .map((l) => (
                      <div key={l.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                        <div>
                          <p className="font-medium text-sm text-[#0F172A]">{l.testName}</p>
                          <p className="text-slate-500 font-mono">
                            {l.orderNumber} · {formatDate(l.orderedAt)}
                          </p>
                          {l.resultValue ? (
                            <p className="mt-1 font-mono text-[#0F172A]">
                              Result: <strong>{l.resultValue} {l.unit}</strong> ({l.flag}) · Ref: {l.referenceRange}
                            </p>
                          ) : null}
                        </div>
                        <StatusIndicator status={l.status === 'completed' ? 'active' : 'pending'} customLabel={l.status.replace(/_/g, ' ')} compact />
                      </div>
                    ))
                )}
              </div>
            ) : null}

            {ehrTab === 'rx' ? (
              <div className="divide-y divide-slate-100">
                {activeData.prescriptions.filter((r) => r.patientId === selectedPatient.id).length === 0 ? (
                  <p className="py-6 text-sm text-slate-500 text-center">No prescriptions issued yet.</p>
                ) : (
                  activeData.prescriptions
                    .filter((r) => r.patientId === selectedPatient.id)
                    .map((r) => (
                      <div key={r.id} className="py-3 space-y-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-[#0F172A]">{r.rxNumber}</span>
                          <StatusIndicator status={r.status === 'dispensed' ? 'active' : 'pending'} customLabel={r.status} compact />
                        </div>
                        <p className="text-slate-600">
                          {r.items.map((i) => `${i.medicationName} (${i.dosage}, ${i.frequency})`).join(' · ')}
                        </p>
                      </div>
                    ))
                )}
              </div>
            ) : null}

            {ehrTab === 'discharges' ? (
              <div className="divide-y divide-slate-100">
                {(activeData.dischargeSummaries ?? []).filter((d) => d.patientId === selectedPatient.id).length === 0 ? (
                  <p className="py-6 text-sm text-slate-500 text-center">No discharge summaries issued yet.</p>
                ) : (
                  (activeData.dischargeSummaries ?? [])
                    .filter((d) => d.patientId === selectedPatient.id)
                    .map((d) => (
                      <div key={d.id} className="py-3 flex items-start justify-between gap-4 text-xs">
                        <div className="space-y-0.5">
                          <p className="font-mono font-semibold text-[#0F172A]">
                            {d.summaryNumber} · {d.ward} ({d.bedCode})
                          </p>
                          <p className="text-slate-700">
                            {perms.canViewClinicalNotes ? d.dischargeDiagnosis : 'Restricted to Clinical Staff'}
                          </p>
                          <p className="text-slate-500 font-mono">
                            Discharged {formatDate(d.dischargedAt)} · Follow-up {d.followUpDate || 'TBD'}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<Printer className="w-3.5 h-3.5" />}
                          onClick={() => setPrintDischarge(d)}
                        >
                          Print
                        </Button>
                      </div>
                    ))
                )}
              </div>
            ) : null}

            {ehrTab === 'billing' ? (
              <div className="divide-y divide-slate-100">
                {activeData.invoices.filter((i) => i.patientId === selectedPatient.id).length === 0 ? (
                  <p className="py-6 text-sm text-slate-500 text-center">No invoices generated yet.</p>
                ) : (
                  activeData.invoices
                    .filter((i) => i.patientId === selectedPatient.id)
                    .map((inv) => (
                      <div key={inv.id} className="py-3 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-mono font-semibold text-[#0F172A]">{inv.invoiceNumber}</p>
                          <p className="text-slate-500">{inv.items.length} line items · Total {formatCurrency(inv.subtotal, activeData.currency)}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-mono text-[#0F172A]">Balance: {formatCurrency(inv.balanceDue, activeData.currency)}</p>
                          <StatusIndicator status={inv.status === 'paid' ? 'active' : inv.status === 'partially_paid' ? 'expiring' : 'past_due'} customLabel={inv.status.replace(/_/g, ' ')} compact />
                        </div>
                      </div>
                    ))
                )}
              </div>
            ) : null}
          </div>
        </Modal>
      ) : null}

      <VitalsModal
        open={Boolean(vitalsTarget)}
        onClose={() => setVitalsTarget(null)}
        patient={vitalsTarget}
      />

      {activeHospital ? (
        <DischargeSummaryPrintModal
          open={Boolean(printDischarge)}
          onClose={() => setPrintDischarge(null)}
          hospital={activeHospital}
          summary={printDischarge}
          patient={printDischarge ? activeData.patients.find((p) => p.id === printDischarge.patientId) : undefined}
        />
      ) : null}
    </div>
  );
}
