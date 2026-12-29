export type HospitalStaffRole =
  | 'hospital_admin'
  | 'doctor'
  | 'nurse'
  | 'pharmacist'
  | 'lab_scientist'
  | 'receptionist_cashier';

export type HospitalNavPage =
  | 'dashboard'
  | 'patients'
  | 'appointments'
  | 'clinical'
  | 'lab'
  | 'radiology'
  | 'pharmacy'
  | 'antenatal'
  | 'theater'
  | 'wards'
  | 'billing'
  | 'emergency'
  | 'patient_profile'
  | 'catalog'
  | 'staff';

export type HospitalOpsSection = HospitalNavPage;

export type InsuranceProvider =
  | 'Self-Pay'
  | 'NHIA'
  | 'Hygeia HMO'
  | 'Reliance HMO'
  | 'AXA Mansard Health'
  | 'Leadway Health'
  | 'Avon HMO'
  | 'Total Health Trust';

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';

export type Genotype = 'AA' | 'AS' | 'AC' | 'SS' | 'SC';

export type AppointmentStatus =
  | 'scheduled'
  | 'checked_in'
  | 'queued_for_nurse'
  | 'triage_done'
  | 'in_consultation'
  | 'completed';

export type VisitPriority = 'normal' | 'urgent' | 'emergency';

export type LabOrderStatus = 'pending_sample' | 'processing' | 'completed';

export type LabFlag = 'normal' | 'abnormal' | 'critical';

export type PrescriptionStatus = 'pending' | 'issued_to_receptionist' | 'dispensed' | 'cancelled';

export type HospitalServiceCategory =
  | 'Consultation'
  | 'Nursing & Procedures'
  | 'Laboratory'
  | 'Radiology'
  | 'Emergency'
  | 'Antenatal & Surgery';

export type HospitalServiceTargetDepartment =
  | 'nurse'
  | 'doctor'
  | 'laboratory'
  | 'radiology'
  | 'pharmacy';

export interface HospitalServiceItem {
  id: string;
  hospitalId: string;
  code: string;
  name: string;
  category: HospitalServiceCategory;
  priceNgn: number;
  targetDepartment: HospitalServiceTargetDepartment;
  active: boolean;
}

export interface PosShiftLogEntry {
  id: string;
  timestamp: string;
  cashierName: string;
  cashierRole: HospitalStaffRole;
  patientId: string;
  patientName: string;
  mrn: string;
  invoiceId: string;
  invoiceNumber: string;
  receiptNumber: string;
  prescriptionId?: string;
  rxNumber?: string;
  amount: number;
  method: PaymentMethod;
  itemCount: number;
  summary: string;
}

export interface ServiceRequestRecord {
  id: string;
  patientId: string;
  serviceIds: string[];
  serviceNames: string[];
  totalNgn: number;
  status: 'queued_for_nurse' | 'in_progress' | 'completed';
  requestedAt: string;
  requestedBy: string;
  requestedByRole: HospitalStaffRole;
  invoiceId?: string;
  appointmentId?: string;
  notes?: string;
}

export interface PatientConsumableUsage {
  id: string;
  patientId: string;
  medicationId: string;
  sku: string;
  name: string;
  dosageForm: PharmacyMedication['dosageForm'];
  unitPrice: number;
  quantity: number;
  total: number;
  usedAt: string;
  recordedBy: string;
  recordedByRole: HospitalStaffRole;
  source: 'patient_profile' | 'nurse_queue' | 'emergency';
  emergencyCaseId?: string;
  invoiceId?: string;
  notes?: string;
}

export type EmergencyTriageLevel = 'Red' | 'Yellow';

export interface EmergencyConsumableLine {
  medicationId: string;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
  recordedAt: string;
  recordedBy: string;
}

export interface EmergencyCaseRecord {
  id: string;
  caseNumber: string;
  patientId: string;
  triageLevel: EmergencyTriageLevel;
  presentingComplaint: string;
  actionsTaken: string;
  status: 'active' | 'stabilized' | 'admitted' | 'transferred';
  loggedAt: string;
  loggedBy: string;
  loggedByRole: HospitalStaffRole;
  consumablesUsed: EmergencyConsumableLine[];
  totalCostNgn: number;
  invoiceId?: string;
  appointmentId?: string;
}

export type WardName = 'Male Medical' | 'Female Medical' | 'Surgical' | 'Private Suite';

export type BedStatus = 'available' | 'occupied' | 'cleaning' | 'maintenance';

export type PaymentMethod = 'Cash' | 'POS Card' | 'Bank Transfer' | 'HMO Coverage';

export type InvoiceStatus = 'unpaid' | 'partially_paid' | 'paid';

export type ShiftType = 'Morning' | 'Afternoon' | 'Night' | 'On-Call';

export interface HospitalStaffMember {
  id: string;
  employeeCode: string;
  password: string;
  name: string;
  email: string;
  phone: string;
  role: HospitalStaffRole;
  department: string;
  specialty?: string;
  shift: ShiftType;
  status: 'active' | 'on_leave' | 'suspended';
  licenseNumber?: string;
  joinedDate: string;
  isOnDuty?: boolean;
  clockedInAt?: string;
  lastClockOutAt?: string;
  assignedShift?: ShiftType;
}

export interface StaffShiftLogEntry {
  id: string;
  staffId: string;
  staffName: string;
  role: HospitalStaffRole;
  department: string;
  shift: ShiftType;
  clockInAt: string;
  clockOutAt?: string;
  status: 'on_duty' | 'completed';
}

export interface PatientVitals {
  id: string;
  recordedAt: string;
  recordedBy: string;
  bloodPressure: string; // e.g. "122/78"
  temperatureC: number;
  pulseBpm: number;
  spo2Percent: number;
  respiratoryRate: number;
  weightKg: number;
  heightCm: number;
  notes?: string;
}

export interface HospitalPatient {
  id: string;
  mrn: string;
  firstName: string;
  lastName: string;
  gender: 'Male' | 'Female' | 'Other';
  dateOfBirth: string;
  phone: string;
  email: string;
  address: string;
  nextOfKinName: string;
  nextOfKinPhone: string;
  bloodGroup: BloodGroup;
  genotype: Genotype;
  allergies: string[];
  chronicConditions: string[];
  insuranceProvider: InsuranceProvider;
  insurancePolicyNumber?: string;
  admissionStatus: 'outpatient' | 'admitted' | 'discharged';
  currentBedId?: string;
  registeredAt: string;
  vitalsHistory: PatientVitals[];
}

export interface HospitalAppointment {
  id: string;
  queueNumber: string;
  patientId: string;
  doctorId: string;
  department: string;
  visitType: 'Outpatient Consultation' | 'Follow-up' | 'Emergency' | 'Specialist Review' | 'Antenatal';
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  priority: VisitPriority;
  status: AppointmentStatus;
  reasonForVisit: string;
  checkedInAt?: string;
  triagedAt?: string;
  consultStartedAt?: string;
  completedAt?: string;
}

export interface ConsultationRecord {
  id: string;
  patientId: string;
  appointmentId?: string;
  doctorId: string;
  doctorName: string;
  createdAt: string;
  subjective: string;
  objective: string;
  assessment: string;
  diagnosisCode: string;
  diagnosisName: string;
  plan: string;
  labOrderIds: string[];
  prescriptionIds: string[];
}

export interface LabTestCatalogItem {
  code: string;
  name: string;
  department: 'Haematology' | 'Biochemistry' | 'Microbiology' | 'Radiology' | 'Immunology';
  referenceRange: string;
  unit: string;
  price: number;
}

export interface LabTestOrder {
  id: string;
  orderNumber: string;
  patientId: string;
  consultationId?: string;
  orderedByDoctorId: string;
  orderedByDoctorName: string;
  orderedAt: string;
  testCode: string;
  testName: string;
  department: LabTestCatalogItem['department'];
  priority: VisitPriority;
  price: number;
  status: LabOrderStatus;
  sampleCollectedAt?: string;
  completedAt?: string;
  resultValue?: string;
  unit: string;
  referenceRange: string;
  flag?: LabFlag;
  scientistNotes?: string;
  verifiedBy?: string;
}

export interface PharmacyMedication {
  id: string;
  sku: string;
  name: string;
  genericName: string;
  category: string;
  dosageForm: 'Tablet' | 'Capsule' | 'Syrup' | 'Injection' | 'Inhaler' | 'IV Fluid' | 'Consumable';
  strength: string;
  batchNumber: string;
  expiryDate: string; // YYYY-MM-DD
  unitPrice: number;
  stockQuantity: number;
  reorderLevel: number;
  supplier: string;
}

export interface PrescriptionItem {
  medicationId: string;
  medicationName: string;
  dosage: string;
  frequency: string;
  durationDays: number;
  quantity: number;
  unitPrice: number;
  instructions?: string;
}

export interface PrescriptionOrder {
  id: string;
  rxNumber: string;
  patientId: string;
  consultationId?: string;
  prescribedByDoctorId: string;
  prescribedByDoctorName: string;
  prescribedAt: string;
  status: PrescriptionStatus;
  items: PrescriptionItem[];
  dispensedAt?: string;
  dispensedBy?: string;
  notes?: string;
  source?: 'clinical_rx' | 'walk_in_pos';
  paymentStatus?: 'unpaid' | 'paid';
  receiptNumber?: string;
  invoiceId?: string;
  paidAt?: string;
  paidBy?: string;
  paymentMethod?: PaymentMethod;
  issuedAt?: string;
  issuedBy?: string;
  issuedTo?: 'patient' | 'receptionist';
}

export interface HospitalWardBed {
  id: string;
  ward: WardName;
  bedCode: string;
  roomNumber: string;
  dailyRate: number;
  status: BedStatus;
  patientId?: string;
  admittedAt?: string;
  attendingDoctorId?: string;
  admissionReason?: string;
}

export interface InvoiceLineItem {
  id: string;
  category:
    | 'Consultation'
    | 'Laboratory'
    | 'Radiology'
    | 'Pharmacy'
    | 'Maternity'
    | 'Surgical'
    | 'Blood Bank'
    | 'Inpatient Bed'
    | 'Procedure'
    | 'Triage'
    | 'Other';
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
  addedAt: string;
  referenceId?: string;
}

export interface InvoicePayment {
  id: string;
  receiptNumber: string;
  amount: number;
  method: PaymentMethod;
  paidAt: string;
  collectedBy: string;
  referenceNote?: string;
}

export interface BillingInvoice {
  id: string;
  invoiceNumber: string;
  patientId: string;
  insuranceProvider: InsuranceProvider;
  hmoCoveragePercent: number;
  hmoAuthCode?: string;
  status: InvoiceStatus;
  createdAt: string;
  updatedAt: string;
  items: InvoiceLineItem[];
  payments: InvoicePayment[];
  subtotal: number;
  hmoPortion: number;
  patientPortion: number;
  totalPaid: number;
  balanceDue: number;
}

export interface HospitalAuditEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: HospitalStaffRole;
  category:
    | 'patient'
    | 'clinical'
    | 'lab'
    | 'radiology'
    | 'blood_bank'
    | 'pharmacy'
    | 'antenatal'
    | 'theater'
    | 'billing'
    | 'ward'
    | 'emergency'
    | 'staff'
    | 'security';
  action: string;
  target: string;
  details: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface DischargeSummaryRecord {
  id: string;
  summaryNumber: string;
  patientId: string;
  bedCode: string;
  ward: WardName;
  admittedAt: string;
  dischargedAt: string;
  attendingDoctorName: string;
  admissionReason: string;
  dischargeDiagnosis: string;
  dischargePlan: string;
  followUpDate: string;
  lastVitalsSnapshot?: string;
  dischargedBy: string;
}

// --- Wave 3: Antenatal & Maternity Care ---
export type FetalPresentation = 'Cephalic' | 'Breech' | 'Transverse' | 'Oblique' | 'Undetermined';
export type DeliveryMode = 'Spontaneous Vaginal Delivery' | 'Caesarean Section' | 'Assisted Delivery';

export interface AncVisitRecord {
  id: string;
  visitDate: string;
  gestationalAgeWeeks: number;
  bloodPressure: string;
  weightKg: number;
  fundalHeightCm: number;
  fetalHeartRateBpm: number;
  presentation: FetalPresentation;
  urinalysis: string;
  notes: string;
  recordedBy: string;
}

export interface DeliveryOutcome {
  deliveredAt: string;
  mode: DeliveryMode;
  babyGender: 'Female' | 'Male';
  birthWeightKg: number;
  apgarScore: string; // e.g. "8/10"
  complications?: string;
  attendingClinician: string;
}

export interface AncEnrollment {
  id: string;
  ancNumber: string;
  patientId: string;
  gravida: number;
  parity: number;
  lmpDate: string; // YYYY-MM-DD
  eddDate: string; // YYYY-MM-DD (LMP + 280 days)
  riskLevel: 'low' | 'moderate' | 'high';
  status: 'active' | 'delivered';
  enrolledAt: string;
  visits: AncVisitRecord[];
  deliveryOutcome?: DeliveryOutcome;
}

// --- Wave 3: Radiology & Medical Imaging ---
export type ImagingModality =
  | 'X-Ray'
  | 'Obstetric Ultrasound'
  | 'Abdominal Ultrasound'
  | 'CT Scan'
  | 'MRI'
  | 'Echocardiography';

export type RadiologyOrderStatus = 'ordered' | 'imaging_in_progress' | 'reported';

export interface RadiologyCatalogItem {
  code: string;
  name: string;
  modality: ImagingModality;
  bodyRegion: string;
  price: number;
}

export interface RadiologyOrder {
  id: string;
  studyNumber: string;
  patientId: string;
  consultationId?: string;
  orderedByDoctorId: string;
  orderedByDoctorName: string;
  orderedAt: string;
  modality: ImagingModality;
  studyName: string;
  bodyRegion: string;
  clinicalIndication: string;
  priority: VisitPriority;
  price: number;
  status: RadiologyOrderStatus;
  startedAt?: string;
  reportedAt?: string;
  findings?: string;
  impression?: string;
  radiologistName?: string;
}

// --- Wave 3: Surgical Theater & Procedure Scheduling ---
export type OperatingSuite =
  | 'Main Theater A'
  | 'Main Theater B'
  | 'Maternity Theater'
  | 'Minor Procedure Room';

export type AnesthesiaType = 'General' | 'Spinal' | 'Local';

export type SurgeryStatus =
  | 'scheduled'
  | 'pre_op'
  | 'in_surgery'
  | 'recovery'
  | 'completed';

export interface PreOpChecklist {
  consentSigned: boolean;
  fastingConfirmed: boolean;
  labCrossmatchReady: boolean;
}

export interface SurgerySchedule {
  id: string;
  caseNumber: string;
  patientId: string;
  suite: OperatingSuite;
  procedureName: string;
  leadSurgeonId: string;
  leadSurgeonName: string;
  anesthetistName: string;
  anesthesiaType: AnesthesiaType;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  estimatedDurationMins: number;
  fee: number;
  status: SurgeryStatus;
  checklist: PreOpChecklist;
  notes?: string;
  createdAt: string;
}

// --- Wave 4: Blood Bank & Crossmatch ---
export type BloodBankStatus = 'screened_ready' | 'reserved' | 'issued' | 'quarantined';

export interface BloodBankUnit {
  id: string;
  bagCode: string;
  bloodGroup: BloodGroup;
  component: 'Whole Blood' | 'Packed RBC' | 'Fresh Frozen Plasma' | 'Platelets';
  volumeMl: number;
  collectedDate: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  status: BloodBankStatus;
  reservedForPatientId?: string;
  reservedAt?: string;
  issuedAt?: string;
  notes?: string;
}

export interface TenantOperationalData {
  hospitalId: string;
  tenantCode: string;
  currency: string;
  nextMrnSequence: number;
  nextQueueSequence: number;
  nextOrderSequence: number;
  staff: HospitalStaffMember[];
  patients: HospitalPatient[];
  appointments: HospitalAppointment[];
  consultations: ConsultationRecord[];
  labOrders: LabTestOrder[];
  radiologyOrders: RadiologyOrder[];
  bloodBankUnits: BloodBankUnit[];
  ancEnrollments: AncEnrollment[];
  surgeries: SurgerySchedule[];
  medications: PharmacyMedication[];
  prescriptions: PrescriptionOrder[];
  beds: HospitalWardBed[];
  invoices: BillingInvoice[];
  services: HospitalServiceItem[];
  serviceRequests: ServiceRequestRecord[];
  consumableUsages: PatientConsumableUsage[];
  emergencyCases: EmergencyCaseRecord[];
  inventoryVisibleRoles: HospitalStaffRole[];
  posShiftLogs: PosShiftLogEntry[];
  shiftLogs?: StaffShiftLogEntry[];
  auditLogs: HospitalAuditEntry[];
  dischargeSummaries: DischargeSummaryRecord[];
  bootstrappedAt: string;
}

export type HospitalOpsStoreMap = Record<string, TenantOperationalData>;
