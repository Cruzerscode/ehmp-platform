import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Download,
  Lock,
  Plus,
  Search,
  Send,
  Stethoscope,
  Users,
} from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { evaluateVitalsAlerts, ROLE_PERMISSIONS } from '../../services/clinicalSafety';
import { NIGERIAN_HMO_PROVIDERS } from '../../services/hospitalOpsStorage';
import { downloadCsv } from '../../services/formatters';
import {
  BloodGroup,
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
import { VitalsModal } from '../../components/hospital-ops/VitalsModal';

const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const GENOTYPES: Genotype[] = ['AA', 'AS', 'AC', 'SS', 'SC'];
const INSURERS: InsuranceProvider[] = NIGERIAN_HMO_PROVIDERS;

export function HospitalPatientsPage() {
  const {
    activeData,
    activeRole,
    preselectedEhrPatientId,
    clearPreselectedEhrPatient,
    registerPatient,
    openClinicalForPatient,
    openPatientProfile,
    sendPatientToNurse,
  } = useHospitalOps();
  const perms = ROLE_PERMISSIONS[activeRole];
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'outpatient' | 'admitted' | 'discharged'>('all');
  const [registerOpen, setRegisterOpen] = useState(false);

  useEffect(() => {
    if (preselectedEhrPatientId) {
      openPatientProfile(preselectedEhrPatientId);
      clearPreselectedEhrPatient();
    }
  }, [preselectedEhrPatientId, clearPreselectedEhrPatient, openPatientProfile]);
  const [vitalsTarget, setVitalsTarget] = useState<HospitalPatient | null>(null);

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
                          onClick={() => openPatientProfile(p.id)}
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
                      <td className="py-3 px-5 text-right whitespace-nowrap space-x-2.5">
                        {activeRole !== 'lab_scientist' ? (
                          <button
                            type="button"
                            onClick={() => sendPatientToNurse(p.id, 'General Triage / Nursing Review')}
                            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
                          >
                            <Send className="w-3 h-3" />
                            Send to Nurse
                          </button>
                        ) : null}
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
                        <button
                          type="button"
                          onClick={() => openPatientProfile(p.id)}
                          className="text-xs font-medium text-[#1D4ED8] hover:underline"
                        >
                          View Profile
                        </button>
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

      <VitalsModal
        open={Boolean(vitalsTarget)}
        onClose={() => setVitalsTarget(null)}
        patient={vitalsTarget}
      />
    </div>
  );
}
