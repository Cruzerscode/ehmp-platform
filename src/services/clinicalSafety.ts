import { HospitalStaffRole, PatientVitals, PharmacyMedication } from '../types/hospitalOps';

export interface RolePermissionMeta {
  scopeLabel: string;
  description: string;
  canWriteClinical: boolean;
  canViewClinicalNotes: boolean;
  canRecordVitals: boolean;
  canVerifyLabs: boolean;
  canManagePharmacy: boolean;
  canManageBilling: boolean;
  canManageWards: boolean;
  canManageStaff: boolean;
  canRegisterPatients: boolean;
  canManageAppointments: boolean;
  canViewAuditLogs: boolean;
}

export const ROLE_PERMISSIONS: Record<HospitalStaffRole, RolePermissionMeta> = {
  hospital_admin: {
    scopeLabel: 'Full Access',
    description: 'Unrestricted access to clinical, operational, financial, staff, and audit modules.',
    canWriteClinical: true,
    canViewClinicalNotes: true,
    canRecordVitals: true,
    canVerifyLabs: true,
    canManagePharmacy: true,
    canManageBilling: true,
    canManageWards: true,
    canManageStaff: true,
    canRegisterPatients: true,
    canManageAppointments: true,
    canViewAuditLogs: true,
  },
  doctor: {
    scopeLabel: 'Clinical Access',
    description: 'Full access to EMR, patients, queue, labs, prescriptions & wards. Read-only on billing & pharmacy stock.',
    canWriteClinical: true,
    canViewClinicalNotes: true,
    canRecordVitals: true,
    canVerifyLabs: false,
    canManagePharmacy: false,
    canManageBilling: false,
    canManageWards: true,
    canManageStaff: false,
    canRegisterPatients: false,
    canManageAppointments: true,
    canViewAuditLogs: false,
  },
  nurse: {
    scopeLabel: 'Nursing & Triage',
    description: 'Patients, triage vitals, queue, and bed management. Cannot sign SOAP prescriptions or verify labs.',
    canWriteClinical: false,
    canViewClinicalNotes: true,
    canRecordVitals: true,
    canVerifyLabs: false,
    canManagePharmacy: false,
    canManageBilling: false,
    canManageWards: true,
    canManageStaff: false,
    canRegisterPatients: false,
    canManageAppointments: true,
    canViewAuditLogs: false,
  },
  pharmacist: {
    scopeLabel: 'Pharmacy Focus',
    description: 'Dispensing queue, inventory, and patient allergy/vitals summary. Clinical SOAP notes hidden.',
    canWriteClinical: false,
    canViewClinicalNotes: false,
    canRecordVitals: false,
    canVerifyLabs: false,
    canManagePharmacy: true,
    canManageBilling: false,
    canManageWards: false,
    canManageStaff: false,
    canRegisterPatients: false,
    canManageAppointments: false,
    canViewAuditLogs: false,
  },
  lab_scientist: {
    scopeLabel: 'Diagnostics Focus',
    description: 'Laboratory worklist and result verification. Billing and pharmacy write actions disabled.',
    canWriteClinical: false,
    canViewClinicalNotes: false,
    canRecordVitals: false,
    canVerifyLabs: true,
    canManagePharmacy: false,
    canManageBilling: false,
    canManageWards: false,
    canManageStaff: false,
    canRegisterPatients: false,
    canManageAppointments: false,
    canViewAuditLogs: false,
  },
  receptionist_cashier: {
    scopeLabel: 'Front Desk & Billing',
    description: 'Patient registration, booking/check-in, and billing/HMO. Clinical notes masked for confidentiality.',
    canWriteClinical: false,
    canViewClinicalNotes: false,
    canRecordVitals: false,
    canVerifyLabs: false,
    canManagePharmacy: false,
    canManageBilling: true,
    canManageWards: false,
    canManageStaff: false,
    canRegisterPatients: true,
    canManageAppointments: true,
    canViewAuditLogs: false,
  },
};

export interface VitalsAlert {
  metric: string;
  label: string;
  value: string;
  severity: 'warning' | 'critical';
}

export function evaluateVitalsAlerts(vitals: PatientVitals | null | undefined): VitalsAlert[] {
  if (!vitals) return [];
  const alerts: VitalsAlert[] = [];

  if (vitals.temperatureC >= 39.5) {
    alerts.push({ metric: 'Temperature', label: 'High Fever', value: `${vitals.temperatureC}°C`, severity: 'critical' });
  } else if (vitals.temperatureC >= 38.0) {
    alerts.push({ metric: 'Temperature', label: 'Fever', value: `${vitals.temperatureC}°C`, severity: 'warning' });
  } else if (vitals.temperatureC > 0 && vitals.temperatureC < 35.5) {
    alerts.push({ metric: 'Temperature', label: 'Hypothermia', value: `${vitals.temperatureC}°C`, severity: 'critical' });
  }

  const [sysStr, diaStr] = vitals.bloodPressure.split('/');
  const sys = Number(sysStr);
  const dia = Number(diaStr);
  if (!Number.isNaN(sys) && !Number.isNaN(dia)) {
    if (sys >= 180 || dia >= 120) {
      alerts.push({ metric: 'Blood Pressure', label: 'Hypertensive Crisis', value: `${vitals.bloodPressure} mmHg`, severity: 'critical' });
    } else if (sys >= 140 || dia >= 90) {
      alerts.push({ metric: 'Blood Pressure', label: 'Hypertensive', value: `${vitals.bloodPressure} mmHg`, severity: 'warning' });
    } else if (sys < 90 || dia < 60) {
      alerts.push({ metric: 'Blood Pressure', label: 'Hypotensive', value: `${vitals.bloodPressure} mmHg`, severity: 'warning' });
    }
  }

  if (vitals.spo2Percent < 90) {
    alerts.push({ metric: 'SpO2', label: 'Severe Hypoxia', value: `${vitals.spo2Percent}%`, severity: 'critical' });
  } else if (vitals.spo2Percent < 94) {
    alerts.push({ metric: 'SpO2', label: 'Hypoxia', value: `${vitals.spo2Percent}%`, severity: 'warning' });
  }

  if (vitals.pulseBpm > 110 || vitals.pulseBpm < 50) {
    alerts.push({ metric: 'Pulse', label: vitals.pulseBpm > 110 ? 'Tachycardia' : 'Bradycardia', value: `${vitals.pulseBpm} bpm`, severity: 'warning' });
  }

  if (vitals.respiratoryRate > 24 || vitals.respiratoryRate < 10) {
    alerts.push({ metric: 'Respiratory Rate', label: vitals.respiratoryRate > 24 ? 'Tachypnoea' : 'Bradypnoea', value: `${vitals.respiratoryRate}/min`, severity: 'warning' });
  }

  return alerts;
}

const ALLERGY_CROSS_REACTIVITY: Array<{ allergenKeywords: string[]; drugKeywords: string[]; note: string }> = [
  {
    allergenKeywords: ['penicillin', 'beta-lactam', 'amoxicillin', 'augmentin'],
    drugKeywords: ['penicillin', 'amoxicillin', 'amoxiclav', 'augmentin', 'ampicillin', 'cloxacillin', 'piperacillin', 'flucloxacillin'],
    note: 'Beta-lactam / Penicillin class cross-reactivity risk (anaphylaxis/rash).',
  },
  {
    allergenKeywords: ['sulfa', 'sulfonamide', 'septrin', 'bactrim'],
    drugKeywords: ['sulfa', 'sulfamethoxazole', 'cotrimoxazole', 'septrin', 'bactrim', 'sulfasalazine', 'trimethoprim-sulfa'],
    note: 'Sulfonamide hypersensitivity risk.',
  },
  {
    allergenKeywords: ['ibuprofen', 'nsaid', 'aspirin', 'diclofenac', 'naproxen'],
    drugKeywords: ['ibuprofen', 'diclofenac', 'naproxen', 'aspirin', 'acetylsalicylic', 'ketorolac', 'meloxicam', 'piroxicam', 'nsaid'],
    note: 'NSAID class cross-reactivity risk (bronchospasm/GI bleed/angioedema).',
  },
  {
    allergenKeywords: ['cephalosporin', 'ceftriaxone', 'cefuroxime'],
    drugKeywords: ['cef', 'cephalexin', 'ceftriaxone', 'cefuroxime', 'cefixime', 'cephalosporin'],
    note: 'Cephalosporin hypersensitivity risk.',
  },
  {
    allergenKeywords: ['macrolide', 'erythromycin', 'azithromycin'],
    drugKeywords: ['erythromycin', 'azithromycin', 'clarithromycin', 'macrolide'],
    note: 'Macrolide antibiotic hypersensitivity risk.',
  },
  {
    allergenKeywords: ['fluoroquinolone', 'ciprofloxacin', 'levofloxacin'],
    drugKeywords: ['ciprofloxacin', 'levofloxacin', 'ofloxacin', 'moxifloxacin', 'quinolone'],
    note: 'Fluoroquinolone hypersensitivity risk.',
  },
];

export interface AllergyConflict {
  allergen: string;
  medicationName: string;
  reason: string;
}

export function checkDrugAllergyConflicts(
  allergies: string[],
  medication: Pick<PharmacyMedication, 'name' | 'genericName' | 'category'> | undefined
): AllergyConflict[] {
  if (!medication || allergies.length === 0) return [];
  const medText = `${medication.name} ${medication.genericName} ${medication.category}`.toLowerCase();
  const conflicts: AllergyConflict[] = [];

  for (const rawAllergy of allergies) {
    const allergy = rawAllergy.trim().toLowerCase();
    if (!allergy) continue;

    let matched = false;
    for (const rule of ALLERGY_CROSS_REACTIVITY) {
      const allergenMatch = rule.allergenKeywords.some((k) => allergy.includes(k));
      const drugMatch = rule.drugKeywords.some((k) => medText.includes(k));
      if (allergenMatch && drugMatch) {
        conflicts.push({
          allergen: rawAllergy,
          medicationName: medication.name,
          reason: rule.note,
        });
        matched = true;
        break;
      }
    }

    if (!matched && medText.includes(allergy)) {
      conflicts.push({
        allergen: rawAllergy,
        medicationName: medication.name,
        reason: `Direct match with documented patient allergy "${rawAllergy}".`,
      });
    }
  }

  return conflicts;
}
