import { HospitalRecord } from '../types/ehmp';
import {
  BillingInvoice,
  HospitalOpsStoreMap,
  HospitalServiceItem,
  HospitalStaffMember,
  HospitalStaffRole,
  HospitalWardBed,
  InsuranceProvider,
  InvoiceLineItem,
  LabTestCatalogItem,
  PharmacyMedication,
  RadiologyCatalogItem,
  TenantOperationalData,
  WardName,
  OperatingSuite,
} from '../types/hospitalOps';

export const HOSPITAL_OPS_STORAGE_KEY = 'ehmp_hospital_ops_v1';

export const ROLE_LABELS: Record<HospitalStaffRole, string> = {
  hospital_admin: 'Hospital Admin',
  doctor: 'Doctor',
  nurse: 'Nurse',
  pharmacist: 'Pharmacist',
  lab_scientist: 'Lab Scientist',
  receptionist_cashier: 'Reception / Cashier',
};

export const DEFAULT_INVENTORY_VISIBLE_ROLES: HospitalStaffRole[] = [
  'hospital_admin',
  'receptionist_cashier',
  'doctor',
  'nurse',
  'pharmacist',
  'lab_scientist',
];

export function createDefaultHospitalServices(hospitalId: string): HospitalServiceItem[] {
  const seed: Array<Omit<HospitalServiceItem, 'id' | 'hospitalId' | 'active'>> = [
    { code: 'CON-GEN', name: 'General Outpatient Consultation', category: 'Consultation', priceNgn: 5000, targetDepartment: 'doctor' },
    { code: 'CON-SPC', name: 'Specialist Consultant Review', category: 'Consultation', priceNgn: 15000, targetDepartment: 'doctor' },
    { code: 'EMG-TRI', name: 'Emergency Triage & Stabilization', category: 'Emergency', priceNgn: 10000, targetDepartment: 'nurse' },
    { code: 'NUR-DRS', name: 'Nursing Wound Dressing / Injection', category: 'Nursing & Procedures', priceNgn: 2500, targetDepartment: 'nurse' },
    { code: 'NUR-IVC', name: 'IV Cannulation & Fluid Setup', category: 'Nursing & Procedures', priceNgn: 3500, targetDepartment: 'nurse' },
    { code: 'LAB-MP', name: 'Malaria Parasite (MP) Test', category: 'Laboratory', priceNgn: 2500, targetDepartment: 'laboratory' },
    { code: 'LAB-FBC', name: 'Full Blood Count (FBC)', category: 'Laboratory', priceNgn: 6500, targetDepartment: 'laboratory' },
    { code: 'LAB-WID', name: 'Widal / Typhoid Test', category: 'Laboratory', priceNgn: 3000, targetDepartment: 'laboratory' },
    { code: 'LAB-FBS', name: 'Fasting Blood Sugar (FBS)', category: 'Laboratory', priceNgn: 2000, targetDepartment: 'laboratory' },
    { code: 'LAB-URA', name: 'Urinalysis', category: 'Laboratory', priceNgn: 2000, targetDepartment: 'laboratory' },
    { code: 'RAD-USS', name: 'Obstetric / Abdominal Ultrasound', category: 'Radiology', priceNgn: 8000, targetDepartment: 'radiology' },
    { code: 'RAD-CXR', name: 'Chest X-Ray', category: 'Radiology', priceNgn: 12000, targetDepartment: 'radiology' },
  ];

  return seed.map((item) => ({
    ...item,
    id: `${hospitalId}-svc-${item.code.toLowerCase()}`,
    hospitalId,
    active: true,
  }));
}

export const NIGERIAN_CONSUMABLES_PRESETS: Array<Omit<PharmacyMedication, 'id'>> = [
  {
    sku: 'CON-SYR5',
    name: 'Syringe 5ml',
    genericName: 'Disposable Sterile Syringe with Needle',
    category: 'Medical Consumable',
    dosageForm: 'Consumable',
    strength: '5 ml',
    batchNumber: 'CON-2026A',
    expiryDate: '2029-12-31',
    unitPrice: 300,
    stockQuantity: 200,
    reorderLevel: 50,
    supplier: 'Standard Hospital Supplies',
  },
  {
    sku: 'CON-IVCN',
    name: 'IV Cannula',
    genericName: 'Intravenous Peripheral Cannula (18G/20G)',
    category: 'Medical Consumable',
    dosageForm: 'Consumable',
    strength: '20G',
    batchNumber: 'CON-2026B',
    expiryDate: '2029-10-31',
    unitPrice: 1200,
    stockQuantity: 100,
    reorderLevel: 25,
    supplier: 'Standard Hospital Supplies',
  },
  {
    sku: 'IVF-NS500',
    name: 'Normal Saline 500ml',
    genericName: 'Sodium Chloride 0.9% IV Infusion',
    category: 'IV Fluids',
    dosageForm: 'IV Fluid',
    strength: '500 ml',
    batchNumber: 'IVF-2026A',
    expiryDate: '2028-09-30',
    unitPrice: 1800,
    stockQuantity: 120,
    reorderLevel: 30,
    supplier: 'Standard Hospital Supplies',
  },
  {
    sku: 'CON-GLOV',
    name: 'Surgical Gloves',
    genericName: 'Sterile Latex Examination/Surgical Gloves (Pair)',
    category: 'Medical Consumable',
    dosageForm: 'Consumable',
    strength: 'Size 7.5',
    batchNumber: 'CON-2026C',
    expiryDate: '2029-06-30',
    unitPrice: 800,
    stockQuantity: 250,
    reorderLevel: 60,
    supplier: 'Standard Hospital Supplies',
  },
  {
    sku: 'INJ-ADRN',
    name: 'Adrenaline Injection',
    genericName: 'Epinephrine 1mg/ml (1:1000)',
    category: 'Emergency Drug',
    dosageForm: 'Injection',
    strength: '1 mg/ml',
    batchNumber: 'EMG-2026A',
    expiryDate: '2028-04-30',
    unitPrice: 2500,
    stockQuantity: 40,
    reorderLevel: 10,
    supplier: 'Standard Hospital Supplies',
  },
];

export const NIGERIAN_HMO_PROVIDERS: InsuranceProvider[] = [
  'Self-Pay',
  'NHIA',
  'Hygeia HMO',
  'Reliance HMO',
  'AXA Mansard Health',
  'Leadway Health',
  'Avon HMO',
  'Total Health Trust',
];

export const LAB_TEST_CATALOG: LabTestCatalogItem[] = [
  { code: 'CBC', name: 'Full Blood Count (CBC)', department: 'Haematology', referenceRange: 'WBC 4.0–11.0 ×10⁹/L · Hb 12–16 g/dL', unit: 'panel', price: 12 },
  { code: 'MP', name: 'Malaria Parasite Microscopy', department: 'Microbiology', referenceRange: 'Negative (No parasites seen)', unit: 'qualitative', price: 6 },
  { code: 'FBS', name: 'Fasting Blood Glucose', department: 'Biochemistry', referenceRange: '70–99', unit: 'mg/dL', price: 7 },
  { code: 'HBA1C', name: 'Glycated Haemoglobin (HbA1c)', department: 'Biochemistry', referenceRange: '4.0–5.6', unit: '%', price: 16 },
  { code: 'LIPID', name: 'Lipid Profile Panel', department: 'Biochemistry', referenceRange: 'Total Chol < 200', unit: 'mg/dL', price: 20 },
  { code: 'RFT', name: 'Renal Function & Electrolytes', department: 'Biochemistry', referenceRange: 'Creatinine 0.7–1.3', unit: 'mg/dL', price: 22 },
  { code: 'LFT', name: 'Liver Function Panel', department: 'Biochemistry', referenceRange: 'ALT 7–56 · AST 10–40', unit: 'U/L', price: 22 },
  { code: 'UA', name: 'Urinalysis Dipstick & Microscopy', department: 'Microbiology', referenceRange: 'Normal / Negative', unit: 'panel', price: 8 },
  { code: 'CRP', name: 'C-Reactive Protein (CRP)', department: 'Immunology', referenceRange: '< 5.0', unit: 'mg/L', price: 14 },
  { code: 'CXR', name: 'Chest X-Ray (PA View)', department: 'Radiology', referenceRange: 'Clear lung fields, normal CTR', unit: 'report', price: 28 },
  { code: 'ECG', name: '12-Lead Resting ECG', department: 'Radiology', referenceRange: 'Normal sinus rhythm', unit: 'report', price: 24 },
  { code: 'TSH', name: 'Thyroid Stimulating Hormone', department: 'Immunology', referenceRange: '0.4–4.0', unit: 'mIU/L', price: 18 },
];

export const RADIOLOGY_CATALOG: RadiologyCatalogItem[] = [
  { code: 'XR-CHEST', name: 'Chest X-Ray (PA / Lateral)', modality: 'X-Ray', bodyRegion: 'Thorax', price: 28 },
  { code: 'XR-WRIST', name: 'Extremity X-Ray (2 Views)', modality: 'X-Ray', bodyRegion: 'Musculoskeletal', price: 22 },
  { code: 'US-OB', name: 'Obstetric Ultrasound (Dating / Anomaly)', modality: 'Obstetric Ultrasound', bodyRegion: 'Pelvis / Gravid Uterus', price: 32 },
  { code: 'US-ABD', name: 'Abdominal & Pelvic Ultrasound', modality: 'Abdominal Ultrasound', bodyRegion: 'Abdomen', price: 30 },
  { code: 'CT-HEAD', name: 'Non-Contrast CT Brain', modality: 'CT Scan', bodyRegion: 'Head & Cranium', price: 120 },
  { code: 'CT-CHEST', name: 'Contrast CT Chest (HRCT)', modality: 'CT Scan', bodyRegion: 'Thorax', price: 145 },
  { code: 'MRI-LSP', name: 'MRI Lumbosacral Spine', modality: 'MRI', bodyRegion: 'Spine', price: 210 },
  { code: 'MRI-BRAIN', name: 'MRI Brain with Contrast', modality: 'MRI', bodyRegion: 'Head & Cranium', price: 240 },
  { code: 'ECHO-TT', name: 'Transthoracic Echocardiography', modality: 'Echocardiography', bodyRegion: 'Cardiovascular', price: 75 },
];

export const OPERATING_SUITES: OperatingSuite[] = [
  'Main Theater A',
  'Main Theater B',
  'Maternity Theater',
  'Minor Procedure Room',
];

export const ANC_ENROLLMENT_FEE_USD = 24;
export const DELIVERY_SVD_FEE_USD = 200;
export const DELIVERY_CS_FEE_USD = 600;
export const BLOOD_TRANSFUSION_FEE_USD = 48;

export function calculateEddFromLmp(lmpIso: string): string {
  const d = new Date(`${lmpIso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + 280);
  return d.toISOString().slice(0, 10);
}

export function calculateGestationalAgeWeeks(lmpIso: string, refIso?: string): number {
  const start = new Date(`${lmpIso}T00:00:00`).getTime();
  const ref = refIso ? new Date(`${refIso}T00:00:00`).getTime() : Date.now();
  if (Number.isNaN(start) || ref < start) return 0;
  return Math.min(44, Math.floor((ref - start) / (7 * 86400000)));
}

export const HMO_COVERAGE_RATES: Record<InsuranceProvider, number> = {
  'Self-Pay': 0,
  NHIA: 90,
  'Hygeia HMO': 90,
  'Reliance HMO': 90,
  'AXA Mansard Health': 85,
  'Leadway Health': 85,
  'Avon HMO': 85,
  'Total Health Trust': 85,
};

export function getCurrencyPriceMultiplier(currency: string): number {
  switch (currency) {
    case 'NGN':
      return 1250;
    case 'ZAR':
      return 18;
    case 'GHS':
      return 15;
    case 'KES':
      return 130;
    case 'INR':
      return 84;
    case 'AED':
      return 3.65;
    case 'CAD':
      return 1.35;
    case 'AUD':
      return 1.5;
    case 'SGD':
      return 1.32;
    case 'GBP':
      return 0.8;
    case 'EUR':
      return 0.92;
    default:
      return 1;
  }
}

export function scalePrice(basePrice: number, currency: string): number {
  const factor = getCurrencyPriceMultiplier(currency);
  const raw = basePrice * factor;
  if (factor >= 500) return Math.round(raw / 500) * 500;
  if (factor >= 10) return Math.round(raw / 10) * 10;
  return Math.round(raw);
}

export function recalculateInvoice(invoice: BillingInvoice): BillingInvoice {
  const subtotal = invoice.items.reduce((sum, item) => sum + item.total, 0);
  const hmoPortion = Math.round((subtotal * invoice.hmoCoveragePercent) / 100);
  const patientPortion = Math.max(0, subtotal - hmoPortion);
  const totalPaid = invoice.payments.reduce((sum, p) => sum + p.amount, 0);
  const balanceDue = Math.max(0, patientPortion - totalPaid);
  let status: BillingInvoice['status'] = 'unpaid';
  if (balanceDue === 0 && subtotal > 0) status = 'paid';
  else if (totalPaid > 0 && balanceDue > 0) status = 'partially_paid';

  return {
    ...invoice,
    subtotal,
    hmoPortion,
    patientPortion,
    totalPaid,
    balanceDue,
    status,
  };
}

export function createInvoiceItem(
  category: InvoiceLineItem['category'],
  description: string,
  quantity: number,
  unitPrice: number,
  referenceId?: string
): InvoiceLineItem {
  return {
    id: `INVITM-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    category,
    description,
    quantity,
    unitPrice,
    total: quantity * unitPrice,
    addedAt: new Date().toISOString(),
    referenceId,
  };
}

export function loadHospitalOpsStore(): HospitalOpsStoreMap {
  try {
    const raw = window.localStorage.getItem(HOSPITAL_OPS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as HospitalOpsStoreMap;
    if (!parsed || typeof parsed !== 'object') return {};
    const normalized: HospitalOpsStoreMap = {};
    for (const [id, entry] of Object.entries(parsed)) {
      if (!entry || typeof entry !== 'object') continue;
      const tenantCode = (entry.tenantCode || '').trim().toUpperCase();
      normalized[id] = {
        ...entry,
        staff: Array.isArray(entry.staff)
          ? entry.staff.map((s) => {
              const isDefaultAdmin =
                s.role === 'hospital_admin' &&
                s.id.endsWith('-stf-admin') &&
                /-EMP-001$/i.test(s.employeeCode);
              return {
                ...s,
                employeeCode: isDefaultAdmin && tenantCode ? `${tenantCode}-ADM-01` : s.employeeCode,
                password:
                  typeof s.password === 'string' && s.password.length > 0
                    ? s.password
                    : s.role === 'hospital_admin'
                    ? 'admin'
                    : 'Staff@1234',
              };
            })
          : [],
        patients: Array.isArray(entry.patients) ? entry.patients : [],
        appointments: Array.isArray(entry.appointments) ? entry.appointments : [],
        consultations: Array.isArray(entry.consultations) ? entry.consultations : [],
        labOrders: Array.isArray(entry.labOrders) ? entry.labOrders : [],
        radiologyOrders: Array.isArray(entry.radiologyOrders) ? entry.radiologyOrders : [],
        bloodBankUnits: Array.isArray(entry.bloodBankUnits) ? entry.bloodBankUnits : [],
        ancEnrollments: Array.isArray(entry.ancEnrollments) ? entry.ancEnrollments : [],
        surgeries: Array.isArray(entry.surgeries) ? entry.surgeries : [],
        medications: Array.isArray(entry.medications) ? entry.medications : [],
        prescriptions: Array.isArray(entry.prescriptions) ? entry.prescriptions : [],
        beds: Array.isArray(entry.beds) ? entry.beds : [],
        invoices: Array.isArray(entry.invoices) ? entry.invoices : [],
        services: Array.isArray(entry.services)
          ? entry.services
          : createDefaultHospitalServices(entry.hospitalId || id),
        serviceRequests: Array.isArray(entry.serviceRequests) ? entry.serviceRequests : [],
        consumableUsages: Array.isArray(entry.consumableUsages) ? entry.consumableUsages : [],
        emergencyCases: Array.isArray(entry.emergencyCases) ? entry.emergencyCases : [],
        inventoryVisibleRoles: Array.isArray(entry.inventoryVisibleRoles)
          ? Array.from(new Set<HospitalStaffRole>(['hospital_admin', ...entry.inventoryVisibleRoles]))
          : [...DEFAULT_INVENTORY_VISIBLE_ROLES],
        posShiftLogs: Array.isArray(entry.posShiftLogs) ? entry.posShiftLogs : [],
        shiftLogs: Array.isArray(entry.shiftLogs) ? entry.shiftLogs : [],
        auditLogs: Array.isArray(entry.auditLogs) ? entry.auditLogs : [],
        dischargeSummaries: Array.isArray(entry.dischargeSummaries) ? entry.dischargeSummaries : [],
      };
    }
    return normalized;
  } catch {
    return {};
  }
}

export function saveHospitalOpsStore(store: HospitalOpsStoreMap): void {
  try {
    window.localStorage.setItem(HOSPITAL_OPS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Generates clean, unoccupied standard ward beds proportional to the hospital's registered bedCapacity.
 * Capped at 40 bed slots for optimal workspace performance while keeping all wards initialized cleanly.
 */
function createCleanWardBeds(hospitalId: string, bedCapacity: number, currency: string): HospitalWardBed[] {
  const totalSlots = Math.max(0, Math.min(40, Math.floor(bedCapacity || 0)));
  if (totalSlots === 0) return [];

  const wards: Array<{ ward: WardName; prefix: string; roomStart: number; baseRate: number }> = [
    { ward: 'Male Medical', prefix: 'MM', roomStart: 101, baseRate: 24 },
    { ward: 'Female Medical', prefix: 'FM', roomStart: 201, baseRate: 24 },
    { ward: 'Surgical', prefix: 'SG', roomStart: 301, baseRate: 36 },
    { ward: 'Private Suite', prefix: 'PS', roomStart: 401, baseRate: 64 },
  ];

  const beds: HospitalWardBed[] = [];
  for (let i = 0; i < totalSlots; i++) {
    const wardDef = wards[i % wards.length];
    const indexInWard = Math.floor(i / wards.length) + 1;
    const roomNum = wardDef.roomStart + Math.floor((indexInWard - 1) / 2);
    beds.push({
      id: `${hospitalId}-bed-${wardDef.prefix.toLowerCase()}${indexInWard}`,
      ward: wardDef.ward,
      bedCode: `${wardDef.prefix}-${String(indexInWard).padStart(2, '0')}`,
      roomNumber: String(roomNum),
      dailyRate: scalePrice(wardDef.baseRate, currency),
      status: 'available',
    });
  }
  return beds;
}

/**
 * Clean Production Tenant Bootstrap:
 * Initializes ONLY the registered Primary Administrator (from hospital.administrators[0])
 * and standard unoccupied ward structures if bedCapacity > 0.
 * All clinical, patient, pharmacy, lab, and billing records start completely empty.
 */
export function bootstrapTenantData(hospital: HospitalRecord): TenantOperationalData {
  const currency = hospital.currency || 'NGN';
  const code = (hospital.tenantCode || 'HOSP').trim().toUpperCase();
  const todayIso = new Date().toISOString().slice(0, 10);

  const primaryAdmin = hospital.administrators[0];
  const staff: HospitalStaffMember[] = primaryAdmin
    ? [
        {
          id: `${hospital.id}-stf-admin`,
          employeeCode: `${code}-ADM-01`,
          password: 'admin',
          name: primaryAdmin.name,
          email: primaryAdmin.email,
          phone: primaryAdmin.phone || hospital.telephone || '',
          role: 'hospital_admin',
          department: 'Executive Administration',
          shift: 'Morning',
          status: 'active',
          joinedDate: hospital.registrationDate || todayIso,
        },
      ]
    : [];

  const beds = createCleanWardBeds(hospital.id, hospital.bedCapacity, currency);

  return {
    hospitalId: hospital.id,
    tenantCode: code,
    currency,
    nextMrnSequence: 1,
    nextQueueSequence: 1,
    nextOrderSequence: 1,
    staff,
    patients: [],
    appointments: [],
    consultations: [],
    labOrders: [],
    radiologyOrders: [],
    bloodBankUnits: [],
    ancEnrollments: [],
    surgeries: [],
    medications: [],
    prescriptions: [],
    beds,
    invoices: [],
    services: createDefaultHospitalServices(hospital.id),
    serviceRequests: [],
    consumableUsages: [],
    emergencyCases: [],
    inventoryVisibleRoles: [...DEFAULT_INVENTORY_VISIBLE_ROLES],
    posShiftLogs: [],
    shiftLogs: [],
    auditLogs: [],
    dischargeSummaries: [],
    bootstrappedAt: new Date().toISOString(),
  };
}
