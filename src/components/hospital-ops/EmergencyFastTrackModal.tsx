import React, { useState } from 'react';
import { Siren } from 'lucide-react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { BloodGroup, HospitalPatient } from '../../types/hospitalOps';
import { Button } from '../ui/Button';
import { FormField, inputClassName } from '../ui/FormField';
import { Modal } from '../ui/Modal';

const BLOOD_GROUPS: BloodGroup[] = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export function EmergencyFastTrackModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { activeData, emergencyFastTrack } = useHospitalOps();
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [existingPatientId, setExistingPatientId] = useState('');

  // New emergency patient fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [gender, setGender] = useState<HospitalPatient['gender']>('Male');
  const [phone, setPhone] = useState('');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');

  // Critical vitals
  const [bloodPressure, setBloodPressure] = useState('92/58');
  const [pulseBpm, setPulseBpm] = useState('118');
  const [spo2Percent, setSpo2Percent] = useState('91');
  const [temperatureC, setTemperatureC] = useState('38.4');
  const [complaint, setComplaint] = useState('');
  const [error, setError] = useState('');

  if (!activeData) return null;

  const onDutyDoctor =
    activeData.staff.find((s) => s.role === 'doctor' && s.status === 'active') ??
    activeData.staff.find((s) => s.role === 'doctor') ??
    activeData.staff[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaint.trim()) {
      setError('Enter the presenting emergency complaint.');
      return;
    }
    if (mode === 'existing') {
      const targetId = existingPatientId || activeData.patients[0]?.id;
      if (!targetId) {
        setError('Select a patient record.');
        return;
      }
      setError('');
      emergencyFastTrack({
        existingPatientId: targetId,
        vitals: {
          bloodPressure,
          pulseBpm: Number(pulseBpm) || 110,
          spo2Percent: Number(spo2Percent) || 95,
          temperatureC: Number(temperatureC) || 37.5,
        },
        presentingComplaint: complaint,
      });
    } else {
      if (!firstName.trim() || !lastName.trim()) {
        setError('Enter first and last name (use "Unknown / Trauma" if unidentified).');
        return;
      }
      setError('');
      emergencyFastTrack({
        newPatient: { firstName, lastName, gender, phone, bloodGroup },
        vitals: {
          bloodPressure,
          pulseBpm: Number(pulseBpm) || 110,
          spo2Percent: Number(spo2Percent) || 95,
          temperatureC: Number(temperatureC) || 37.5,
        },
        presentingComplaint: complaint,
      });
    }
    setFirstName('');
    setLastName('');
    setPhone('');
    setComplaint('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Emergency Walk-In Fast-Track"
      description={`One-step intake: registers patient, logs critical vitals, creates an Emergency queue token assigned to ${onDutyDoctor?.name ?? 'on-duty doctor'}, and opens the EMR desk immediately.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            type="submit"
            form="emergency-fast-track-form"
            icon={<Siren className="w-4 h-4" />}
          >
            Activate Emergency Fast-Track
          </Button>
        </>
      }
    >
      <form id="emergency-fast-track-form" onSubmit={handleSubmit} className="space-y-5">
        {error ? (
          <p className="text-xs text-red-700 font-medium" role="alert">
            {error}
          </p>
        ) : null}

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md w-fit">
          <button
            type="button"
            onClick={() => setMode('new')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
              mode === 'new' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
            }`}
          >
            New Walk-In Patient
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('existing');
              if (!existingPatientId) setExistingPatientId(activeData.patients[0]?.id ?? '');
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
              mode === 'existing' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
            }`}
          >
            Existing Patient
          </button>
        </div>

        {mode === 'new' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="First name" htmlFor="em-fn" required>
              <input id="em-fn" type="text" value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="e.g. David" className={inputClassName} />
            </FormField>
            <FormField label="Last name" htmlFor="em-ln" required>
              <input id="em-ln" type="text" value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="e.g. Mensah" className={inputClassName} />
            </FormField>
            <FormField label="Gender" htmlFor="em-gen">
              <select id="em-gen" value={gender} onChange={(e) => setGender(e.target.value as HospitalPatient['gender'])} className={inputClassName}>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </FormField>
            <div className="grid grid-cols-2 gap-2.5">
              <FormField label="Phone" htmlFor="em-ph">
                <input id="em-ph" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Optional" className={`${inputClassName} font-mono`} />
              </FormField>
              <FormField label="Blood group" htmlFor="em-bg">
                <select id="em-bg" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value as BloodGroup)} className={inputClassName}>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>{bg}</option>
                  ))}
                </select>
              </FormField>
            </div>
          </div>
        ) : (
          <FormField label="Select existing patient" htmlFor="em-existing" required>
            <select
              id="em-existing"
              value={existingPatientId || activeData.patients[0]?.id || ''}
              onChange={(e) => setExistingPatientId(e.target.value)}
              className={inputClassName}
            >
              {activeData.patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.firstName} {p.lastName} ({p.mrn}) · {p.bloodGroup}
                </option>
              ))}
            </select>
          </FormField>
        )}

        <div className="p-4 rounded-md bg-red-50/70 border border-red-200 space-y-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-red-800">
            Immediate Triage Vitals
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <FormField label="BP (mmHg)" htmlFor="em-bp" required>
              <input id="em-bp" type="text" value={bloodPressure} onChange={(e) => setBloodPressure(e.target.value)} className={`${inputClassName} font-mono`} required />
            </FormField>
            <FormField label="Pulse (bpm)" htmlFor="em-hr" required>
              <input id="em-hr" type="number" value={pulseBpm} onChange={(e) => setPulseBpm(e.target.value)} className={`${inputClassName} font-mono tabular-nums`} required />
            </FormField>
            <FormField label="SpO2 (%)" htmlFor="em-spo2" required>
              <input id="em-spo2" type="number" min={40} max={100} value={spo2Percent} onChange={(e) => setSpo2Percent(e.target.value)} className={`${inputClassName} font-mono tabular-nums`} required />
            </FormField>
            <FormField label="Temp (°C)" htmlFor="em-temp" required>
              <input id="em-temp" type="number" step="0.1" value={temperatureC} onChange={(e) => setTemperatureC(e.target.value)} className={`${inputClassName} font-mono tabular-nums`} required />
            </FormField>
          </div>
        </div>

        <FormField label="Emergency presenting complaint / triage summary" htmlFor="em-complaint" required>
          <textarea
            id="em-complaint"
            rows={2}
            value={complaint}
            onChange={(e) => setComplaint(e.target.value)}
            placeholder="e.g. Acute chest pain with diaphoresis, trauma laceration, respiratory distress..."
            className={inputClassName}
            required
          />
        </FormField>
      </form>
    </Modal>
  );
}
