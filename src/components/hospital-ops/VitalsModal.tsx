import React, { useState } from 'react';
import { useHospitalOps } from '../../context/HospitalOpsContext';
import { HospitalPatient } from '../../types/hospitalOps';
import { Button } from '../ui/Button';
import { FormField, inputClassName } from '../ui/FormField';
import { Modal } from '../ui/Modal';

interface VitalsModalProps {
  open: boolean;
  onClose: () => void;
  patient: HospitalPatient | null;
  appointmentId?: string;
}

export function VitalsModal({ open, onClose, patient, appointmentId }: VitalsModalProps) {
  const { recordVitals } = useHospitalOps();
  const [bloodPressure, setBloodPressure] = useState('120/80');
  const [temperatureC, setTemperatureC] = useState('36.8');
  const [pulseBpm, setPulseBpm] = useState('76');
  const [spo2Percent, setSpo2Percent] = useState('98');
  const [respiratoryRate, setRespiratoryRate] = useState('16');
  const [weightKg, setWeightKg] = useState('72');
  const [heightCm, setHeightCm] = useState('172');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  if (!patient) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bloodPressure.trim() || !bloodPressure.includes('/')) {
      setError('Enter blood pressure in systolic/diastolic format (e.g. 120/80).');
      return;
    }
    setError('');
    recordVitals(
      patient.id,
      {
        bloodPressure: bloodPressure.trim(),
        temperatureC: Number(temperatureC) || 36.8,
        pulseBpm: Number(pulseBpm) || 76,
        spo2Percent: Number(spo2Percent) || 98,
        respiratoryRate: Number(respiratoryRate) || 16,
        weightKg: Number(weightKg) || 70,
        heightCm: Number(heightCm) || 170,
        notes: notes.trim() || undefined,
      },
      appointmentId
    );
    setNotes('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="Record Triage Vitals"
      description={`${patient.firstName} ${patient.lastName} · ${patient.mrn}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit}>
            Save Vitals
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <p className="text-xs text-red-700" role="alert">
            {error}
          </p>
        ) : null}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
          <FormField label="Blood pressure (mmHg)" htmlFor="vit-bp" required>
            <input
              id="vit-bp"
              type="text"
              value={bloodPressure}
              onChange={(e) => setBloodPressure(e.target.value)}
              placeholder="120/80"
              className={`${inputClassName} font-mono tabular-nums`}
            />
          </FormField>
          <FormField label="Temperature (°C)" htmlFor="vit-temp" required>
            <input
              id="vit-temp"
              type="number"
              step="0.1"
              value={temperatureC}
              onChange={(e) => setTemperatureC(e.target.value)}
              className={`${inputClassName} font-mono tabular-nums`}
            />
          </FormField>
          <FormField label="Pulse (bpm)" htmlFor="vit-pulse" required>
            <input
              id="vit-pulse"
              type="number"
              value={pulseBpm}
              onChange={(e) => setPulseBpm(e.target.value)}
              className={`${inputClassName} font-mono tabular-nums`}
            />
          </FormField>
          <FormField label="SpO2 (%)" htmlFor="vit-spo2" required>
            <input
              id="vit-spo2"
              type="number"
              min={50}
              max={100}
              value={spo2Percent}
              onChange={(e) => setSpo2Percent(e.target.value)}
              className={`${inputClassName} font-mono tabular-nums`}
            />
          </FormField>
          <FormField label="Resp. rate (/min)" htmlFor="vit-rr" required>
            <input
              id="vit-rr"
              type="number"
              value={respiratoryRate}
              onChange={(e) => setRespiratoryRate(e.target.value)}
              className={`${inputClassName} font-mono tabular-nums`}
            />
          </FormField>
          <FormField label="Weight (kg)" htmlFor="vit-wt">
            <input
              id="vit-wt"
              type="number"
              step="0.5"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              className={`${inputClassName} font-mono tabular-nums`}
            />
          </FormField>
        </div>

        <FormField label="Height (cm)" htmlFor="vit-ht">
          <input
            id="vit-ht"
            type="number"
            value={heightCm}
            onChange={(e) => setHeightCm(e.target.value)}
            className={`${inputClassName} font-mono tabular-nums max-w-[160px]`}
          />
        </FormField>

        <FormField label="Triage nursing notes" htmlFor="vit-notes">
          <textarea
            id="vit-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Pain scale, presenting observations, or urgent flags"
            className={inputClassName}
          />
        </FormField>
      </form>
    </Modal>
  );
}
