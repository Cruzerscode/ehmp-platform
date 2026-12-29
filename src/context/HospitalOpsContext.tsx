import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useEHMP } from './EHMPContext';
import { HospitalRecord } from '../types/ehmp';
import {
  AncEnrollment,
  AncVisitRecord,
  AnesthesiaType,
  AppointmentStatus,
  BedStatus,
  BillingInvoice,
  BloodBankUnit,
  BloodGroup,
  ConsultationRecord,
  DeliveryOutcome,
  DischargeSummaryRecord,
  EmergencyCaseRecord,
  EmergencyConsumableLine,
  EmergencyTriageLevel,
  HospitalAppointment,
  HospitalAuditEntry,
  HospitalNavPage,
  HospitalOpsStoreMap,
  HospitalPatient,
  HospitalServiceItem,
  HospitalStaffMember,
  HospitalStaffRole,
  InsuranceProvider,
  InvoiceLineItem,
  LabFlag,
  LabOrderStatus,
  LabTestCatalogItem,
  LabTestOrder,
  OperatingSuite,
  PatientConsumableUsage,
  PatientVitals,
  PaymentMethod,
  PharmacyMedication,
  PosShiftLogEntry,
  PreOpChecklist,
  PrescriptionItem,
  PrescriptionOrder,
  RadiologyOrder,
  RadiologyOrderStatus,
  ServiceRequestRecord,
  ShiftType,
  StaffShiftLogEntry,
  SurgerySchedule,
  SurgeryStatus,
  TenantOperationalData,
  VisitPriority,
} from '../types/hospitalOps';
import {
  ANC_ENROLLMENT_FEE_USD,
  BLOOD_TRANSFUSION_FEE_USD,
  bootstrapTenantData,
  calculateEddFromLmp,
  calculateGestationalAgeWeeks,
  createInvoiceItem,
  DELIVERY_CS_FEE_USD,
  DELIVERY_SVD_FEE_USD,
  HMO_COVERAGE_RATES,
  HOSPITAL_OPS_STORAGE_KEY,
  LAB_TEST_CATALOG,
  RADIOLOGY_CATALOG,
  recalculateInvoice,
  scalePrice,
} from '../services/hospitalOpsStorage';
import {
  fetchHospitalByCodeFromSupabase,
  fetchTenantByCodeFromSupabase,
  fetchTenantFromSupabase,
  getActiveBackendMode,
  isSupabaseConfigured,
  loadLocalOpsStore,
  OpsPersistenceMode,
  persistFullOpsStore,
} from '../services/opsRepository';
import { enqueueOfflineMutation, getPendingHospitalIds } from '../services/offlineSyncManager';
import {
  pushHospitalOpsToLan,
  registerLanHospitalOpsPull,
} from '../services/lanSyncClient';
import {
  extractPortalPayloadFromHash,
  hydrateHospitalRecordFromPayload,
} from '../services/portalLink';
import {
  extractPortalTenantCodeFromLocation,
  isSuperAdminRouteFromLocation,
  matchesHospitalPortalCode,
  normalizeTenantCode,
} from '../services/portalUrl';
import { generateId } from '../services/formatters';

function getPortalSessionKey(hospitalId: string): string {
  return `ehmp_portal_auth_${hospitalId}`;
}

export const PAGE_MODULE_MAP: Record<HospitalNavPage, string[] | null> = {
  dashboard: null,
  patients: ['mod-patient'],
  appointments: ['mod-appointments'],
  clinical: ['mod-emr', 'mod-outpatient'],
  lab: ['mod-laboratory'],
  radiology: ['mod-radiology', 'mod-laboratory', 'mod-emr'],
  pharmacy: ['mod-pharmacy'],
  antenatal: ['mod-emr', 'mod-inpatient'],
  theater: ['mod-inpatient', 'mod-emr'],
  billing: ['mod-billing', 'mod-finance'],
  wards: ['mod-inpatient'],
  emergency: null,
  patient_profile: null,
  catalog: null,
  staff: null,
};

interface SubmitConsultationInput {
  patientId: string;
  appointmentId?: string;
  subjective: string;
  objective: string;
  assessment: string;
  diagnosisCode: string;
  diagnosisName: string;
  plan: string;
  selectedLabCodes: string[];
  selectedRadiologyCodes?: string[];
  prescriptionItems: Array<{
    medicationId: string;
    dosage: string;
    frequency: string;
    durationDays: number;
    quantity: number;
    instructions?: string;
  }>;
  prescriptionNotes?: string;
}

interface HospitalOpsContextValue {
  activeHospital: HospitalRecord | null;
  activeData: TenantOperationalData | null;
  activePage: HospitalNavPage;
  activeRole: HospitalStaffRole;
  activeStaff: HospitalStaffMember | null;
  persistenceMode: OpsPersistenceMode;
  preselectedPatientId: string | null;
  preselectedAppointmentId: string | null;
  preselectedEhrPatientId: string | null;
  activePatientProfileId: string | null;
  activePatientProfileTab: string | null;
  launchHospital: (hospitalId: string, initialPage?: HospitalNavPage) => void;
  exitHospital: () => void;
  setActivePage: (page: HospitalNavPage) => void;
  setActiveRole: (role: HospitalStaffRole) => void;
  openClinicalForPatient: (patientId: string, appointmentId?: string) => void;
  openPatientEhr: (patientId: string, initialTab?: string) => void;
  openPatientProfile: (patientId: string, initialTab?: string) => void;
  closePatientProfile: () => void;
  clearPreselectedEhrPatient: () => void;
  isPageModuleEnabled: (page: HospitalNavPage) => boolean;
  restoreActiveTenantData: (data: TenantOperationalData) => void;
  getHospitalOpsData: (hospitalId: string) => TenantOperationalData | null;

  // Standalone White-Label Hospital Portal & Staff Sign-In
  portalTenantCode: string | null;
  portalHospital: HospitalRecord | null;
  isStandalonePortal: boolean;
  isPortalPreview: boolean;
  portalLookupState: 'idle' | 'checking' | 'found' | 'not_found';
  portalNotFound: boolean;
  authenticatedStaff: HospitalStaffMember | null;
  previewHospitalPortal: (hospitalId: string) => void;
  exitPortalPreview: () => void;
  signInPortalStaff: (staffId: string, password: string) => { ok: boolean; error?: string; staff?: HospitalStaffMember };
  signOutPortalStaff: () => void;

  // Patients & Vitals
  registerPatient: (input: Omit<HospitalPatient, 'id' | 'mrn' | 'registeredAt' | 'vitalsHistory' | 'admissionStatus'>) => HospitalPatient | null;
  recordVitals: (patientId: string, vitals: Omit<PatientVitals, 'id' | 'recordedAt' | 'recordedBy'>, appointmentId?: string) => void;

  // Appointments & Queue
  bookAppointment: (input: {
    patientId: string;
    doctorId: string;
    department: string;
    visitType: HospitalAppointment['visitType'];
    scheduledDate: string;
    scheduledTime: string;
    priority: VisitPriority;
    reasonForVisit: string;
  }) => HospitalAppointment | null;
  updateAppointmentStatus: (appointmentId: string, status: AppointmentStatus) => void;

  // Clinical EMR
  submitConsultation: (input: SubmitConsultationInput) => ConsultationRecord | null;

  // Laboratory
  updateLabOrderStatus: (orderId: string, status: LabOrderStatus) => void;
  verifyLabResult: (orderId: string, result: { resultValue: string; flag: LabFlag; scientistNotes: string }) => void;

  // Pharmacy & Dispensary Gate
  dispensePrescription: (prescriptionId: string) => { ok: boolean; error?: string };
  issuePaidDrugOrder: (prescriptionId: string, issuedTo?: 'patient' | 'receptionist') => { ok: boolean; error?: string };
  sendPrescriptionToCashier: (prescriptionId: string) => { ok: boolean; invoiceId?: string; error?: string };
  restockMedication: (medicationId: string, addedQuantity: number, batchNumber?: string) => void;
  addMedication: (input: Omit<PharmacyMedication, 'id'>) => PharmacyMedication | null;
  updateMedication: (medicationId: string, updates: Partial<Omit<PharmacyMedication, 'id'>>) => void;
  bulkImportMedications: (items: Array<Omit<PharmacyMedication, 'id'>>) => number;

  // Master Service & Price Catalog + Visibility Controls
  addServiceItem: (input: Omit<HospitalServiceItem, 'id' | 'hospitalId'>) => HospitalServiceItem | null;
  updateServiceItem: (serviceId: string, updates: Partial<Omit<HospitalServiceItem, 'id' | 'hospitalId'>>) => void;
  deleteServiceItem: (serviceId: string) => void;
  bulkImportServices: (items: Array<Omit<HospitalServiceItem, 'id' | 'hospitalId'>>) => number;
  setInventoryVisibleRoles: (roles: HospitalStaffRole[]) => void;

  // Receptionist Walk-In Drug Sale / POS
  createWalkInDrugSale: (input: {
    patientId?: string;
    newPatient?: {
      firstName: string;
      lastName: string;
      gender: HospitalPatient['gender'];
      phone: string;
      dateOfBirth?: string;
      insuranceProvider?: InsuranceProvider;
    };
    items: Array<{ medicationId: string; quantity: number }>;
    paymentMethod: PaymentMethod;
    referenceNote?: string;
  }) => { ok: boolean; invoiceId?: string; receiptNumber?: string; prescriptionId?: string; error?: string };

  // Part 2: Patient Profile Workflows, Nurse Queue & Emergency Cases
  sendPatientToNurse: (
    patientId: string,
    reason?: string,
    appointmentId?: string
  ) => { ok: boolean; appointmentId?: string };
  requestPatientServices: (input: {
    patientId: string;
    serviceIds: string[];
    notes?: string;
  }) => { ok: boolean; serviceRequestId?: string; invoiceId?: string; appointmentId?: string; error?: string };
  recordPatientConsumable: (input: {
    patientId: string;
    medicationId: string;
    quantity: number;
    notes?: string;
    source?: PatientConsumableUsage['source'];
    emergencyCaseId?: string;
  }) => { ok: boolean; error?: string };
  createPatientLabTest: (input: {
    patientId: string;
    testName: string;
    testCode?: string;
    department?: LabTestCatalogItem['department'];
    priceNgn?: number;
    unit?: string;
    referenceRange?: string;
    resultValue?: string;
    flag?: LabFlag;
    scientistNotes?: string;
    priority?: VisitPriority;
  }) => { ok: boolean; orderId?: string; error?: string };
  logEmergencyCase: (input: {
    existingPatientId?: string;
    newPatient?: {
      firstName: string;
      lastName: string;
      gender: HospitalPatient['gender'];
      phone: string;
      bloodGroup: BloodGroup;
    };
    triageLevel: EmergencyTriageLevel;
    presentingComplaint: string;
    actionsTaken: string;
    consumables: Array<{ medicationId: string; quantity: number }>;
  }) => { ok: boolean; caseId?: string; patientId?: string; error?: string };
  updateEmergencyCaseStatus: (
    caseId: string,
    status: EmergencyCaseRecord['status'],
    actionsTaken?: string
  ) => void;

  // Wards & Beds
  admitPatientToBed: (bedId: string, patientId: string, attendingDoctorId: string, reason: string) => void;
  dischargePatientFromBed: (
    bedId: string,
    details: { dischargeDiagnosis: string; dischargePlan: string; followUpDate: string }
  ) => DischargeSummaryRecord | null;
  setBedStatus: (bedId: string, status: BedStatus) => void;

  // Billing
  collectInvoicePayment: (invoiceId: string, input: { amount: number; method: PaymentMethod; referenceNote?: string }) => { ok: boolean; receiptNumber?: string; error?: string };
  updateInvoiceHmo: (invoiceId: string, hmoAuthCode: string, hmoCoveragePercent: number) => void;
  addManualCharge: (patientId: string, input: { category: InvoiceLineItem['category']; description: string; quantity: number; unitPrice: number }) => void;

  // Staff
  onboardStaff: (
    input: Omit<HospitalStaffMember, 'id' | 'employeeCode' | 'joinedDate' | 'status' | 'password'> & {
      password?: string;
    }
  ) => HospitalStaffMember | null;
  updateStaffMember: (
    staffId: string,
    updates: Partial<Pick<HospitalStaffMember, 'status' | 'shift' | 'password'>>
  ) => void;
  resetStaffPassword: (staffId: string, newPassword: string) => { ok: boolean; error?: string };
  clockInStaffShift: (staffId: string, shift: ShiftType) => { ok: boolean; error?: string };
  clockOutStaffShift: (staffId: string) => { ok: boolean; error?: string };

  // Antenatal & Maternity (ANC)
  enrollAncPatient: (input: {
    patientId: string;
    gravida: number;
    parity: number;
    lmpDate: string;
    riskLevel: AncEnrollment['riskLevel'];
  }) => AncEnrollment | null;
  addAncVisit: (enrollmentId: string, visit: Omit<AncVisitRecord, 'id' | 'gestationalAgeWeeks' | 'recordedBy'>) => void;
  recordAncDelivery: (enrollmentId: string, outcome: Omit<DeliveryOutcome, 'attendingClinician'>) => void;

  // Radiology & Medical Imaging
  orderRadiologyStudy: (input: {
    patientId: string;
    studyCode: string;
    clinicalIndication: string;
    priority: VisitPriority;
  }) => RadiologyOrder | null;
  updateRadiologyStatus: (orderId: string, status: RadiologyOrderStatus) => void;
  submitRadiologyReport: (orderId: string, report: { findings: string; impression: string }) => void;

  // Surgical Theater & Procedure Scheduling
  scheduleSurgery: (input: {
    patientId: string;
    suite: OperatingSuite;
    procedureName: string;
    leadSurgeonId: string;
    anesthetistName: string;
    anesthesiaType: AnesthesiaType;
    scheduledDate: string;
    scheduledTime: string;
    estimatedDurationMins: number;
    fee: number;
    notes?: string;
  }) => SurgerySchedule | null;
  updateSurgeryChecklist: (surgeryId: string, updates: Partial<PreOpChecklist>) => void;
  updateSurgeryStatus: (surgeryId: string, status: SurgeryStatus) => void;

  // Wave 4: Blood Bank & Crossmatch
  logBloodUnit: (input: {
    bloodGroup: BloodGroup;
    component: BloodBankUnit['component'];
    volumeMl: number;
    expiryDate: string;
    notes?: string;
  }) => BloodBankUnit | null;
  reserveBloodUnit: (unitId: string, patientId: string) => void;
  issueBloodUnit: (unitId: string, patientId: string) => void;

  // Wave 4: Emergency Walk-In Fast-Track
  emergencyFastTrack: (input: {
    existingPatientId?: string;
    newPatient?: {
      firstName: string;
      lastName: string;
      gender: HospitalPatient['gender'];
      phone: string;
      bloodGroup: BloodGroup;
    };
    vitals: {
      bloodPressure: string;
      pulseBpm: number;
      spo2Percent: number;
      temperatureC: number;
    };
    presentingComplaint: string;
  }) => void;
}

const HospitalOpsContext = createContext<HospitalOpsContextValue | null>(null);

function appendOrCreateInvoice(
  data: TenantOperationalData,
  patient: HospitalPatient,
  newItems: InvoiceLineItem[],
  shortCode: string
): { invoices: BillingInvoice[]; nextOrderSequence: number } {
  const existingOpenIndex = data.invoices.findIndex(
    (inv) => inv.patientId === patient.id && inv.status !== 'paid'
  );
  const nowIso = new Date().toISOString();

  if (existingOpenIndex >= 0) {
    const updated = data.invoices.map((inv, idx) => {
      if (idx !== existingOpenIndex) return inv;
      return recalculateInvoice({
        ...inv,
        items: [...inv.items, ...newItems],
        updatedAt: nowIso,
      });
    });
    return { invoices: updated, nextOrderSequence: data.nextOrderSequence };
  }

  const seq = data.nextOrderSequence + 1000;
  const created = recalculateInvoice({
    id: generateId('inv').toLowerCase(),
    invoiceNumber: `INV-${shortCode}-${seq}`,
    patientId: patient.id,
    insuranceProvider: patient.insuranceProvider,
    hmoCoveragePercent: HMO_COVERAGE_RATES[patient.insuranceProvider],
    status: 'unpaid',
    createdAt: nowIso,
    updatedAt: nowIso,
    items: newItems,
    payments: [],
    subtotal: 0,
    hmoPortion: 0,
    patientPortion: 0,
    totalPaid: 0,
    balanceDue: 0,
  });

  return {
    invoices: [created, ...data.invoices],
    nextOrderSequence: data.nextOrderSequence + 1,
  };
}

interface HospitalOpsProviderProps {
  children: React.ReactNode;
  runtimeDefaultTenantCode?: string | null;
}

function resolveInitialTenantCode(runtimeDefaultTenantCode?: string | null): string | null {
  const fromUrl = extractPortalTenantCodeFromLocation();
  if (fromUrl) return fromUrl;
  if (isSuperAdminRouteFromLocation()) return null;
  return runtimeDefaultTenantCode ? normalizeTenantCode(runtimeDefaultTenantCode) : null;
}

export function HospitalOpsProvider({
  children,
  runtimeDefaultTenantCode = null,
}: HospitalOpsProviderProps) {
  const {
    state: ehmpState,
    notify,
    syncHospitalTelemetry,
    refreshStateFromStorage,
    hydrateHospitalRecord,
  } = useEHMP();
  const [store, setStore] = useState<HospitalOpsStoreMap>(() => loadLocalOpsStore());
  const [activeHospitalId, setActiveHospitalId] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<HospitalNavPage>('dashboard');
  const [activeRole, setActiveRole] = useState<HospitalStaffRole>('hospital_admin');
  const [preselectedPatientId, setPreselectedPatientId] = useState<string | null>(null);
  const [preselectedAppointmentId, setPreselectedAppointmentId] = useState<string | null>(null);
  const [preselectedEhrPatientId, setPreselectedEhrPatientId] = useState<string | null>(null);
  const [activePatientProfileId, setActivePatientProfileId] = useState<string | null>(null);
  const [activePatientProfileTab, setActivePatientProfileTab] = useState<string | null>(null);
  const [portalTenantCode, setPortalTenantCode] = useState<string | null>(() =>
    resolveInitialTenantCode(runtimeDefaultTenantCode)
  );
  const [isPortalPreview, setIsPortalPreview] = useState<boolean>(false);
  const [portalReturnUrl, setPortalReturnUrl] = useState<string>('/');
  const [portalLookupState, setPortalLookupState] = useState<'idle' | 'checking' | 'found' | 'not_found'>(() =>
    resolveInitialTenantCode(runtimeDefaultTenantCode) ? 'checking' : 'idle'
  );
  const [authenticatedStaffId, setAuthenticatedStaffId] = useState<string | null>(null);
  const persistenceMode = useMemo<OpsPersistenceMode>(() => getActiveBackendMode(), []);

  useEffect(() => {
    const syncFromUrl = () => {
      const nextCode = resolveInitialTenantCode(runtimeDefaultTenantCode);
      setPortalTenantCode(nextCode);
      if (!nextCode) {
        setIsPortalPreview(false);
        setAuthenticatedStaffId(null);
      }
    };
    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('hashchange', syncFromUrl);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('hashchange', syncFromUrl);
    };
  }, [runtimeDefaultTenantCode]);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === HOSPITAL_OPS_STORAGE_KEY) {
        setStore(loadLocalOpsStore());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const isStandalonePortal = portalTenantCode !== null;

  const portalHospital = useMemo(() => {
    if (!portalTenantCode) return null;
    return ehmpState.hospitals.find((h) => matchesHospitalPortalCode(h, portalTenantCode)) ?? null;
  }, [ehmpState.hospitals, portalTenantCode]);

  useEffect(() => {
    if (!portalTenantCode) {
      setPortalLookupState('idle');
      return;
    }

    let cancelled = false;

    const resolvePortalTenant = async () => {
      const localCheck = refreshStateFromStorage();
      const hasLocalHospital = localCheck.hospitals.some((h) =>
        matchesHospitalPortalCode(h, portalTenantCode)
      );
      if (!hasLocalHospital) {
        setPortalLookupState('checking');
      } else {
        setPortalLookupState('found');
      }

      // 1. Query Supabase `hospitals` by `tenant_code` first when configured (cross-device live source)
      if (isSupabaseConfigured()) {
        const [remoteHospital, remoteSnapshot] = await Promise.all([
          fetchHospitalByCodeFromSupabase(portalTenantCode),
          fetchTenantByCodeFromSupabase(portalTenantCode),
        ]);
        if (cancelled) return;
        const pendingIds = getPendingHospitalIds();
        if (remoteSnapshot && !pendingIds.has(remoteSnapshot.hospitalId)) {
          setStore((prev) => ({ ...prev, [remoteSnapshot.hospitalId]: remoteSnapshot }));
        }
        if (remoteHospital) {
          hydrateHospitalRecord(remoteHospital);
          setStore((prev) =>
            prev[remoteHospital.id]
              ? prev
              : { ...prev, [remoteHospital.id]: bootstrapTenantData(remoteHospital) }
          );
          setPortalLookupState('found');
          return;
        }
      }

      // 2. Fallback to fresh localStorage state (same browser / offline cache)
      const fresh = refreshStateFromStorage();
      if (fresh.hospitals.some((h) => matchesHospitalPortalCode(h, portalTenantCode))) {
        setPortalLookupState('found');
        return;
      }

      // 3. Fallback to self-contained #payload= in URL hash (portable links / sandboxed previews)
      const hashPayload = extractPortalPayloadFromHash();
      if (hashPayload && matchesHospitalPortalCode(hashPayload, portalTenantCode)) {
        const hydrated = hydrateHospitalRecordFromPayload(hashPayload);
        hydrateHospitalRecord(hydrated);
        setStore((prev) =>
          prev[hydrated.id] ? prev : { ...prev, [hydrated.id]: bootstrapTenantData(hydrated) }
        );
        setPortalLookupState('found');
        return;
      }

      if (!hasLocalHospital) {
        setPortalLookupState('not_found');
      }
    };

    void resolvePortalTenant();
    return () => {
      cancelled = true;
    };
  }, [portalTenantCode, refreshStateFromStorage, hydrateHospitalRecord]);

  const portalNotFound = Boolean(portalTenantCode && !portalHospital && portalLookupState === 'not_found');

  // Lock activeHospitalId to the URL-matched tenant when in standalone portal mode
  useEffect(() => {
    if (!portalHospital) return;
    setStore((prev) => {
      if (prev[portalHospital.id]) return prev;
      return {
        ...prev,
        [portalHospital.id]: bootstrapTenantData(portalHospital),
      };
    });
    setActiveHospitalId(portalHospital.id);
    if (isSupabaseConfigured()) {
      void fetchTenantFromSupabase(portalHospital.id).then((remote) => {
        if (remote && !getPendingHospitalIds().has(portalHospital.id)) {
          setStore((prev) => ({ ...prev, [portalHospital.id]: remote }));
        }
      });
    }
    try {
      const savedStaffId = window.sessionStorage.getItem(getPortalSessionKey(portalHospital.id));
      if (savedStaffId) {
        setAuthenticatedStaffId(savedStaffId);
      }
    } catch {
      // sessionStorage may be restricted in sandboxed browsers
    }
  }, [portalHospital]);

  const hasHydratedOpsRef = React.useRef(false);
  const skipNextLanOpsPushRef = React.useRef(false);

  useEffect(() => {
    persistFullOpsStore(store);
    if (!hasHydratedOpsRef.current) {
      hasHydratedOpsRef.current = true;
      return;
    }
    if (skipNextLanOpsPushRef.current) {
      skipNextLanOpsPushRef.current = false;
      return;
    }
    pushHospitalOpsToLan(store);
  }, [store]);

  // Local Hospital LAN multi-computer sync subscription
  useEffect(() => {
    return registerLanHospitalOpsPull((remoteStore) => {
      if (!remoteStore || typeof remoteStore !== 'object' || Array.isArray(remoteStore)) return;
      skipNextLanOpsPushRef.current = true;
      setStore(remoteStore);
    });
  }, []);

  const getHospitalOpsData = useCallback(
    (hospitalId: string): TenantOperationalData | null => store[hospitalId] ?? null,
    [store]
  );

  const activeHospital = useMemo(() => {
    if (isStandalonePortal) return portalHospital;
    return ehmpState.hospitals.find((h) => h.id === activeHospitalId) ?? null;
  }, [isStandalonePortal, portalHospital, ehmpState.hospitals, activeHospitalId]);

  const activeData = useMemo(() => {
    const id = activeHospital?.id;
    return id ? store[id] ?? null : null;
  }, [store, activeHospital]);

  const authenticatedStaff = useMemo(() => {
    if (!isStandalonePortal || !activeData || !authenticatedStaffId) return null;
    const match = activeData.staff.find((s) => s.id === authenticatedStaffId && s.status === 'active');
    return match ?? null;
  }, [isStandalonePortal, activeData, authenticatedStaffId]);

  useEffect(() => {
    if (authenticatedStaff && activeRole !== authenticatedStaff.role) {
      setActiveRole(authenticatedStaff.role);
    }
  }, [authenticatedStaff, activeRole]);

  const activeStaff = useMemo(() => {
    if (authenticatedStaff) return authenticatedStaff;
    if (!activeData) return null;
    return activeData.staff.find((s) => s.role === activeRole) ?? activeData.staff[0] ?? null;
  }, [authenticatedStaff, activeData, activeRole]);

  // Live telemetry sync back to Super-Admin Control Plane
  useEffect(() => {
    if (!activeHospital || !activeData) return;
    const activeUsersCount = activeData.staff.filter((s) => s.status === 'active').length;
    const bedCapacity = activeData.beds.length;
    const occupiedBedsCount = activeData.beds.filter((b) => b.status === 'occupied').length;
    if (
      activeHospital.activeUsersCount !== activeUsersCount ||
      activeHospital.bedCapacity !== bedCapacity ||
      activeHospital.occupiedBedsCount !== occupiedBedsCount
    ) {
      syncHospitalTelemetry(activeHospital.id, {
        activeUsersCount,
        bedCapacity,
        occupiedBedsCount,
      });
    }
  }, [activeHospital, activeData, syncHospitalTelemetry]);

  const appendAudit = useCallback(
    (
      current: TenantOperationalData,
      category: HospitalAuditEntry['category'],
      action: string,
      target: string,
      details: string,
      severity: HospitalAuditEntry['severity'] = 'info'
    ): HospitalAuditEntry[] => {
      const entry: HospitalAuditEntry = {
        id: generateId('aud').toLowerCase(),
        timestamp: new Date().toISOString(),
        actorName: activeStaff?.name ?? 'System Operator',
        actorRole: activeRole,
        category,
        action,
        target,
        details,
        severity,
      };
      return [entry, ...(current.auditLogs ?? [])].slice(0, 250);
    },
    [activeRole, activeStaff]
  );

  const launchHospital = useCallback(
    (hospitalId: string, initialPage: HospitalNavPage = 'dashboard') => {
      const target = ehmpState.hospitals.find((h) => h.id === hospitalId);
      if (!target) {
        notify('error', 'Hospital unavailable', 'The selected hospital record could not be found.');
        return;
      }
      setStore((prev) => {
        if (prev[hospitalId]) return prev;
        return {
          ...prev,
          [hospitalId]: bootstrapTenantData(target),
        };
      });
      setActiveHospitalId(hospitalId);
      setActivePage(initialPage);
      setActiveRole('hospital_admin');
      setPreselectedPatientId(null);
      setPreselectedAppointmentId(null);
      if (isSupabaseConfigured()) {
        void fetchTenantFromSupabase(hospitalId).then((remote) => {
          if (remote && !getPendingHospitalIds().has(hospitalId)) {
            setStore((prev) => ({ ...prev, [hospitalId]: remote }));
          }
        });
      }
      notify('success', 'Hospital workspace ready', `Opened ${target.branding.displayName || target.name}.`);
    },
    [ehmpState.hospitals, notify]
  );

  const previewHospitalPortal = useCallback(
    (hospitalId: string) => {
      const target = ehmpState.hospitals.find((h) => h.id === hospitalId);
      if (!target) {
        notify('error', 'Hospital not found', 'Could not locate the selected hospital record.');
        return;
      }
      const normalized = normalizeTenantCode(target.tenantCode);
      setPortalReturnUrl(`${window.location.pathname}${window.location.search}${window.location.hash}` || '/');
      setStore((prev) =>
        prev[target.id] ? prev : { ...prev, [target.id]: bootstrapTenantData(target) }
      );
      setAuthenticatedStaffId(null);
      setActiveHospitalId(target.id);
      setActivePage('dashboard');
      setPreselectedPatientId(null);
      setPreselectedAppointmentId(null);
      setPreselectedEhrPatientId(null);
      setIsPortalPreview(true);
      setPortalLookupState('found');
      setPortalTenantCode(normalized);
      try {
        window.history.pushState(
          { ehmpPortalPreview: true },
          '',
          `/hospital/${encodeURIComponent(normalized)}`
        );
      } catch {
        // Ignore history restrictions in tightly sandboxed contexts
      }
      notify('info', 'Portal preview active', `Previewing ${target.branding.displayName || target.name} standalone portal.`);
    },
    [ehmpState.hospitals, notify]
  );

  const exitPortalPreview = useCallback(() => {
    setIsPortalPreview(false);
    setAuthenticatedStaffId(null);
    setActiveHospitalId(null);
    setActivePage('dashboard');
    setPreselectedPatientId(null);
    setPreselectedAppointmentId(null);
    setPreselectedEhrPatientId(null);
    setPortalTenantCode(null);
    setPortalLookupState('idle');
    try {
      window.history.pushState({}, '', portalReturnUrl || '/');
    } catch {
      // Ignore history restrictions in tightly sandboxed contexts
    }
  }, [portalReturnUrl]);

  const signOutPortalStaff = useCallback(() => {
    if (activeHospital) {
      if (authenticatedStaff) {
        setStore((prev) => {
          const existing = prev[activeHospital.id];
          if (!existing) return prev;
          const entry: HospitalAuditEntry = {
            id: generateId('aud').toLowerCase(),
            timestamp: new Date().toISOString(),
            actorName: authenticatedStaff.name,
            actorRole: authenticatedStaff.role,
            category: 'security',
            action: 'Signed out of portal',
            target: authenticatedStaff.employeeCode,
            details: `${authenticatedStaff.name} signed out of ${activeHospital.tenantCode}.`,
            severity: 'info',
          };
          const updated = {
            ...existing,
            auditLogs: [entry, ...(existing.auditLogs ?? [])].slice(0, 250),
          };
          enqueueOfflineMutation(activeHospital.id, updated);
          return { ...prev, [activeHospital.id]: updated };
        });
      }
      try {
        window.sessionStorage.removeItem(getPortalSessionKey(activeHospital.id));
      } catch {
        // ignore storage errors
      }
    }
    setAuthenticatedStaffId(null);
    setPreselectedPatientId(null);
    setPreselectedAppointmentId(null);
    setPreselectedEhrPatientId(null);
    setActivePage('dashboard');
    notify('info', 'Signed out', 'You have been returned to the hospital sign-in screen.');
  }, [activeHospital, authenticatedStaff, notify]);

  const signInPortalStaff = useCallback(
    (staffId: string, password: string): { ok: boolean; error?: string; staff?: HospitalStaffMember } => {
      if (!activeHospital || !activeData) {
        return { ok: false, error: 'Hospital workspace data is not ready yet.' };
      }
      if (activeHospital.status === 'suspended') {
        return { ok: false, error: 'This hospital portal is currently suspended.' };
      }
      const cleanedId = staffId.trim().toLowerCase();
      if (!cleanedId) {
        return { ok: false, error: 'Enter your assigned Staff ID.' };
      }
      if (!password) {
        return { ok: false, error: 'Enter your account password.' };
      }
      const found = activeData.staff.find(
        (s) => s.employeeCode.trim().toLowerCase() === cleanedId
      );
      if (!found) {
        return {
          ok: false,
          error: `No staff account was found with Staff ID "${staffId.trim()}". Verify your assigned ID and try again.`,
        };
      }
      if (found.status === 'suspended') {
        return {
          ok: false,
          error: 'This staff account is suspended. Contact your hospital administrator to restore access.',
        };
      }
      if (found.status !== 'active') {
        return {
          ok: false,
          error: 'This staff account is currently marked on leave. Contact your hospital administrator.',
        };
      }
      if (found.password !== password) {
        return {
          ok: false,
          error: 'Incorrect password for this Staff ID. Please check your password and try again.',
        };
      }
      setAuthenticatedStaffId(found.id);
      setActiveRole(found.role);
      setActivePage('dashboard');
      setPreselectedPatientId(null);
      setPreselectedAppointmentId(null);
      setPreselectedEhrPatientId(null);
      try {
        window.sessionStorage.setItem(getPortalSessionKey(activeHospital.id), found.id);
      } catch {
        // ignore storage errors
      }
      setStore((prev) => {
        const existing = prev[activeHospital.id] ?? activeData;
        const entry: HospitalAuditEntry = {
          id: generateId('aud').toLowerCase(),
          timestamp: new Date().toISOString(),
          actorName: found.name,
          actorRole: found.role,
          category: 'security',
          action: 'Signed in to portal',
          target: found.employeeCode,
          details: `${found.name} (${found.employeeCode}) authenticated via Staff ID and password.`,
          severity: 'info',
        };
        const updated = {
          ...existing,
          auditLogs: [entry, ...(existing.auditLogs ?? [])].slice(0, 250),
        };
        enqueueOfflineMutation(activeHospital.id, updated);
        return { ...prev, [activeHospital.id]: updated };
      });
      notify('success', 'Signed in', `Welcome back, ${found.name}.`);
      return { ok: true, staff: found };
    },
    [activeHospital, activeData, notify]
  );

  const exitHospital = useCallback(() => {
    if (isStandalonePortal) {
      signOutPortalStaff();
      return;
    }
    setActiveHospitalId(null);
    setPreselectedPatientId(null);
    setPreselectedAppointmentId(null);
  }, [isStandalonePortal, signOutPortalStaff]);

  const isPageModuleEnabled = useCallback(
    (page: HospitalNavPage): boolean => {
      if (!activeHospital) return false;
      const req = PAGE_MODULE_MAP[page];
      if (!req) return true;
      return req.some((moduleId) => activeHospital.enabledModuleIds.includes(moduleId));
    },
    [activeHospital]
  );

  const openClinicalForPatient = useCallback((patientId: string, appointmentId?: string) => {
    setPreselectedPatientId(patientId);
    setPreselectedAppointmentId(appointmentId ?? null);
    setActivePage('clinical');
  }, []);

  const updateActiveTenant = useCallback(
    (updater: (current: TenantOperationalData, hospital: HospitalRecord) => TenantOperationalData) => {
      if (!activeHospital) return;
      setStore((prev) => {
        const existing = prev[activeHospital.id] ?? bootstrapTenantData(activeHospital);
        const updated = updater(existing, activeHospital);
        enqueueOfflineMutation(activeHospital.id, updated);
        return {
          ...prev,
          [activeHospital.id]: updated,
        };
      });
    },
    [activeHospital]
  );

  const restoreActiveTenantData = useCallback(
    (snapshot: TenantOperationalData) => {
      if (!activeHospital) return;
      const sanitized: TenantOperationalData = {
        ...snapshot,
        hospitalId: activeHospital.id,
        tenantCode: snapshot.tenantCode || activeHospital.tenantCode,
        patients: Array.isArray(snapshot.patients) ? snapshot.patients : [],
        appointments: Array.isArray(snapshot.appointments) ? snapshot.appointments : [],
        consultations: Array.isArray(snapshot.consultations) ? snapshot.consultations : [],
        labOrders: Array.isArray(snapshot.labOrders) ? snapshot.labOrders : [],
        prescriptions: Array.isArray(snapshot.prescriptions) ? snapshot.prescriptions : [],
        medications: Array.isArray(snapshot.medications) ? snapshot.medications : [],
        beds: Array.isArray(snapshot.beds) ? snapshot.beds : [],
        dischargeSummaries: Array.isArray(snapshot.dischargeSummaries) ? snapshot.dischargeSummaries : [],
        invoices: Array.isArray(snapshot.invoices) ? snapshot.invoices : [],
        staff: Array.isArray(snapshot.staff) ? snapshot.staff : [],
        auditLogs: Array.isArray(snapshot.auditLogs) ? snapshot.auditLogs : [],
        ancEnrollments: Array.isArray(snapshot.ancEnrollments) ? snapshot.ancEnrollments : [],
        radiologyOrders: Array.isArray(snapshot.radiologyOrders) ? snapshot.radiologyOrders : [],
        surgeries: Array.isArray(snapshot.surgeries) ? snapshot.surgeries : [],
        bloodBankUnits: Array.isArray(snapshot.bloodBankUnits) ? snapshot.bloodBankUnits : [],
        services: Array.isArray(snapshot.services) ? snapshot.services : [],
        serviceRequests: Array.isArray(snapshot.serviceRequests) ? snapshot.serviceRequests : [],
        consumableUsages: Array.isArray(snapshot.consumableUsages) ? snapshot.consumableUsages : [],
        emergencyCases: Array.isArray(snapshot.emergencyCases) ? snapshot.emergencyCases : [],
        posShiftLogs: Array.isArray(snapshot.posShiftLogs) ? snapshot.posShiftLogs : [],
      };
      setStore((prev) => ({ ...prev, [activeHospital.id]: sanitized }));
      enqueueOfflineMutation(activeHospital.id, sanitized);
      notify(
        'success',
        'Hospital backup restored',
        `Loaded ${sanitized.patients.length} patient records and ${sanitized.invoices.length} invoices.`
      );
    },
    [activeHospital, notify]
  );

  const registerPatient = useCallback(
    (
      input: Omit<HospitalPatient, 'id' | 'mrn' | 'registeredAt' | 'vitalsHistory' | 'admissionStatus'>
    ): HospitalPatient | null => {
      if (!activeHospital || !activeData) return null;
      const seq = String(activeData.nextMrnSequence).padStart(4, '0');
      const patient: HospitalPatient = {
        ...input,
        id: generateId('pat').toLowerCase(),
        mrn: `${activeData.tenantCode}-2026-${seq}`,
        admissionStatus: 'outpatient',
        registeredAt: new Date().toISOString(),
        vitalsHistory: [],
      };
      updateActiveTenant((current) => ({
        ...current,
        nextMrnSequence: current.nextMrnSequence + 1,
        patients: [patient, ...current.patients],
        auditLogs: appendAudit(
          current,
          'patient',
          'Registered patient',
          patient.mrn,
          `Registered ${patient.firstName} ${patient.lastName} (${patient.insuranceProvider}).`
        ),
      }));
      notify('success', 'Patient registered', `${patient.firstName} ${patient.lastName} assigned MRN ${patient.mrn}.`);
      return patient;
    },
    [activeHospital, activeData, appendAudit, notify, updateActiveTenant]
  );

  const recordVitals = useCallback(
    (
      patientId: string,
      vitals: Omit<PatientVitals, 'id' | 'recordedAt' | 'recordedBy'>,
      appointmentId?: string
    ) => {
      const recorder = activeStaff?.name ?? 'Triage Nurse';
      const entry: PatientVitals = {
        ...vitals,
        id: generateId('vit').toLowerCase(),
        recordedAt: new Date().toISOString(),
        recordedBy: recorder,
      };
      updateActiveTenant((current) => {
        const pt = current.patients.find((p) => p.id === patientId);
        return {
          ...current,
          patients: current.patients.map((p) =>
            p.id === patientId ? { ...p, vitalsHistory: [entry, ...p.vitalsHistory] } : p
          ),
          appointments: current.appointments.map((apt) => {
            const matches = appointmentId ? apt.id === appointmentId : apt.patientId === patientId && apt.status === 'checked_in';
            if (matches && (apt.status === 'scheduled' || apt.status === 'checked_in')) {
              return { ...apt, status: 'triage_done', triagedAt: new Date().toISOString() };
            }
            return apt;
          }),
          auditLogs: appendAudit(
            current,
            'patient',
            'Recorded triage vitals',
            pt?.mrn ?? patientId,
            `BP ${vitals.bloodPressure}, Temp ${vitals.temperatureC}°C, SpO2 ${vitals.spo2Percent}%, Pulse ${vitals.pulseBpm} bpm.`
          ),
        };
      });
      notify('success', 'Triage vitals saved', `BP ${vitals.bloodPressure} · SpO2 ${vitals.spo2Percent}% recorded.`);
    },
    [activeStaff, appendAudit, notify, updateActiveTenant]
  );

  const bookAppointment = useCallback(
    (input: {
      patientId: string;
      doctorId: string;
      department: string;
      visitType: HospitalAppointment['visitType'];
      scheduledDate: string;
      scheduledTime: string;
      priority: VisitPriority;
      reasonForVisit: string;
    }): HospitalAppointment | null => {
      if (!activeData) return null;
      const qNum = `Q-${String(activeData.nextQueueSequence).padStart(3, '0')}`;
      const apt: HospitalAppointment = {
        id: generateId('apt').toLowerCase(),
        queueNumber: qNum,
        ...input,
        status: 'scheduled',
      };
      updateActiveTenant((current) => ({
        ...current,
        nextQueueSequence: current.nextQueueSequence + 1,
        appointments: [...current.appointments, apt],
        auditLogs: appendAudit(
          current,
          'patient',
          'Scheduled appointment',
          qNum,
          `Booked ${input.visitType} (${input.priority}) on ${input.scheduledDate} at ${input.scheduledTime}.`
        ),
      }));
      notify('success', 'Appointment scheduled', `Assigned queue number ${qNum}.`);
      return apt;
    },
    [activeData, appendAudit, notify, updateActiveTenant]
  );

  const updateAppointmentStatus = useCallback(
    (appointmentId: string, status: AppointmentStatus) => {
      const nowIso = new Date().toISOString();
      updateActiveTenant((current) => {
        const target = current.appointments.find((a) => a.id === appointmentId);
        return {
          ...current,
          appointments: current.appointments.map((apt) => {
            if (apt.id !== appointmentId) return apt;
            return {
              ...apt,
              status,
              checkedInAt: status === 'checked_in' ? nowIso : apt.checkedInAt,
              triagedAt: status === 'triage_done' ? nowIso : apt.triagedAt,
              consultStartedAt: status === 'in_consultation' ? nowIso : apt.consultStartedAt,
              completedAt: status === 'completed' ? nowIso : apt.completedAt,
            };
          }),
          auditLogs: appendAudit(
            current,
            'patient',
            'Updated queue status',
            target?.queueNumber ?? appointmentId,
            `Moved appointment status to ${status.replace(/_/g, ' ')}.`
          ),
        };
      });
      notify('info', 'Queue status updated', `Visit moved to ${status.replace(/_/g, ' ')}.`);
    },
    [appendAudit, notify, updateActiveTenant]
  );

  const submitConsultation = useCallback(
    (input: SubmitConsultationInput): ConsultationRecord | null => {
      if (!activeHospital || !activeData) return null;
      const patient = activeData.patients.find((p) => p.id === input.patientId);
      if (!patient) return null;

      const doctor = activeStaff?.role === 'doctor'
        ? activeStaff
        : activeData.staff.find((s) => s.role === 'doctor') ?? activeData.staff[0];

      const shortCode = activeData.tenantCode.replace(/^EHMP-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';
      const nowIso = new Date().toISOString();
      const consultId = generateId('con').toLowerCase();

      const labOrdersToCreate: LabTestOrder[] = [];
      const billingItems: InvoiceLineItem[] = [
        createInvoiceItem('Consultation', `Physician Consultation — ${input.diagnosisName}`, 1, scalePrice(45, activeData.currency), consultId),
      ];

      let seqOffset = 0;
      input.selectedLabCodes.forEach((code) => {
        const cat = LAB_TEST_CATALOG.find((item) => item.code === code);
        if (!cat) return;
        seqOffset += 1;
        const scaledPrice = scalePrice(cat.price, activeData.currency);
        const order: LabTestOrder = {
          id: generateId('lab').toLowerCase(),
          orderNumber: `LAB-${shortCode}-${String(activeData.nextOrderSequence + seqOffset).padStart(4, '0')}`,
          patientId: patient.id,
          consultationId: consultId,
          orderedByDoctorId: doctor.id,
          orderedByDoctorName: doctor.name,
          orderedAt: nowIso,
          testCode: cat.code,
          testName: cat.name,
          department: cat.department,
          priority: input.diagnosisName.toLowerCase().includes('acute') ? 'urgent' : 'normal',
          price: scaledPrice,
          status: 'pending_sample',
          unit: cat.unit,
          referenceRange: cat.referenceRange,
        };
        labOrdersToCreate.push(order);
        billingItems.push(createInvoiceItem('Laboratory', `${cat.name} (${cat.code})`, 1, scaledPrice, order.id));
      });

      const radiologyOrdersToCreate: RadiologyOrder[] = [];
      (input.selectedRadiologyCodes ?? []).forEach((code) => {
        const cat = RADIOLOGY_CATALOG.find((item) => item.code === code);
        if (!cat) return;
        seqOffset += 1;
        const scaledPrice = scalePrice(cat.price, activeData.currency);
        const radOrder: RadiologyOrder = {
          id: generateId('rad').toLowerCase(),
          studyNumber: `RAD-${shortCode}-${String(activeData.nextOrderSequence + seqOffset).padStart(4, '0')}`,
          patientId: patient.id,
          consultationId: consultId,
          orderedByDoctorId: doctor.id,
          orderedByDoctorName: doctor.name,
          orderedAt: nowIso,
          modality: cat.modality,
          studyName: cat.name,
          bodyRegion: cat.bodyRegion,
          clinicalIndication: input.diagnosisName || 'Clinical evaluation requested from encounter',
          priority: input.diagnosisName.toLowerCase().includes('acute') ? 'urgent' : 'normal',
          price: scaledPrice,
          status: 'ordered',
        };
        radiologyOrdersToCreate.push(radOrder);
        billingItems.push(createInvoiceItem('Radiology', `${cat.name} (${cat.modality})`, 1, scaledPrice, radOrder.id));
      });

      const createdRx: PrescriptionOrder[] = [];
      if (input.prescriptionItems.length > 0) {
        const rxItems: PrescriptionItem[] = input.prescriptionItems
          .map((item) => {
            const med = activeData.medications.find((m) => m.id === item.medicationId);
            if (!med) return null;
            return {
              medicationId: med.id,
              medicationName: `${med.name} ${med.strength}`,
              dosage: item.dosage,
              frequency: item.frequency,
              durationDays: item.durationDays,
              quantity: item.quantity,
              unitPrice: med.unitPrice,
              instructions: item.instructions,
            };
          })
          .filter(Boolean) as PrescriptionItem[];

        if (rxItems.length > 0) {
          seqOffset += 1;
          const rxId = generateId('rx').toLowerCase();
          createdRx.push({
            id: rxId,
            rxNumber: `RX-${shortCode}-${String(activeData.nextOrderSequence + seqOffset).padStart(4, '0')}`,
            patientId: patient.id,
            consultationId: consultId,
            prescribedByDoctorId: doctor.id,
            prescribedByDoctorName: doctor.name,
            prescribedAt: nowIso,
            status: 'pending',
            source: 'clinical_rx',
            paymentStatus: 'unpaid',
            items: rxItems,
            notes: input.prescriptionNotes,
          });
          rxItems.forEach((item) => {
            billingItems.push(
              createInvoiceItem(
                'Pharmacy',
                `${item.medicationName} × ${item.quantity}`,
                item.quantity,
                item.unitPrice,
                rxId
              )
            );
          });
        }
      }

      const consultation: ConsultationRecord = {
        id: consultId,
        patientId: patient.id,
        appointmentId: input.appointmentId,
        doctorId: doctor.id,
        doctorName: doctor.name,
        createdAt: nowIso,
        subjective: input.subjective,
        objective: input.objective,
        assessment: input.assessment,
        diagnosisCode: input.diagnosisCode || 'R69',
        diagnosisName: input.diagnosisName,
        plan: input.plan,
        labOrderIds: labOrdersToCreate.map((l) => l.id),
        prescriptionIds: createdRx.map((r) => r.id),
      };

      updateActiveTenant((current) => {
        const updatedInv = appendOrCreateInvoice(
          { ...current, nextOrderSequence: current.nextOrderSequence + seqOffset },
          patient,
          billingItems,
          shortCode
        );
        return {
          ...current,
          nextOrderSequence: updatedInv.nextOrderSequence,
          consultations: [consultation, ...current.consultations],
          labOrders: [...labOrdersToCreate, ...current.labOrders],
          radiologyOrders: [...radiologyOrdersToCreate, ...(current.radiologyOrders ?? [])],
          prescriptions: [...createdRx, ...current.prescriptions],
          invoices: updatedInv.invoices,
          appointments: current.appointments.map((apt) =>
            input.appointmentId && apt.id === input.appointmentId
              ? { ...apt, status: 'completed', completedAt: nowIso }
              : apt
          ),
          auditLogs: appendAudit(
            current,
            'clinical',
            'Completed consultation',
            patient.mrn,
            `Diagnosis: ${input.diagnosisName} (${input.diagnosisCode || 'R69'}). ${labOrdersToCreate.length} lab, ${radiologyOrdersToCreate.length} imaging, ${createdRx.length} Rx.`
          ),
        };
      });

      const summaryParts = ['SOAP note saved'];
      if (labOrdersToCreate.length > 0) summaryParts.push(`${labOrdersToCreate.length} lab order(s) sent`);
      if (radiologyOrdersToCreate.length > 0) summaryParts.push(`${radiologyOrdersToCreate.length} imaging study(s) queued`);
      if (createdRx.length > 0) summaryParts.push('e-Prescription queued');
      summaryParts.push('invoice updated');
      notify('success', 'Encounter completed', summaryParts.join(' · '));
      return consultation;
    },
    [activeData, activeHospital, activeStaff, appendAudit, notify, updateActiveTenant]
  );

  const updateLabOrderStatus = useCallback(
    (orderId: string, status: LabOrderStatus) => {
      const nowIso = new Date().toISOString();
      updateActiveTenant((current) => {
        const ord = current.labOrders.find((o) => o.id === orderId);
        return {
          ...current,
          labOrders: current.labOrders.map((order) =>
            order.id === orderId
              ? {
                  ...order,
                  status,
                  sampleCollectedAt:
                    status === 'processing' || status === 'completed'
                      ? order.sampleCollectedAt ?? nowIso
                      : order.sampleCollectedAt,
                }
              : order
          ),
          auditLogs: appendAudit(
            current,
            'lab',
            'Updated lab specimen status',
            ord?.orderNumber ?? orderId,
            `Marked ${ord?.testName ?? 'order'} as ${status.replace(/_/g, ' ')}.`
          ),
        };
      });
      notify('info', 'Lab sample updated', `Order marked as ${status.replace(/_/g, ' ')}.`);
    },
    [appendAudit, notify, updateActiveTenant]
  );

  const verifyLabResult = useCallback(
    (
      orderId: string,
      result: { resultValue: string; flag: LabFlag; scientistNotes: string }
    ) => {
      const verifier = activeStaff?.name ?? 'Medical Lab Scientist';
      const nowIso = new Date().toISOString();
      updateActiveTenant((current) => {
        const ord = current.labOrders.find((o) => o.id === orderId);
        return {
          ...current,
          labOrders: current.labOrders.map((order) =>
            order.id === orderId
              ? {
                  ...order,
                  status: 'completed',
                  sampleCollectedAt: order.sampleCollectedAt ?? nowIso,
                  completedAt: nowIso,
                  resultValue: result.resultValue,
                  flag: result.flag,
                  scientistNotes: result.scientistNotes,
                  verifiedBy: verifier,
                }
              : order
          ),
          auditLogs: appendAudit(
            current,
            'lab',
            'Verified lab result',
            ord?.orderNumber ?? orderId,
            `${ord?.testName ?? 'Test'}: ${result.resultValue} (${result.flag.toUpperCase()}) verified by ${verifier}.`,
            result.flag === 'critical' ? 'critical' : result.flag === 'abnormal' ? 'warning' : 'info'
          ),
        };
      });
      notify(
        result.flag === 'critical' ? 'warning' : 'success',
        result.flag === 'critical' ? 'Critical lab result posted' : 'Lab result verified',
        `Signed off by ${verifier} (${result.flag}).`
      );
    },
    [activeStaff, appendAudit, notify, updateActiveTenant]
  );

  const issuePaidDrugOrder = useCallback(
    (
      prescriptionId: string,
      issuedTo: 'patient' | 'receptionist' = 'patient'
    ): { ok: boolean; error?: string } => {
      if (!activeData) return { ok: false, error: 'Hospital workspace not initialized.' };
      if (!['hospital_admin', 'pharmacist', 'lab_scientist'].includes(activeRole)) {
        return {
          ok: false,
          error: 'Only Pharmacists, Lab Scientists, or Hospital Administrators can issue dispensary orders.',
        };
      }
      const rx = activeData.prescriptions.find((r) => r.id === prescriptionId);
      if (!rx) return { ok: false, error: 'Prescription order not found.' };
      if (rx.status === 'dispensed' || rx.status === 'issued_to_receptionist') {
        return { ok: false, error: 'This drug order has already been issued.' };
      }

      const linkedInvoice = activeData.invoices.find(
        (inv) =>
          inv.id === rx.invoiceId ||
          inv.items.some((item) => item.category === 'Pharmacy' && item.referenceId === rx.id)
      );
      const isPaid = rx.paymentStatus === 'paid' || linkedInvoice?.status === 'paid';
      if (!isPaid) {
        return {
          ok: false,
          error: 'UNPAID — DO NOT ISSUE. Direct patient to Reception / Cashier to settle payment first.',
        };
      }

      for (const item of rx.items) {
        const med = activeData.medications.find((m) => m.id === item.medicationId);
        if (!med) return { ok: false, error: `Item missing from inventory: ${item.medicationName}.` };
        if (med.stockQuantity < item.quantity) {
          return {
            ok: false,
            error: `Insufficient stock for ${med.name} (${med.stockQuantity} in stock, ${item.quantity} required).`,
          };
        }
      }

      const patient = activeData.patients.find((p) => p.id === rx.patientId);
      const issuer = activeStaff?.name ?? 'Dispensary Officer';
      const nowIso = new Date().toISOString();
      const receiptRef =
        rx.receiptNumber ||
        linkedInvoice?.payments[linkedInvoice.payments.length - 1]?.receiptNumber ||
        linkedInvoice?.invoiceNumber ||
        'PAID';

      updateActiveTenant((current) => {
        const updatedMeds = current.medications.map((med) => {
          const rxItem = rx.items.find((i) => i.medicationId === med.id);
          if (!rxItem) return med;
          return { ...med, stockQuantity: Math.max(0, med.stockQuantity - rxItem.quantity) };
        });

        const updatedRx = current.prescriptions.map((r) =>
          r.id === prescriptionId
            ? {
                ...r,
                status: 'issued_to_receptionist' as const,
                paymentStatus: 'paid' as const,
                receiptNumber: r.receiptNumber || receiptRef,
                issuedAt: nowIso,
                issuedBy: issuer,
                issuedTo,
                dispensedAt: nowIso,
                dispensedBy: issuer,
              }
            : r
        );

        return {
          ...current,
          medications: updatedMeds,
          prescriptions: updatedRx,
          auditLogs: appendAudit(
            current,
            'pharmacy',
            'Issued paid drug order',
            rx.rxNumber,
            `Issued ${rx.items.length} paid item(s) (Receipt ${receiptRef}) to ${issuedTo === 'receptionist' ? 'Receptionist for handover' : 'Patient'} — ${patient ? `${patient.firstName} ${patient.lastName} (${patient.mrn})` : rx.patientId}.`
          ),
        };
      });

      notify(
        'success',
        'Drugs issued from dispensary',
        `${rx.rxNumber} (${receiptRef}) deducted from stock and logged on patient profile.`
      );
      return { ok: true };
    },
    [activeData, activeRole, activeStaff, appendAudit, notify, updateActiveTenant]
  );

  const dispensePrescription = useCallback(
    (prescriptionId: string): { ok: boolean; error?: string } => {
      return issuePaidDrugOrder(prescriptionId, 'patient');
    },
    [issuePaidDrugOrder]
  );

  const sendPrescriptionToCashier = useCallback(
    (prescriptionId: string): { ok: boolean; invoiceId?: string; error?: string } => {
      if (!activeData) return { ok: false, error: 'Hospital workspace not initialized.' };
      const rx = activeData.prescriptions.find((r) => r.id === prescriptionId);
      if (!rx) return { ok: false, error: 'Prescription not found.' };
      if (rx.paymentStatus === 'paid') {
        return { ok: false, error: 'This order is already paid.' };
      }

      const existingInv = activeData.invoices.find(
        (inv) =>
          inv.id === rx.invoiceId ||
          inv.items.some((item) => item.category === 'Pharmacy' && item.referenceId === rx.id)
      );
      if (existingInv) {
        notify('info', 'Already on patient invoice', `${rx.rxNumber} is awaiting payment on ${existingInv.invoiceNumber}.`);
        return { ok: true, invoiceId: existingInv.id };
      }

      const patient = activeData.patients.find((p) => p.id === rx.patientId);
      if (!patient) return { ok: false, error: 'Patient profile not found.' };

      const shortCode = activeData.tenantCode.replace(/^EHMP-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';
      const billingItems = rx.items.map((item) =>
        createInvoiceItem(
          'Pharmacy',
          `${item.medicationName} × ${item.quantity}`,
          item.quantity,
          item.unitPrice,
          rx.id
        )
      );

      let linkedInvoiceId: string | undefined;
      updateActiveTenant((current) => {
        const invResult = appendOrCreateInvoice(current, patient, billingItems, shortCode);
        const matchInv = invResult.invoices.find((inv) =>
          inv.items.some((it) => it.referenceId === rx.id)
        );
        linkedInvoiceId = matchInv?.id;
        return {
          ...current,
          invoices: invResult.invoices,
          nextOrderSequence: invResult.nextOrderSequence,
          prescriptions: current.prescriptions.map((r) =>
            r.id === prescriptionId ? { ...r, invoiceId: matchInv?.id, paymentStatus: 'unpaid' as const } : r
          ),
          auditLogs: appendAudit(
            current,
            'billing',
            'Sent prescription to cashier',
            rx.rxNumber,
            `Billed ${rx.items.length} drug item(s) for ${patient.firstName} ${patient.lastName} (${patient.mrn}).`
          ),
        };
      });

      notify('success', 'Sent to Cashier', `${rx.rxNumber} queued on patient invoice for payment.`);
      return { ok: true, invoiceId: linkedInvoiceId };
    },
    [activeData, appendAudit, notify, updateActiveTenant]
  );

  const restockMedication = useCallback(
    (medicationId: string, addedQuantity: number, batchNumber?: string) => {
      updateActiveTenant((current) => {
        const med = current.medications.find((m) => m.id === medicationId);
        return {
          ...current,
          medications: current.medications.map((m) =>
            m.id === medicationId
              ? {
                  ...m,
                  stockQuantity: m.stockQuantity + addedQuantity,
                  batchNumber: batchNumber?.trim() ? batchNumber.trim() : m.batchNumber,
                }
              : m
          ),
          auditLogs: appendAudit(
            current,
            'pharmacy',
            'Restocked medication',
            med?.sku ?? medicationId,
            `Added +${addedQuantity} units of ${med?.name ?? 'medication'}${batchNumber ? ` (Batch ${batchNumber})` : ''}.`
          ),
        };
      });
      notify('success', 'Inventory restocked', `Added +${addedQuantity} units to pharmacy stock.`);
    },
    [appendAudit, notify, updateActiveTenant]
  );

  const addMedication = useCallback(
    (input: Omit<PharmacyMedication, 'id'>): PharmacyMedication | null => {
      if (!activeData) return null;
      const med: PharmacyMedication = { ...input, id: generateId('med').toLowerCase() };
      updateActiveTenant((current) => ({
        ...current,
        medications: [med, ...current.medications],
        auditLogs: appendAudit(
          current,
          'pharmacy',
          'Added medication to catalogue',
          med.sku,
          `Created ${med.name} ${med.strength} with ${med.stockQuantity} initial units.`
        ),
      }));
      notify('success', 'Medication added', `${med.name} ${med.strength} added to catalogue.`);
      return med;
    },
    [activeData, appendAudit, notify, updateActiveTenant]
  );

  const updateMedication = useCallback(
    (medicationId: string, updates: Partial<Omit<PharmacyMedication, 'id'>>) => {
      updateActiveTenant((current) => {
        const existing = current.medications.find((m) => m.id === medicationId);
        return {
          ...current,
          medications: current.medications.map((m) =>
            m.id === medicationId ? { ...m, ...updates } : m
          ),
          auditLogs: appendAudit(
            current,
            'pharmacy',
            'Updated inventory item',
            existing?.sku ?? medicationId,
            `Updated ${existing?.name ?? 'item'}${updates.unitPrice !== undefined ? ` (price → ${updates.unitPrice})` : ''}.`
          ),
        };
      });
      notify('success', 'Inventory item updated', 'Saved medication/consumable changes.');
    },
    [appendAudit, notify, updateActiveTenant]
  );

  const bulkImportMedications = useCallback(
    (items: Array<Omit<PharmacyMedication, 'id'>>): number => {
      if (!activeData || items.length === 0) return 0;
      const normalized = items.map((item) => ({
        ...item,
        id: generateId('med').toLowerCase(),
      }));
      updateActiveTenant((current) => {
        const existingBySku = new Map(current.medications.map((m) => [m.sku.toLowerCase(), m]));
        const nextMeds = [...current.medications];
        normalized.forEach((incoming) => {
          const match = existingBySku.get(incoming.sku.toLowerCase());
          if (match) {
            const idx = nextMeds.findIndex((m) => m.id === match.id);
            if (idx >= 0) nextMeds[idx] = { ...match, ...incoming, id: match.id };
          } else {
            nextMeds.unshift(incoming);
          }
        });
        return {
          ...current,
          medications: nextMeds,
          auditLogs: appendAudit(
            current,
            'pharmacy',
            'Bulk imported inventory items',
            `${normalized.length} SKUs`,
            `Imported/updated ${normalized.length} pharmacy & consumable items via catalog import.`
          ),
        };
      });
      notify('success', 'Inventory imported', `Added/updated ${normalized.length} item(s) in inventory.`);
      return normalized.length;
    },
    [activeData, appendAudit, notify, updateActiveTenant]
  );

  const addServiceItem = useCallback(
    (input: Omit<HospitalServiceItem, 'id' | 'hospitalId'>): HospitalServiceItem | null => {
      if (!activeData) return null;
      const item: HospitalServiceItem = {
        ...input,
        id: generateId('svc').toLowerCase(),
        hospitalId: activeData.hospitalId,
      };
      updateActiveTenant((current) => ({
        ...current,
        services: [item, ...(current.services ?? [])],
        auditLogs: appendAudit(
          current,
          'billing',
          'Added catalog service',
          item.code,
          `Added ${item.name} (${item.category}) at ₦${item.priceNgn.toLocaleString()}.`
        ),
      }));
      notify('success', 'Service added', `${item.name} added to hospital price catalog.`);
      return item;
    },
    [activeData, appendAudit, notify, updateActiveTenant]
  );

  const updateServiceItem = useCallback(
    (serviceId: string, updates: Partial<Omit<HospitalServiceItem, 'id' | 'hospitalId'>>) => {
      updateActiveTenant((current) => {
        const existing = (current.services ?? []).find((s) => s.id === serviceId);
        return {
          ...current,
          services: (current.services ?? []).map((s) =>
            s.id === serviceId ? { ...s, ...updates } : s
          ),
          auditLogs: appendAudit(
            current,
            'billing',
            'Updated catalog service',
            existing?.code ?? serviceId,
            `Updated ${existing?.name ?? 'service'}${updates.priceNgn !== undefined ? ` (₦${updates.priceNgn.toLocaleString()})` : ''}${updates.active !== undefined ? ` [${updates.active ? 'active' : 'inactive'}]` : ''}.`
          ),
        };
      });
      notify('success', 'Service updated', 'Hospital price catalog saved.');
    },
    [appendAudit, notify, updateActiveTenant]
  );

  const deleteServiceItem = useCallback(
    (serviceId: string) => {
      updateActiveTenant((current) => {
        const existing = (current.services ?? []).find((s) => s.id === serviceId);
        return {
          ...current,
          services: (current.services ?? []).filter((s) => s.id !== serviceId),
          auditLogs: appendAudit(
            current,
            'billing',
            'Removed catalog service',
            existing?.code ?? serviceId,
            `Deleted ${existing?.name ?? 'service'} from price catalog.`
          ),
        };
      });
      notify('info', 'Service removed', 'Removed entry from hospital service catalog.');
    },
    [appendAudit, notify, updateActiveTenant]
  );

  const bulkImportServices = useCallback(
    (items: Array<Omit<HospitalServiceItem, 'id' | 'hospitalId'>>): number => {
      if (!activeData || items.length === 0) return 0;
      const incoming = items.map((item) => ({
        ...item,
        id: generateId('svc').toLowerCase(),
        hospitalId: activeData.hospitalId,
      }));
      updateActiveTenant((current) => {
        const existing = current.services ?? [];
        const byCode = new Map(existing.map((s) => [s.code.toLowerCase(), s]));
        const nextServices = [...existing];
        incoming.forEach((svc) => {
          const match = byCode.get(svc.code.toLowerCase());
          if (match) {
            const idx = nextServices.findIndex((s) => s.id === match.id);
            if (idx >= 0) nextServices[idx] = { ...match, ...svc, id: match.id };
          } else {
            nextServices.push(svc);
          }
        });
        return {
          ...current,
          services: nextServices,
          auditLogs: appendAudit(
            current,
            'billing',
            'Bulk imported service catalog',
            `${incoming.length} services`,
            `Imported/updated ${incoming.length} hospital services via CSV.`
          ),
        };
      });
      notify('success', 'Services imported', `Added/updated ${incoming.length} service(s) in catalog.`);
      return incoming.length;
    },
    [activeData, appendAudit, notify, updateActiveTenant]
  );

  const setInventoryVisibleRoles = useCallback(
    (roles: HospitalStaffRole[]) => {
      const nextRoles = Array.from(new Set<HospitalStaffRole>(['hospital_admin', ...roles]));
      updateActiveTenant((current) => ({
        ...current,
        inventoryVisibleRoles: nextRoles,
        auditLogs: appendAudit(
          current,
          'security',
          'Updated inventory visibility policy',
          'Price & Stock Matrix',
          `Allowed roles: ${nextRoles.join(', ')}.`,
          'warning'
        ),
      }));
      notify('success', 'Visibility settings saved', 'Inventory and price list access updated across roles.');
    },
    [appendAudit, notify, updateActiveTenant]
  );

  const createWalkInDrugSale = useCallback(
    (input: {
      patientId?: string;
      newPatient?: {
        firstName: string;
        lastName: string;
        gender: HospitalPatient['gender'];
        phone: string;
        dateOfBirth?: string;
        insuranceProvider?: InsuranceProvider;
      };
      items: Array<{ medicationId: string; quantity: number }>;
      paymentMethod: PaymentMethod;
      referenceNote?: string;
    }): { ok: boolean; invoiceId?: string; receiptNumber?: string; prescriptionId?: string; error?: string } => {
      if (!activeData) return { ok: false, error: 'Hospital workspace not initialized.' };
      if (!['hospital_admin', 'receptionist_cashier'].includes(activeRole)) {
        return { ok: false, error: 'Only Reception/Cashier or Hospital Admin can process walk-in drug sales.' };
      }
      if (!input.items.length) {
        return { ok: false, error: 'Add at least one drug or consumable to the cart.' };
      }

      const resolvedItems: PrescriptionItem[] = [];
      for (const req of input.items) {
        const med = activeData.medications.find((m) => m.id === req.medicationId);
        if (!med) return { ok: false, error: 'One of the selected items is no longer in inventory.' };
        if (req.quantity <= 0) return { ok: false, error: `Invalid quantity for ${med.name}.` };
        if (med.stockQuantity < req.quantity) {
          return {
            ok: false,
            error: `Insufficient stock for ${med.name} (${med.stockQuantity} available, ${req.quantity} requested).`,
          };
        }
        resolvedItems.push({
          medicationId: med.id,
          medicationName: `${med.name} ${med.strength}`,
          dosage: med.dosageForm,
          frequency: 'As directed',
          durationDays: 1,
          quantity: req.quantity,
          unitPrice: med.unitPrice,
        });
      }

      let targetPatient = input.patientId
        ? activeData.patients.find((p) => p.id === input.patientId)
        : undefined;
      let createdNewPatient: HospitalPatient | null = null;

      const shortCode = activeData.tenantCode.replace(/^EHMP-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';
      const nowIso = new Date().toISOString();

      if (!targetPatient) {
        if (!input.newPatient || !input.newPatient.firstName.trim() || !input.newPatient.lastName.trim()) {
          return { ok: false, error: 'Select an existing patient or enter a new patient name.' };
        }
        const mrn = `MRN-${shortCode}-${String(activeData.nextMrnSequence).padStart(4, '0')}`;
        createdNewPatient = {
          id: generateId('pt').toLowerCase(),
          mrn,
          firstName: input.newPatient.firstName.trim(),
          lastName: input.newPatient.lastName.trim(),
          gender: input.newPatient.gender,
          dateOfBirth: input.newPatient.dateOfBirth || '1995-01-01',
          phone: input.newPatient.phone.trim(),
          email: '',
          address: '',
          nextOfKinName: '',
          nextOfKinPhone: '',
          bloodGroup: 'O+',
          genotype: 'AA',
          allergies: [],
          chronicConditions: [],
          insuranceProvider: input.newPatient.insuranceProvider || 'Self-Pay',
          admissionStatus: 'outpatient',
          registeredAt: nowIso,
          vitalsHistory: [],
        };
        targetPatient = createdNewPatient;
      }

      const cashier = activeStaff?.name ?? 'Reception Cashier';
      const rxSeq = activeData.nextOrderSequence + 1;
      const invSeq = activeData.nextOrderSequence + 2;
      const rcpSeq = activeData.nextOrderSequence + 503;
      const rxId = generateId('rx').toLowerCase();
      const rxNumber = `RX-${shortCode}-${String(rxSeq).padStart(4, '0')}`;
      const invId = generateId('inv').toLowerCase();
      const invoiceNumber = `INV-${shortCode}-${String(invSeq).padStart(4, '0')}`;
      const receiptNumber = `RCP-${shortCode}-${String(rcpSeq)}`;

      const invoiceItems = resolvedItems.map((item) =>
        createInvoiceItem(
          'Pharmacy',
          `${item.medicationName} × ${item.quantity}`,
          item.quantity,
          item.unitPrice,
          rxId
        )
      );
      const subtotal = invoiceItems.reduce((sum, i) => sum + i.total, 0);
      const isHmoPay =
        input.paymentMethod === 'HMO Coverage' && targetPatient.insuranceProvider !== 'Self-Pay';
      const hmoCoveragePercent = isHmoPay
        ? HMO_COVERAGE_RATES[targetPatient.insuranceProvider] ?? 0
        : 0;
      const hmoPortion = Math.round((subtotal * hmoCoveragePercent) / 100);
      const patientPortion = Math.max(0, subtotal - hmoPortion);

      const paidInvoice: BillingInvoice = recalculateInvoice({
        id: invId,
        invoiceNumber,
        patientId: targetPatient.id,
        insuranceProvider: targetPatient.insuranceProvider,
        hmoCoveragePercent,
        status: 'paid',
        createdAt: nowIso,
        updatedAt: nowIso,
        items: invoiceItems,
        payments: [
          {
            id: generateId('pay').toLowerCase(),
            receiptNumber,
            amount: patientPortion,
            method: input.paymentMethod,
            paidAt: nowIso,
            collectedBy: cashier,
            referenceNote: input.referenceNote?.trim() || 'Walk-In Drug Sale / POS',
          },
        ],
        subtotal,
        hmoPortion,
        patientPortion,
        totalPaid: patientPortion,
        balanceDue: 0,
      });

      const paidOrder: PrescriptionOrder = {
        id: rxId,
        rxNumber,
        patientId: targetPatient.id,
        prescribedByDoctorId: activeStaff?.id ?? 'pos-walkin',
        prescribedByDoctorName: `${cashier} (Walk-In POS)`,
        prescribedAt: nowIso,
        status: 'pending',
        source: 'walk_in_pos',
        paymentStatus: 'paid',
        receiptNumber,
        invoiceId: invId,
        paidAt: nowIso,
        paidBy: cashier,
        paymentMethod: input.paymentMethod,
        items: resolvedItems,
        notes: input.referenceNote?.trim() || 'Paid at Reception POS — Present receipt at Dispensary.',
      };

      const shiftEntry: PosShiftLogEntry = {
        id: generateId('pos').toLowerCase(),
        timestamp: nowIso,
        cashierName: cashier,
        cashierRole: activeRole,
        patientId: targetPatient.id,
        patientName: `${targetPatient.firstName} ${targetPatient.lastName}`,
        mrn: targetPatient.mrn,
        invoiceId: invId,
        invoiceNumber,
        receiptNumber,
        prescriptionId: rxId,
        rxNumber,
        amount: patientPortion,
        method: input.paymentMethod,
        itemCount: resolvedItems.reduce((s, i) => s + i.quantity, 0),
        summary: resolvedItems.map((i) => `${i.medicationName} ×${i.quantity}`).join(', '),
      };

      const finalPatient = targetPatient;
      updateActiveTenant((current) => ({
        ...current,
        nextMrnSequence: createdNewPatient ? current.nextMrnSequence + 1 : current.nextMrnSequence,
        nextOrderSequence: current.nextOrderSequence + 4,
        patients: createdNewPatient ? [createdNewPatient, ...current.patients] : current.patients,
        invoices: [paidInvoice, ...current.invoices],
        prescriptions: [paidOrder, ...current.prescriptions],
        posShiftLogs: [shiftEntry, ...(current.posShiftLogs ?? [])],
        auditLogs: appendAudit(
          current,
          'billing',
          'Walk-In POS drug sale paid',
          receiptNumber,
          `Sold ${resolvedItems.length} SKU(s) to ${finalPatient.firstName} ${finalPatient.lastName} (${finalPatient.mrn}) via ${input.paymentMethod}. Order ${rxNumber} queued for dispensary.`
        ),
      }));

      notify(
        'success',
        'Walk-In sale completed',
        `Receipt ${receiptNumber} stamped PAID. Order ${rxNumber} ready at Dispensary.`
      );
      return { ok: true, invoiceId: invId, receiptNumber, prescriptionId: rxId };
    },
    [activeData, activeRole, activeStaff, appendAudit, notify, updateActiveTenant]
  );

  const admitPatientToBed = useCallback(
    (bedId: string, patientId: string, attendingDoctorId: string, reason: string) => {
      if (!activeData) return;
      const bed = activeData.beds.find((b) => b.id === bedId);
      const patient = activeData.patients.find((p) => p.id === patientId);
      if (!bed || !patient) return;

      const shortCode = activeData.tenantCode.replace(/^EHMP-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';
      const nowIso = new Date().toISOString();

      updateActiveTenant((current) => {
        const invResult = appendOrCreateInvoice(
          current,
          patient,
          [createInvoiceItem('Inpatient Bed', `${bed.ward} — Bed ${bed.bedCode} (Day 1 Admission)`, 1, bed.dailyRate, bed.id)],
          shortCode
        );
        return {
          ...current,
          beds: current.beds.map((b) =>
            b.id === bedId
              ? {
                  ...b,
                  status: 'occupied',
                  patientId,
                  admittedAt: nowIso,
                  attendingDoctorId,
                  admissionReason: reason,
                }
              : b
          ),
          patients: current.patients.map((p) =>
            p.id === patientId
              ? { ...p, admissionStatus: 'admitted', currentBedId: bedId }
              : p
          ),
          invoices: invResult.invoices,
          nextOrderSequence: invResult.nextOrderSequence,
          auditLogs: appendAudit(
            current,
            'ward',
            'Admitted patient',
            bed.bedCode,
            `Admitted ${patient.firstName} ${patient.lastName} (${patient.mrn}) to ${bed.ward}. Reason: ${reason}`
          ),
        };
      });

      notify('success', 'Patient admitted', `${patient.firstName} ${patient.lastName} assigned to ${bed.bedCode}. Daily bed rate billed.`);
    },
    [activeData, appendAudit, notify, updateActiveTenant]
  );

  const dischargePatientFromBed = useCallback(
    (
      bedId: string,
      details: { dischargeDiagnosis: string; dischargePlan: string; followUpDate: string }
    ): DischargeSummaryRecord | null => {
      if (!activeData) return null;
      const bed = activeData.beds.find((b) => b.id === bedId);
      if (!bed || !bed.patientId) return null;
      const patient = activeData.patients.find((p) => p.id === bed.patientId);
      const attendingDoc = activeData.staff.find((s) => s.id === bed.attendingDoctorId);
      const shortCode = activeData.tenantCode.replace(/^EHMP-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';
      const nowIso = new Date().toISOString();
      const latestVitals = patient?.vitalsHistory[0];
      const vitalsSnapshot = latestVitals
        ? `BP ${latestVitals.bloodPressure} mmHg · Temp ${latestVitals.temperatureC}°C · Pulse ${latestVitals.pulseBpm} bpm · SpO2 ${latestVitals.spo2Percent}% · RR ${latestVitals.respiratoryRate}/min`
        : undefined;

      const summary: DischargeSummaryRecord = {
        id: generateId('dis').toLowerCase(),
        summaryNumber: `DIS-${shortCode}-${String(activeData.nextOrderSequence + 300)}`,
        patientId: bed.patientId,
        bedCode: bed.bedCode,
        ward: bed.ward,
        admittedAt: bed.admittedAt ?? nowIso,
        dischargedAt: nowIso,
        attendingDoctorName: attendingDoc?.name ?? activeStaff?.name ?? 'Attending Physician',
        admissionReason: bed.admissionReason ?? 'Inpatient care',
        dischargeDiagnosis: details.dischargeDiagnosis,
        dischargePlan: details.dischargePlan,
        followUpDate: details.followUpDate,
        lastVitalsSnapshot: vitalsSnapshot,
        dischargedBy: activeStaff?.name ?? 'Ward Officer',
      };

      updateActiveTenant((current) => ({
        ...current,
        nextOrderSequence: current.nextOrderSequence + 1,
        beds: current.beds.map((b) =>
          b.id === bedId
            ? {
                ...b,
                status: 'cleaning',
                patientId: undefined,
                admittedAt: undefined,
                attendingDoctorId: undefined,
                admissionReason: undefined,
              }
            : b
        ),
        patients: current.patients.map((p) =>
          p.id === bed.patientId
            ? { ...p, admissionStatus: 'discharged', currentBedId: undefined }
            : p
        ),
        dischargeSummaries: [summary, ...(current.dischargeSummaries ?? [])],
        auditLogs: appendAudit(
          current,
          'ward',
          'Discharged patient',
          summary.summaryNumber,
          `Discharged ${patient ? `${patient.firstName} ${patient.lastName}` : bed.patientId} from ${bed.bedCode}. Diagnosis: ${details.dischargeDiagnosis}.`
        ),
      }));

      notify('success', 'Patient discharged', `Summary ${summary.summaryNumber} generated and bed ${bed.bedCode} set to cleaning.`);
      return summary;
    },
    [activeData, activeStaff, appendAudit, notify, updateActiveTenant]
  );

  const setBedStatus = useCallback(
    (bedId: string, status: BedStatus) => {
      updateActiveTenant((current) => {
        const bed = current.beds.find((b) => b.id === bedId);
        return {
          ...current,
          beds: current.beds.map((b) => (b.id === bedId ? { ...b, status } : b)),
          auditLogs: appendAudit(
            current,
            'ward',
            'Updated bed status',
            bed?.bedCode ?? bedId,
            `Changed bed state to ${status}.`
          ),
        };
      });
      notify('info', 'Bed status updated', `Bed marked as ${status}.`);
    },
    [appendAudit, notify, updateActiveTenant]
  );

  const collectInvoicePayment = useCallback(
    (
      invoiceId: string,
      input: { amount: number; method: PaymentMethod; referenceNote?: string }
    ): { ok: boolean; receiptNumber?: string; error?: string } => {
      if (!activeData) return { ok: false, error: 'Workspace unavailable.' };
      const inv = activeData.invoices.find((i) => i.id === invoiceId);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      if (input.amount <= 0) return { ok: false, error: 'Enter a payment amount greater than zero.' };

      const shortCode = activeData.tenantCode.replace(/^EHMP-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';
      const receiptNumber = `RCP-${shortCode}-${String(activeData.nextOrderSequence + 500)}`;
      const collector = activeStaff?.name ?? 'Cashier';
      const nowIso = new Date().toISOString();

      updateActiveTenant((current) => {
        const updatedInvoices = current.invoices.map((item) => {
          if (item.id !== invoiceId) return item;
          return recalculateInvoice({
            ...item,
            updatedAt: nowIso,
            payments: [
              ...item.payments,
              {
                id: generateId('pay').toLowerCase(),
                receiptNumber,
                amount: Math.min(input.amount, item.balanceDue > 0 ? item.balanceDue : input.amount),
                method: input.method,
                paidAt: nowIso,
                collectedBy: collector,
                referenceNote: input.referenceNote,
              },
            ],
          });
        });

        const settledInvoice = updatedInvoices.find((i) => i.id === invoiceId);
        const paidRxIds = new Set(
          settledInvoice && settledInvoice.status === 'paid'
            ? settledInvoice.items
                .filter((it) => it.category === 'Pharmacy' && it.referenceId)
                .map((it) => it.referenceId as string)
            : []
        );

        const updatedPrescriptions =
          paidRxIds.size > 0 || (settledInvoice && settledInvoice.status === 'paid')
            ? current.prescriptions.map((rx) =>
                paidRxIds.has(rx.id) || rx.invoiceId === invoiceId
                  ? {
                      ...rx,
                      paymentStatus: 'paid' as const,
                      receiptNumber: rx.receiptNumber || receiptNumber,
                      invoiceId,
                      paidAt: nowIso,
                      paidBy: collector,
                      paymentMethod: input.method,
                    }
                  : rx
              )
            : current.prescriptions;

        const patient = current.patients.find((p) => p.id === inv.patientId);
        const paidAmt = Math.min(input.amount, inv.balanceDue > 0 ? inv.balanceDue : input.amount);
        const shiftEntry: PosShiftLogEntry = {
          id: generateId('pos').toLowerCase(),
          timestamp: nowIso,
          cashierName: collector,
          cashierRole: activeRole,
          patientId: inv.patientId,
          patientName: patient ? `${patient.firstName} ${patient.lastName}` : 'Patient',
          mrn: patient?.mrn ?? '—',
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          receiptNumber,
          amount: paidAmt,
          method: input.method,
          itemCount: inv.items.reduce((s, i) => s + i.quantity, 0),
          summary: inv.items.map((i) => i.description).slice(0, 3).join(', '),
        };

        return {
          ...current,
          nextOrderSequence: current.nextOrderSequence + 1,
          invoices: updatedInvoices,
          prescriptions: updatedPrescriptions,
          posShiftLogs: [shiftEntry, ...(current.posShiftLogs ?? [])],
          auditLogs: appendAudit(
            current,
            'billing',
            'Collected invoice payment',
            receiptNumber,
            `Received ${paidAmt} via ${input.method} for invoice ${inv.invoiceNumber}.`
          ),
        };
      });

      notify('success', 'Payment recorded', `Receipt ${receiptNumber} issued via ${input.method}.`);
      return { ok: true, receiptNumber };
    },
    [activeData, activeRole, activeStaff, appendAudit, notify, updateActiveTenant]
  );

  const updateInvoiceHmo = useCallback(
    (invoiceId: string, hmoAuthCode: string, hmoCoveragePercent: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(hmoCoveragePercent)));
      updateActiveTenant((current) => {
        const inv = current.invoices.find((i) => i.id === invoiceId);
        return {
          ...current,
          invoices: current.invoices.map((item) =>
            item.id === invoiceId
              ? recalculateInvoice({
                  ...item,
                  hmoAuthCode: hmoAuthCode.trim() || undefined,
                  hmoCoveragePercent: clamped,
                  updatedAt: new Date().toISOString(),
                })
              : item
          ),
          auditLogs: appendAudit(
            current,
            'billing',
            'Updated HMO split',
            inv?.invoiceNumber ?? invoiceId,
            `Set HMO coverage to ${clamped}% / Co-pay ${100 - clamped}%${hmoAuthCode.trim() ? ` (Auth: ${hmoAuthCode.trim()})` : ''}.`
          ),
        };
      });
      notify('success', 'HMO split updated', `Coverage set to ${clamped}% HMO / ${100 - clamped}% patient co-pay.`);
    },
    [appendAudit, notify, updateActiveTenant]
  );

  const addManualCharge = useCallback(
    (
      patientId: string,
      input: { category: InvoiceLineItem['category']; description: string; quantity: number; unitPrice: number }
    ) => {
      if (!activeData) return;
      const patient = activeData.patients.find((p) => p.id === patientId);
      if (!patient) return;
      const shortCode = activeData.tenantCode.replace(/^EHMP-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';
      const lineItem = createInvoiceItem(input.category, input.description, input.quantity, input.unitPrice);

      updateActiveTenant((current) => {
        const result = appendOrCreateInvoice(current, patient, [lineItem], shortCode);
        return {
          ...current,
          invoices: result.invoices,
          nextOrderSequence: result.nextOrderSequence,
          auditLogs: appendAudit(
            current,
            'billing',
            'Posted manual charge',
            patient.mrn,
            `Added ${input.category}: ${input.description} (${input.quantity} × ${input.unitPrice}).`
          ),
        };
      });

      notify('success', 'Charge posted', `${input.description} added to ${patient.firstName} ${patient.lastName}'s invoice.`);
    },
    [activeData, appendAudit, notify, updateActiveTenant]
  );

  const onboardStaff = useCallback(
    (
      input: Omit<HospitalStaffMember, 'id' | 'employeeCode' | 'joinedDate' | 'status' | 'password'> & {
        password?: string;
      }
    ): HospitalStaffMember | null => {
      if (!activeData) return null;
      const tenantPrefix = activeData.tenantCode.trim().toUpperCase() || 'HOSP';
      const rolePrefixMap: Record<HospitalStaffRole, string> = {
        hospital_admin: 'ADM',
        doctor: 'DOC',
        nurse: 'NUR',
        pharmacist: 'PHM',
        lab_scientist: 'LAB',
        receptionist_cashier: 'FDK',
      };
      const rolePrefix = rolePrefixMap[input.role] ?? 'STF';
      const existingCountForRole = activeData.staff.filter((s) => s.role === input.role).length;
      let seq = existingCountForRole + 1;
      let candidateCode = `${tenantPrefix}-${rolePrefix}-${String(seq).padStart(2, '0')}`;
      const takenCodes = new Set(activeData.staff.map((s) => s.employeeCode.trim().toUpperCase()));
      while (takenCodes.has(candidateCode.toUpperCase())) {
        seq += 1;
        candidateCode = `${tenantPrefix}-${rolePrefix}-${String(seq).padStart(2, '0')}`;
      }

      const initialPassword =
        input.password && input.password.trim().length > 0
          ? input.password
          : input.role === 'hospital_admin'
          ? 'admin'
          : `Ehmp${Math.random().toString(36).slice(2, 6).toUpperCase()}!`;

      const member: HospitalStaffMember = {
        ...input,
        id: generateId('stf').toLowerCase(),
        employeeCode: candidateCode,
        password: initialPassword,
        status: 'active',
        joinedDate: new Date().toISOString().slice(0, 10),
      };
      updateActiveTenant((current) => ({
        ...current,
        staff: [...current.staff, member],
        auditLogs: appendAudit(
          current,
          'staff',
          'Onboarded staff member',
          member.employeeCode,
          `Added ${member.name} (${member.role}) to ${member.department} with portal login credentials.`
        ),
      }));
      notify('success', 'Staff member onboarded', `${member.name} assigned Staff ID ${member.employeeCode}.`);
      return member;
    },
    [activeData, appendAudit, notify, updateActiveTenant]
  );

  const updateStaffMember = useCallback(
    (
      staffId: string,
      updates: Partial<Pick<HospitalStaffMember, 'status' | 'shift' | 'password'>>
    ) => {
      updateActiveTenant((current) => {
        const target = current.staff.find((s) => s.id === staffId);
        const detailParts: string[] = [];
        if (updates.shift) detailParts.push(`shift=${updates.shift}`);
        if (updates.status) detailParts.push(`status=${updates.status}`);
        if (updates.password !== undefined) detailParts.push('password updated');
        return {
          ...current,
          staff: current.staff.map((s) => (s.id === staffId ? { ...s, ...updates } : s)),
          auditLogs: appendAudit(
            current,
            updates.password !== undefined ? 'security' : 'staff',
            updates.password !== undefined ? 'Updated staff credentials' : 'Updated staff profile',
            target?.employeeCode ?? staffId,
            `Updated ${target?.name ?? 'staff'}: ${detailParts.join(', ')}.`
          ),
        };
      });
      notify('info', 'Staff profile updated', 'Changes saved.');
    },
    [appendAudit, notify, updateActiveTenant]
  );

  const resetStaffPassword = useCallback(
    (staffId: string, newPassword: string): { ok: boolean; error?: string } => {
      const cleaned = newPassword.trim();
      if (cleaned.length < 4) {
        return { ok: false, error: 'Password must be at least 4 characters long.' };
      }
      const target = activeData?.staff.find((s) => s.id === staffId);
      if (!target) {
        return { ok: false, error: 'Staff member not found.' };
      }
      updateActiveTenant((current) => ({
        ...current,
        staff: current.staff.map((s) => (s.id === staffId ? { ...s, password: cleaned } : s)),
        auditLogs: appendAudit(
          current,
          'security',
          'Password reset by administrator',
          target.employeeCode,
          `Administrator reset portal password for ${target.name} (${target.employeeCode}).`,
          'warning'
        ),
      }));
      notify('success', 'Password reset', `New password saved for ${target.name} (${target.employeeCode}).`);
      return { ok: true };
    },
    [activeData, appendAudit, notify, updateActiveTenant]
  );

  const clockInStaffShift = useCallback(
    (staffId: string, shift: ShiftType): { ok: boolean; error?: string } => {
      const target = activeData?.staff.find((s) => s.id === staffId);
      if (!target) return { ok: false, error: 'Staff member not found.' };
      if (target.status === 'suspended') {
        return { ok: false, error: 'Suspended staff accounts cannot clock in.' };
      }
      const now = new Date().toISOString();
      updateActiveTenant((current) => {
        const existingLogs = current.shiftLogs ?? [];
        const closedOpenLogs = existingLogs.map((entry) =>
          entry.staffId === staffId && entry.status === 'on_duty'
            ? { ...entry, clockOutAt: now, status: 'completed' as const }
            : entry
        );
        const newLog: StaffShiftLogEntry = {
          id: generateId('SHF'),
          staffId: target.id,
          staffName: target.name,
          role: target.role,
          department: target.department,
          shift,
          clockInAt: now,
          status: 'on_duty',
        };
        return {
          ...current,
          staff: current.staff.map((s) =>
            s.id === staffId
              ? {
                  ...s,
                  isOnDuty: true,
                  clockedInAt: now,
                  assignedShift: shift,
                  shift,
                }
              : s
          ),
          shiftLogs: [newLog, ...closedOpenLogs],
          auditLogs: appendAudit(
            current,
            'staff',
            'Clocked in for shift',
            target.employeeCode,
            `${target.name} signed in to ${shift} shift.`
          ),
        };
      });
      notify('success', 'Clocked in to shift', `${target.name} is now On Duty (${shift} Shift).`);
      return { ok: true };
    },
    [activeData, appendAudit, notify, updateActiveTenant]
  );

  const clockOutStaffShift = useCallback(
    (staffId: string): { ok: boolean; error?: string } => {
      const target = activeData?.staff.find((s) => s.id === staffId);
      if (!target) return { ok: false, error: 'Staff member not found.' };
      const now = new Date().toISOString();
      updateActiveTenant((current) => {
        const existingLogs = current.shiftLogs ?? [];
        const updatedLogs = existingLogs.map((entry) =>
          entry.staffId === staffId && entry.status === 'on_duty'
            ? { ...entry, clockOutAt: now, status: 'completed' as const }
            : entry
        );
        return {
          ...current,
          staff: current.staff.map((s) =>
            s.id === staffId
              ? {
                  ...s,
                  isOnDuty: false,
                  lastClockOutAt: now,
                }
              : s
          ),
          shiftLogs: updatedLogs,
          auditLogs: appendAudit(
            current,
            'staff',
            'Clocked out of shift',
            target.employeeCode,
            `${target.name} signed out of ${target.assignedShift ?? target.shift} shift.`
          ),
        };
      });
      notify('info', 'Clocked out of shift', `${target.name} is now off duty.`);
      return { ok: true };
    },
    [activeData, appendAudit, notify, updateActiveTenant]
  );

  // --- Wave 3: Antenatal & Maternity (ANC) ---
  const enrollAncPatient = useCallback(
    (input: {
      patientId: string;
      gravida: number;
      parity: number;
      lmpDate: string;
      riskLevel: AncEnrollment['riskLevel'];
    }): AncEnrollment | null => {
      if (!activeData) return null;
      const patient = activeData.patients.find((p) => p.id === input.patientId);
      if (!patient) return null;

      const shortCode = activeData.tenantCode.replace(/^EHMP-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';
      const seq = String((activeData.ancEnrollments?.length ?? 0) + 15).padStart(3, '0');
      const eddDate = calculateEddFromLmp(input.lmpDate);
      const enrollment: AncEnrollment = {
        id: generateId('anc').toLowerCase(),
        ancNumber: `ANC-${shortCode}-${seq}`,
        patientId: patient.id,
        gravida: Math.max(1, Math.round(input.gravida)),
        parity: Math.max(0, Math.round(input.parity)),
        lmpDate: input.lmpDate,
        eddDate,
        riskLevel: input.riskLevel,
        status: 'active',
        enrolledAt: new Date().toISOString(),
        visits: [],
      };
      const fee = scalePrice(ANC_ENROLLMENT_FEE_USD, activeData.currency);

      updateActiveTenant((current) => {
        const invResult = appendOrCreateInvoice(
          current,
          patient,
          [createInvoiceItem('Maternity', `ANC Registration & Care Package (${enrollment.ancNumber})`, 1, fee, enrollment.id)],
          shortCode
        );
        return {
          ...current,
          ancEnrollments: [enrollment, ...(current.ancEnrollments ?? [])],
          invoices: invResult.invoices,
          nextOrderSequence: invResult.nextOrderSequence,
          auditLogs: appendAudit(
            current,
            'antenatal',
            'Enrolled ANC patient',
            enrollment.ancNumber,
            `Enrolled ${patient.firstName} ${patient.lastName} (G${enrollment.gravida} P${enrollment.parity}), LMP ${input.lmpDate}, EDD ${eddDate}.`
          ),
        };
      });

      notify('success', 'ANC enrollment created', `${patient.firstName} ${patient.lastName} registered (${enrollment.ancNumber}). EDD ${eddDate}.`);
      return enrollment;
    },
    [activeData, appendAudit, notify, updateActiveTenant]
  );

  const addAncVisit = useCallback(
    (enrollmentId: string, visit: Omit<AncVisitRecord, 'id' | 'gestationalAgeWeeks' | 'recordedBy'>) => {
      const recorder = activeStaff?.name ?? 'Maternity Clinician';
      updateActiveTenant((current) => {
        const target = (current.ancEnrollments ?? []).find((e) => e.id === enrollmentId);
        if (!target) return current;
        const gaWeeks = calculateGestationalAgeWeeks(target.lmpDate, visit.visitDate);
        const newVisit: AncVisitRecord = {
          ...visit,
          id: generateId('ancv').toLowerCase(),
          gestationalAgeWeeks: gaWeeks,
          recordedBy: recorder,
        };
        return {
          ...current,
          ancEnrollments: (current.ancEnrollments ?? []).map((enr) =>
            enr.id === enrollmentId ? { ...enr, visits: [newVisit, ...enr.visits] } : enr
          ),
          auditLogs: appendAudit(
            current,
            'antenatal',
            'Logged ANC visit',
            target.ancNumber,
            `GA ${gaWeeks}w · BP ${visit.bloodPressure} · FH ${visit.fundalHeightCm}cm · FHR ${visit.fetalHeartRateBpm} bpm (${visit.presentation}).`
          ),
        };
      });
      notify('success', 'ANC visit recorded', 'Antenatal clinic observations saved to maternity chart.');
    },
    [activeStaff, appendAudit, notify, updateActiveTenant]
  );

  const recordAncDelivery = useCallback(
    (enrollmentId: string, outcome: Omit<DeliveryOutcome, 'attendingClinician'>) => {
      if (!activeData) return;
      const target = (activeData.ancEnrollments ?? []).find((e) => e.id === enrollmentId);
      if (!target) return;
      const patient = activeData.patients.find((p) => p.id === target.patientId);
      const shortCode = activeData.tenantCode.replace(/^EHMP-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';
      const attending = activeStaff?.name ?? 'Obstetrician on Duty';
      const baseFee = outcome.mode === 'Caesarean Section' ? DELIVERY_CS_FEE_USD : DELIVERY_SVD_FEE_USD;
      const fee = scalePrice(baseFee, activeData.currency);

      updateActiveTenant((current) => {
        const invResult = patient
          ? appendOrCreateInvoice(
              current,
              patient,
              [createInvoiceItem('Maternity', `Delivery Package — ${outcome.mode} (${target.ancNumber})`, 1, fee, target.id)],
              shortCode
            )
          : { invoices: current.invoices, nextOrderSequence: current.nextOrderSequence };

        return {
          ...current,
          ancEnrollments: (current.ancEnrollments ?? []).map((enr) =>
            enr.id === enrollmentId
              ? {
                  ...enr,
                  status: 'delivered',
                  deliveryOutcome: { ...outcome, attendingClinician: attending },
                }
              : enr
          ),
          invoices: invResult.invoices,
          nextOrderSequence: invResult.nextOrderSequence,
          auditLogs: appendAudit(
            current,
            'antenatal',
            'Recorded delivery outcome',
            target.ancNumber,
            `${outcome.mode} · ${outcome.babyGender}, ${outcome.birthWeightKg} kg, APGAR ${outcome.apgarScore}. Package billed.`
          ),
        };
      });
      notify('success', 'Delivery recorded & billed', `${outcome.mode} logged on ${target.ancNumber} and posted to invoice.`);
    },
    [activeData, activeStaff, appendAudit, notify, updateActiveTenant]
  );

  // --- Wave 3: Radiology & Medical Imaging ---
  const orderRadiologyStudy = useCallback(
    (input: {
      patientId: string;
      studyCode: string;
      clinicalIndication: string;
      priority: VisitPriority;
    }): RadiologyOrder | null => {
      if (!activeData) return null;
      const patient = activeData.patients.find((p) => p.id === input.patientId);
      const catalogItem = RADIOLOGY_CATALOG.find((c) => c.code === input.studyCode);
      if (!patient || !catalogItem) return null;

      const doctor = activeStaff?.role === 'doctor'
        ? activeStaff
        : activeData.staff.find((s) => s.role === 'doctor') ?? activeData.staff[0];
      const shortCode = activeData.tenantCode.replace(/^EHMP-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';
      const scaledPrice = scalePrice(catalogItem.price, activeData.currency);
      const order: RadiologyOrder = {
        id: generateId('rad').toLowerCase(),
        studyNumber: `RAD-${shortCode}-${String(activeData.nextOrderSequence + 45).padStart(4, '0')}`,
        patientId: patient.id,
        orderedByDoctorId: doctor.id,
        orderedByDoctorName: doctor.name,
        orderedAt: new Date().toISOString(),
        modality: catalogItem.modality,
        studyName: catalogItem.name,
        bodyRegion: catalogItem.bodyRegion,
        clinicalIndication: input.clinicalIndication.trim() || 'Diagnostic imaging requested',
        priority: input.priority,
        price: scaledPrice,
        status: 'ordered',
      };

      updateActiveTenant((current) => {
        const invResult = appendOrCreateInvoice(
          { ...current, nextOrderSequence: current.nextOrderSequence + 1 },
          patient,
          [createInvoiceItem('Radiology', `${catalogItem.name} (${catalogItem.modality})`, 1, scaledPrice, order.id)],
          shortCode
        );
        return {
          ...current,
          nextOrderSequence: invResult.nextOrderSequence,
          radiologyOrders: [order, ...(current.radiologyOrders ?? [])],
          invoices: invResult.invoices,
          auditLogs: appendAudit(
            current,
            'radiology',
            'Ordered imaging study',
            order.studyNumber,
            `${catalogItem.name} (${catalogItem.modality}) for ${patient.firstName} ${patient.lastName} — ${input.priority}.`
          ),
        };
      });
      notify('success', 'Imaging study ordered', `${order.studyNumber} queued in Radiology and billed to invoice.`);
      return order;
    },
    [activeData, activeStaff, appendAudit, notify, updateActiveTenant]
  );

  const updateRadiologyStatus = useCallback(
    (orderId: string, status: RadiologyOrderStatus) => {
      const nowIso = new Date().toISOString();
      updateActiveTenant((current) => {
        const ord = (current.radiologyOrders ?? []).find((r) => r.id === orderId);
        return {
          ...current,
          radiologyOrders: (current.radiologyOrders ?? []).map((r) =>
            r.id === orderId
              ? {
                  ...r,
                  status,
                  startedAt: status === 'imaging_in_progress' || status === 'reported' ? r.startedAt ?? nowIso : r.startedAt,
                }
              : r
          ),
          auditLogs: appendAudit(
            current,
            'radiology',
            'Updated imaging status',
            ord?.studyNumber ?? orderId,
            `Moved ${ord?.studyName ?? 'study'} to ${status.replace(/_/g, ' ')}.`
          ),
        };
      });
      notify('info', 'Imaging status updated', `Study moved to ${status.replace(/_/g, ' ')}.`);
    },
    [appendAudit, notify, updateActiveTenant]
  );

  const submitRadiologyReport = useCallback(
    (orderId: string, report: { findings: string; impression: string }) => {
      const radiologist = activeStaff?.name ?? 'Consultant Radiologist';
      const nowIso = new Date().toISOString();
      updateActiveTenant((current) => {
        const ord = (current.radiologyOrders ?? []).find((r) => r.id === orderId);
        return {
          ...current,
          radiologyOrders: (current.radiologyOrders ?? []).map((r) =>
            r.id === orderId
              ? {
                  ...r,
                  status: 'reported',
                  startedAt: r.startedAt ?? nowIso,
                  reportedAt: nowIso,
                  findings: report.findings.trim(),
                  impression: report.impression.trim(),
                  radiologistName: radiologist,
                }
              : r
          ),
          auditLogs: appendAudit(
            current,
            'radiology',
            'Signed radiology report',
            ord?.studyNumber ?? orderId,
            `Reported by ${radiologist}. Impression: ${report.impression.trim().slice(0, 120)}`
          ),
        };
      });
      notify('success', 'Radiology report signed', `Final findings published by ${radiologist}.`);
    },
    [activeStaff, appendAudit, notify, updateActiveTenant]
  );

  // --- Wave 3: Surgical Theater & Procedure Scheduling ---
  const scheduleSurgery = useCallback(
    (input: {
      patientId: string;
      suite: OperatingSuite;
      procedureName: string;
      leadSurgeonId: string;
      anesthetistName: string;
      anesthesiaType: AnesthesiaType;
      scheduledDate: string;
      scheduledTime: string;
      estimatedDurationMins: number;
      fee: number;
      notes?: string;
    }): SurgerySchedule | null => {
      if (!activeData) return null;
      const patient = activeData.patients.find((p) => p.id === input.patientId);
      const surgeon = activeData.staff.find((s) => s.id === input.leadSurgeonId) ?? activeData.staff.find((s) => s.role === 'doctor') ?? activeData.staff[0];
      if (!patient || !surgeon) return null;

      const shortCode = activeData.tenantCode.replace(/^EHMP-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';
      const caseNum = `OR-${shortCode}-${String(activeData.nextOrderSequence + 85).padStart(4, '0')}`;
      const surgery: SurgerySchedule = {
        id: generateId('or').toLowerCase(),
        caseNumber: caseNum,
        patientId: patient.id,
        suite: input.suite,
        procedureName: input.procedureName.trim(),
        leadSurgeonId: surgeon.id,
        leadSurgeonName: surgeon.name,
        anesthetistName: input.anesthetistName.trim(),
        anesthesiaType: input.anesthesiaType,
        scheduledDate: input.scheduledDate,
        scheduledTime: input.scheduledTime,
        estimatedDurationMins: Math.max(15, Number(input.estimatedDurationMins) || 60),
        fee: Math.max(0, Number(input.fee) || 0),
        status: 'scheduled',
        checklist: {
          consentSigned: false,
          fastingConfirmed: false,
          labCrossmatchReady: false,
        },
        notes: input.notes?.trim() || undefined,
        createdAt: new Date().toISOString(),
      };

      updateActiveTenant((current) => {
        const invResult = surgery.fee > 0
          ? appendOrCreateInvoice(
              { ...current, nextOrderSequence: current.nextOrderSequence + 1 },
              patient,
              [createInvoiceItem('Surgical', `${surgery.procedureName} — ${surgery.suite} (${surgery.caseNumber})`, 1, surgery.fee, surgery.id)],
              shortCode
            )
          : { invoices: current.invoices, nextOrderSequence: current.nextOrderSequence + 1 };

        return {
          ...current,
          nextOrderSequence: invResult.nextOrderSequence,
          surgeries: [surgery, ...(current.surgeries ?? [])],
          invoices: invResult.invoices,
          auditLogs: appendAudit(
            current,
            'theater',
            'Scheduled surgical case',
            surgery.caseNumber,
            `${surgery.procedureName} in ${surgery.suite} on ${surgery.scheduledDate} ${surgery.scheduledTime} (${surgeon.name}).`
          ),
        };
      });
      notify('success', 'Surgery booked & billed', `${surgery.caseNumber} scheduled in ${surgery.suite}.`);
      return surgery;
    },
    [activeData, appendAudit, notify, updateActiveTenant]
  );

  const updateSurgeryChecklist = useCallback(
    (surgeryId: string, updates: Partial<PreOpChecklist>) => {
      updateActiveTenant((current) => {
        const target = (current.surgeries ?? []).find((s) => s.id === surgeryId);
        return {
          ...current,
          surgeries: (current.surgeries ?? []).map((s) =>
            s.id === surgeryId ? { ...s, checklist: { ...s.checklist, ...updates } } : s
          ),
          auditLogs: appendAudit(
            current,
            'theater',
            'Updated pre-op checklist',
            target?.caseNumber ?? surgeryId,
            `Pre-op safety verification updated (${Object.keys(updates).join(', ')}).`
          ),
        };
      });
    },
    [appendAudit, updateActiveTenant]
  );

  const updateSurgeryStatus = useCallback(
    (surgeryId: string, status: SurgeryStatus) => {
      updateActiveTenant((current) => {
        const target = (current.surgeries ?? []).find((s) => s.id === surgeryId);
        return {
          ...current,
          surgeries: (current.surgeries ?? []).map((s) =>
            s.id === surgeryId ? { ...s, status } : s
          ),
          auditLogs: appendAudit(
            current,
            'theater',
            'Updated surgery status',
            target?.caseNumber ?? surgeryId,
            `Moved ${target?.procedureName ?? 'case'} to ${status.replace(/_/g, ' ')}.`
          ),
        };
      });
      notify('info', 'Theater status updated', `Case moved to ${status.replace(/_/g, ' ')}.`);
    },
    [appendAudit, notify, updateActiveTenant]
  );

  const openPatientProfile = useCallback((patientId: string, initialTab?: string) => {
    setActivePatientProfileId(patientId);
    setActivePatientProfileTab(initialTab ?? null);
    setActivePage('patient_profile');
  }, []);

  const closePatientProfile = useCallback(() => {
    setActivePatientProfileId(null);
    setActivePatientProfileTab(null);
    setActivePage('patients');
  }, []);

  const openPatientEhr = useCallback(
    (patientId: string, initialTab?: string) => {
      openPatientProfile(patientId, initialTab);
    },
    [openPatientProfile]
  );

  const clearPreselectedEhrPatient = useCallback(() => {
    setPreselectedEhrPatientId(null);
  }, []);

  const sendPatientToNurse = useCallback(
    (
      patientId: string,
      reason?: string,
      appointmentId?: string
    ): { ok: boolean; appointmentId?: string } => {
      if (!activeData) return { ok: false };
      if (activeRole === 'lab_scientist') {
        notify('error', 'Observe-Only Mode', 'Lab Scientists cannot queue patients to nursing.');
        return { ok: false };
      }
      const patient = activeData.patients.find((p) => p.id === patientId);
      if (!patient) return { ok: false };

      const nowIso = new Date().toISOString();
      const today = nowIso.slice(0, 10);
      const timeNow = new Date().toTimeString().slice(0, 5);
      const onDutyDoctor =
        activeData.staff.find((s) => s.role === 'doctor' && s.status === 'active') ??
        activeData.staff.find((s) => s.role === 'doctor') ??
        activeData.staff[0];

      const existingApt = appointmentId
        ? activeData.appointments.find((a) => a.id === appointmentId)
        : activeData.appointments.find(
            (a) =>
              a.patientId === patientId &&
              (a.status === 'scheduled' || a.status === 'checked_in')
          );

      let targetAptId = existingApt?.id;

      updateActiveTenant((current) => {
        if (existingApt) {
          return {
            ...current,
            appointments: current.appointments.map((apt) =>
              apt.id === existingApt.id
                ? {
                    ...apt,
                    status: 'queued_for_nurse' as const,
                    checkedInAt: apt.checkedInAt ?? nowIso,
                    reasonForVisit: reason?.trim() || apt.reasonForVisit,
                  }
                : apt
            ),
            auditLogs: appendAudit(
              current,
              'patient',
              'Sent patient to Nurse Triage Queue',
              patient.mrn,
              `${patient.firstName} ${patient.lastName} queued for nursing triage (${existingApt.queueNumber}).`
            ),
          };
        }

        const qNum = `Q-${String(current.nextQueueSequence).padStart(3, '0')}`;
        const newApt: HospitalAppointment = {
          id: generateId('apt').toLowerCase(),
          queueNumber: qNum,
          patientId,
          doctorId: onDutyDoctor?.id ?? activeStaff?.id ?? 'unassigned',
          department: 'Nursing Triage',
          visitType: 'Outpatient Consultation',
          scheduledDate: today,
          scheduledTime: timeNow,
          priority: 'normal',
          status: 'queued_for_nurse',
          reasonForVisit: reason?.trim() || 'Sent to Nurse Triage for vitals & assessment',
          checkedInAt: nowIso,
        };
        targetAptId = newApt.id;

        return {
          ...current,
          nextQueueSequence: current.nextQueueSequence + 1,
          appointments: [newApt, ...current.appointments],
          auditLogs: appendAudit(
            current,
            'patient',
            'Sent patient to Nurse Triage Queue',
            patient.mrn,
            `${patient.firstName} ${patient.lastName} added to Nurse Queue (${qNum}).`
          ),
        };
      });

      notify('success', 'Sent to Nurse Queue', `${patient.firstName} ${patient.lastName} is now queued for Nursing Triage.`);
      return { ok: true, appointmentId: targetAptId };
    },
    [activeData, activeRole, activeStaff, appendAudit, notify, updateActiveTenant]
  );

  const requestPatientServices = useCallback(
    (input: {
      patientId: string;
      serviceIds: string[];
      notes?: string;
    }): { ok: boolean; serviceRequestId?: string; invoiceId?: string; appointmentId?: string; error?: string } => {
      if (!activeData) return { ok: false, error: 'Hospital workspace not initialized.' };
      if (activeRole === 'lab_scientist') {
        return { ok: false, error: 'Lab Scientists are in Observe-Only Mode for service requests.' };
      }
      const patient = activeData.patients.find((p) => p.id === input.patientId);
      if (!patient) return { ok: false, error: 'Patient not found.' };
      const selectedServices = (activeData.services ?? []).filter((s) =>
        input.serviceIds.includes(s.id)
      );
      if (selectedServices.length === 0) {
        return { ok: false, error: 'Select at least one service from the catalog.' };
      }

      const categoryMap: Record<HospitalServiceItem['category'], InvoiceLineItem['category']> = {
        Consultation: 'Consultation',
        'Nursing & Procedures': 'Procedure',
        Laboratory: 'Laboratory',
        Radiology: 'Radiology',
        Emergency: 'Triage',
        'Antenatal & Surgery': 'Maternity',
      };

      const shortCode = activeData.tenantCode.replace(/^EHMP-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';
      const nowIso = new Date().toISOString();
      const today = nowIso.slice(0, 10);
      const timeNow = new Date().toTimeString().slice(0, 5);
      const reqId = generateId('sreq').toLowerCase();
      const actor = activeStaff?.name ?? 'Hospital Staff';
      const totalNgn = selectedServices.reduce((sum, s) => sum + s.priceNgn, 0);

      const lineItems = selectedServices.map((svc) =>
        createInvoiceItem(categoryMap[svc.category] ?? 'Other', svc.name, 1, svc.priceNgn, reqId)
      );

      let linkedInvoiceId: string | undefined;
      let targetAptId: string | undefined;

      const onDutyDoctor =
        activeData.staff.find((s) => s.role === 'doctor' && s.status === 'active') ??
        activeData.staff.find((s) => s.role === 'doctor') ??
        activeData.staff[0];

      updateActiveTenant((current) => {
        const invResult = appendOrCreateInvoice(current, patient, lineItems, shortCode);
        const matchedInv = invResult.invoices.find((inv) =>
          inv.items.some((it) => it.referenceId === reqId)
        );
        linkedInvoiceId = matchedInv?.id;

        const existingOpenApt = current.appointments.find(
          (a) =>
            a.patientId === patient.id &&
            (a.status === 'scheduled' || a.status === 'checked_in' || a.status === 'queued_for_nurse')
        );

        let nextAppointments = current.appointments;
        let nextQueueSeq = current.nextQueueSequence;

        if (existingOpenApt) {
          targetAptId = existingOpenApt.id;
          nextAppointments = current.appointments.map((apt) =>
            apt.id === existingOpenApt.id
              ? {
                  ...apt,
                  status: 'queued_for_nurse' as const,
                  checkedInAt: apt.checkedInAt ?? nowIso,
                  reasonForVisit: selectedServices.map((s) => s.name).join(', '),
                }
              : apt
          );
        } else {
          const qNum = `Q-${String(current.nextQueueSequence).padStart(3, '0')}`;
          const newApt: HospitalAppointment = {
            id: generateId('apt').toLowerCase(),
            queueNumber: qNum,
            patientId: patient.id,
            doctorId: onDutyDoctor?.id ?? activeStaff?.id ?? 'unassigned',
            department: 'Nursing Triage',
            visitType: selectedServices.some((s) => s.category === 'Emergency')
              ? 'Emergency'
              : 'Outpatient Consultation',
            scheduledDate: today,
            scheduledTime: timeNow,
            priority: selectedServices.some((s) => s.category === 'Emergency') ? 'emergency' : 'normal',
            status: 'queued_for_nurse',
            reasonForVisit: selectedServices.map((s) => s.name).join(', '),
            checkedInAt: nowIso,
          };
          targetAptId = newApt.id;
          nextQueueSeq = current.nextQueueSequence + 1;
          nextAppointments = [newApt, ...current.appointments];
        }

        const record: ServiceRequestRecord = {
          id: reqId,
          patientId: patient.id,
          serviceIds: selectedServices.map((s) => s.id),
          serviceNames: selectedServices.map((s) => s.name),
          totalNgn,
          status: 'queued_for_nurse',
          requestedAt: nowIso,
          requestedBy: actor,
          requestedByRole: activeRole,
          invoiceId: linkedInvoiceId,
          appointmentId: targetAptId,
          notes: input.notes?.trim() || undefined,
        };

        return {
          ...current,
          nextOrderSequence: invResult.nextOrderSequence,
          nextQueueSequence: nextQueueSeq,
          invoices: invResult.invoices,
          appointments: nextAppointments,
          serviceRequests: [record, ...(current.serviceRequests ?? [])],
          auditLogs: appendAudit(
            current,
            'billing',
            'Requested services & queued to Nurse',
            patient.mrn,
            `Requested ${selectedServices.map((s) => s.name).join(', ')} (₦${totalNgn.toLocaleString()}). Sent to Nurse Triage Queue.`
          ),
        };
      });

      notify(
        'success',
        'Services requested & queued',
        `Added ${selectedServices.length} service(s) to bill and sent ${patient.firstName} to Nurse Triage Queue.`
      );
      return { ok: true, serviceRequestId: reqId, invoiceId: linkedInvoiceId, appointmentId: targetAptId };
    },
    [activeData, activeRole, activeStaff, appendAudit, notify, updateActiveTenant]
  );

  const recordPatientConsumable = useCallback(
    (input: {
      patientId: string;
      medicationId: string;
      quantity: number;
      notes?: string;
      source?: PatientConsumableUsage['source'];
      emergencyCaseId?: string;
    }): { ok: boolean; error?: string } => {
      if (!activeData) return { ok: false, error: 'Hospital workspace not initialized.' };
      if (activeRole === 'lab_scientist') {
        return { ok: false, error: 'Lab Scientists are in Observe-Only Mode for consumables.' };
      }
      const patient = activeData.patients.find((p) => p.id === input.patientId);
      if (!patient) return { ok: false, error: 'Patient not found.' };
      const med = activeData.medications.find((m) => m.id === input.medicationId);
      if (!med) return { ok: false, error: 'Inventory item not found.' };
      const qty = Math.floor(Number(input.quantity) || 0);
      if (qty <= 0) return { ok: false, error: 'Quantity must be at least 1.' };
      if (med.stockQuantity < qty) {
        return {
          ok: false,
          error: `Insufficient stock for ${med.name} (${med.stockQuantity} in stock, ${qty} requested).`,
        };
      }

      const shortCode = activeData.tenantCode.replace(/^EHMP-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';
      const nowIso = new Date().toISOString();
      const actor = activeStaff?.name ?? 'Staff';
      const total = qty * med.unitPrice;
      const usageId = generateId('conu').toLowerCase();

      const lineItem = createInvoiceItem(
        'Procedure',
        `Consumable Used: ${med.name} ${med.strength} × ${qty}`,
        qty,
        med.unitPrice,
        usageId
      );

      updateActiveTenant((current) => {
        const invResult = appendOrCreateInvoice(current, patient, [lineItem], shortCode);
        const matchedInv = invResult.invoices.find((inv) =>
          inv.items.some((it) => it.referenceId === usageId)
        );
        const usage: PatientConsumableUsage = {
          id: usageId,
          patientId: patient.id,
          medicationId: med.id,
          sku: med.sku,
          name: `${med.name} ${med.strength}`,
          dosageForm: med.dosageForm,
          unitPrice: med.unitPrice,
          quantity: qty,
          total,
          usedAt: nowIso,
          recordedBy: actor,
          recordedByRole: activeRole,
          source: input.source ?? 'patient_profile',
          emergencyCaseId: input.emergencyCaseId,
          invoiceId: matchedInv?.id,
          notes: input.notes?.trim() || undefined,
        };

        const nextEmergencyCases = input.emergencyCaseId
          ? (current.emergencyCases ?? []).map((ec) =>
              ec.id === input.emergencyCaseId
                ? {
                    ...ec,
                    consumablesUsed: [
                      ...ec.consumablesUsed,
                      {
                        medicationId: med.id,
                        sku: med.sku,
                        name: `${med.name} ${med.strength}`,
                        quantity: qty,
                        unitPrice: med.unitPrice,
                        total,
                        recordedAt: nowIso,
                        recordedBy: actor,
                      },
                    ],
                    totalCostNgn: ec.totalCostNgn + total,
                    invoiceId: ec.invoiceId || matchedInv?.id,
                  }
                : ec
            )
          : current.emergencyCases ?? [];

        return {
          ...current,
          nextOrderSequence: invResult.nextOrderSequence,
          medications: current.medications.map((m) =>
            m.id === med.id ? { ...m, stockQuantity: Math.max(0, m.stockQuantity - qty) } : m
          ),
          invoices: invResult.invoices,
          consumableUsages: [usage, ...(current.consumableUsages ?? [])],
          emergencyCases: nextEmergencyCases,
          auditLogs: appendAudit(
            current,
            input.source === 'emergency' ? 'emergency' : 'pharmacy',
            'Recorded consumable used',
            patient.mrn,
            `Used ${qty} × ${med.name} ${med.strength} (₦${total.toLocaleString()}) on ${patient.firstName} ${patient.lastName}. Stock deducted.`
          ),
        };
      });

      notify(
        'success',
        'Consumable recorded & billed',
        `Deducted ${qty} × ${med.name} from inventory and added ₦${total.toLocaleString()} to patient bill.`
      );
      return { ok: true };
    },
    [activeData, activeRole, activeStaff, appendAudit, notify, updateActiveTenant]
  );

  const createPatientLabTest = useCallback(
    (input: {
      patientId: string;
      testName: string;
      testCode?: string;
      department?: LabTestCatalogItem['department'];
      priceNgn?: number;
      unit?: string;
      referenceRange?: string;
      resultValue?: string;
      flag?: LabFlag;
      scientistNotes?: string;
      priority?: VisitPriority;
    }): { ok: boolean; orderId?: string; error?: string } => {
      if (!activeData) return { ok: false, error: 'Hospital workspace not initialized.' };
      if (!['lab_scientist', 'doctor', 'hospital_admin'].includes(activeRole)) {
        return { ok: false, error: 'Only Lab Scientists, Doctors, or Admins can log lab tests.' };
      }
      const patient = activeData.patients.find((p) => p.id === input.patientId);
      if (!patient) return { ok: false, error: 'Patient not found.' };
      if (!input.testName.trim()) return { ok: false, error: 'Enter the lab test name.' };

      const shortCode = activeData.tenantCode.replace(/^EHMP-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';
      const nowIso = new Date().toISOString();
      const orderId = generateId('lab').toLowerCase();
      const actor = activeStaff?.name ?? 'Lab Scientist';
      const price = Math.max(0, Math.round(Number(input.priceNgn) || 0));
      const hasResult = Boolean(input.resultValue && input.resultValue.trim().length > 0);

      const newOrder: LabTestOrder = {
        id: orderId,
        orderNumber: `LAB-${shortCode}-${String(activeData.nextOrderSequence + 1).padStart(4, '0')}`,
        patientId: patient.id,
        orderedByDoctorId: activeStaff?.id ?? 'lab-entry',
        orderedByDoctorName: actor,
        orderedAt: nowIso,
        testCode: (input.testCode || input.testName.slice(0, 4)).trim().toUpperCase(),
        testName: input.testName.trim(),
        department: input.department || 'Haematology',
        priority: input.priority || 'normal',
        price,
        status: hasResult ? 'completed' : 'pending_sample',
        sampleCollectedAt: hasResult ? nowIso : undefined,
        completedAt: hasResult ? nowIso : undefined,
        resultValue: hasResult ? input.resultValue?.trim() : undefined,
        unit: input.unit?.trim() || 'result',
        referenceRange: input.referenceRange?.trim() || 'Standard Ref',
        flag: hasResult ? input.flag || 'normal' : undefined,
        scientistNotes: input.scientistNotes?.trim() || undefined,
        verifiedBy: hasResult ? actor : undefined,
      };

      updateActiveTenant((current) => {
        const invResult =
          price > 0
            ? appendOrCreateInvoice(
                current,
                patient,
                [createInvoiceItem('Laboratory', `${newOrder.testName} (${newOrder.testCode})`, 1, price, orderId)],
                shortCode
              )
            : { invoices: current.invoices, nextOrderSequence: current.nextOrderSequence };

        return {
          ...current,
          nextOrderSequence: Math.max(current.nextOrderSequence + 1, invResult.nextOrderSequence),
          labOrders: [newOrder, ...current.labOrders],
          invoices: invResult.invoices,
          auditLogs: appendAudit(
            current,
            'lab',
            hasResult ? 'Logged completed lab test' : 'Ordered lab test',
            newOrder.orderNumber,
            `${newOrder.testName}${hasResult ? `: ${newOrder.resultValue} (${newOrder.flag?.toUpperCase()})` : ''} for ${patient.firstName} ${patient.lastName} (${patient.mrn}).`,
            newOrder.flag === 'critical' ? 'critical' : 'info'
          ),
        };
      });

      notify(
        'success',
        hasResult ? 'Lab test logged & verified' : 'Lab test added',
        `${newOrder.testName} recorded on ${patient.firstName} ${patient.lastName}'s profile.`
      );
      return { ok: true, orderId };
    },
    [activeData, activeRole, activeStaff, appendAudit, notify, updateActiveTenant]
  );

  const logEmergencyCase = useCallback(
    (input: {
      existingPatientId?: string;
      newPatient?: {
        firstName: string;
        lastName: string;
        gender: HospitalPatient['gender'];
        phone: string;
        bloodGroup: BloodGroup;
      };
      triageLevel: EmergencyTriageLevel;
      presentingComplaint: string;
      actionsTaken: string;
      consumables: Array<{ medicationId: string; quantity: number }>;
    }): { ok: boolean; caseId?: string; patientId?: string; error?: string } => {
      if (!activeData) return { ok: false, error: 'Hospital workspace not initialized.' };
      if (!['hospital_admin', 'doctor', 'nurse', 'receptionist_cashier'].includes(activeRole)) {
        return { ok: false, error: 'Your role cannot log emergency cases.' };
      }
      if (!input.presentingComplaint.trim()) {
        return { ok: false, error: 'Enter the presenting emergency complaint.' };
      }

      const resolvedConsumables: EmergencyConsumableLine[] = [];
      const nowIso = new Date().toISOString();
      const actor = activeStaff?.name ?? 'Emergency Staff';

      for (const req of input.consumables) {
        const med = activeData.medications.find((m) => m.id === req.medicationId);
        if (!med) return { ok: false, error: 'Selected emergency item is missing from inventory.' };
        const qty = Math.floor(Number(req.quantity) || 0);
        if (qty <= 0) return { ok: false, error: `Invalid quantity for ${med.name}.` };
        if (med.stockQuantity < qty) {
          return {
            ok: false,
            error: `Insufficient stock for ${med.name} (${med.stockQuantity} in stock, ${qty} requested).`,
          };
        }
        resolvedConsumables.push({
          medicationId: med.id,
          sku: med.sku,
          name: `${med.name} ${med.strength}`,
          quantity: qty,
          unitPrice: med.unitPrice,
          total: qty * med.unitPrice,
          recordedAt: nowIso,
          recordedBy: actor,
        });
      }

      let targetPatient = input.existingPatientId
        ? activeData.patients.find((p) => p.id === input.existingPatientId)
        : undefined;
      let createdPatient: HospitalPatient | null = null;
      const shortCode = activeData.tenantCode.replace(/^EHMP-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';

      if (!targetPatient) {
        if (!input.newPatient || !input.newPatient.firstName.trim() || !input.newPatient.lastName.trim()) {
          return { ok: false, error: 'Select an existing patient or enter a new patient name.' };
        }
        createdPatient = {
          id: generateId('pat').toLowerCase(),
          mrn: `MRN-${shortCode}-${String(activeData.nextMrnSequence).padStart(4, '0')}`,
          firstName: input.newPatient.firstName.trim(),
          lastName: input.newPatient.lastName.trim(),
          gender: input.newPatient.gender,
          dateOfBirth: '1990-01-01',
          phone: input.newPatient.phone.trim() || 'Emergency Walk-In',
          email: '',
          address: 'Emergency Unit',
          nextOfKinName: 'Pending Emergency Contact',
          nextOfKinPhone: input.newPatient.phone.trim() || 'Pending',
          bloodGroup: input.newPatient.bloodGroup,
          genotype: 'AA',
          allergies: [],
          chronicConditions: [],
          insuranceProvider: 'Self-Pay',
          admissionStatus: 'outpatient',
          registeredAt: nowIso,
          vitalsHistory: [],
        };
        targetPatient = createdPatient;
      }

      const caseId = generateId('emg').toLowerCase();
      const caseNumber = `EMG-${shortCode}-${String(activeData.nextOrderSequence + 1).padStart(4, '0')}`;
      const emgFeeService = (activeData.services ?? []).find((s) => s.category === 'Emergency' && s.active);
      const emgBaseFee = emgFeeService?.priceNgn ?? 10000;
      const consumablesTotal = resolvedConsumables.reduce((s, c) => s + c.total, 0);
      const totalCostNgn = emgBaseFee + consumablesTotal;

      const billingItems: InvoiceLineItem[] = [
        createInvoiceItem(
          'Triage',
          `${emgFeeService?.name ?? 'Emergency Triage & Stabilization'} (${input.triageLevel}) — ${caseNumber}`,
          1,
          emgBaseFee,
          caseId
        ),
        ...resolvedConsumables.map((c) =>
          createInvoiceItem('Procedure', `Emergency Item: ${c.name} × ${c.quantity}`, c.quantity, c.unitPrice, caseId)
        ),
      ];

      const onDutyDoctor =
        activeData.staff.find((s) => s.role === 'doctor' && s.status === 'active') ??
        activeData.staff.find((s) => s.role === 'doctor') ??
        activeData.staff[0];

      const qNum = `EM-${String(activeData.nextQueueSequence).padStart(3, '0')}`;
      const emergencyApt: HospitalAppointment = {
        id: generateId('apt').toLowerCase(),
        queueNumber: qNum,
        patientId: targetPatient.id,
        doctorId: onDutyDoctor?.id ?? activeStaff?.id ?? 'emergency',
        department: 'Emergency',
        visitType: 'Emergency',
        scheduledDate: nowIso.slice(0, 10),
        scheduledTime: new Date().toTimeString().slice(0, 5),
        priority: 'emergency',
        status: 'in_consultation',
        reasonForVisit: input.presentingComplaint.trim(),
        checkedInAt: nowIso,
        triagedAt: nowIso,
        consultStartedAt: nowIso,
      };

      const finalPatient = targetPatient;
      updateActiveTenant((current) => {
        const invResult = appendOrCreateInvoice(current, finalPatient, billingItems, shortCode);
        const matchedInv = invResult.invoices.find((inv) =>
          inv.items.some((it) => it.referenceId === caseId)
        );
        const newCase: EmergencyCaseRecord = {
          id: caseId,
          caseNumber,
          patientId: finalPatient.id,
          triageLevel: input.triageLevel,
          presentingComplaint: input.presentingComplaint.trim(),
          actionsTaken: input.actionsTaken.trim() || 'Initial emergency stabilization initiated.',
          status: 'active',
          loggedAt: nowIso,
          loggedBy: actor,
          loggedByRole: activeRole,
          consumablesUsed: resolvedConsumables,
          totalCostNgn,
          invoiceId: matchedInv?.id,
          appointmentId: emergencyApt.id,
        };

        const usageEntries: PatientConsumableUsage[] = resolvedConsumables.map((c) => {
          const medRef = current.medications.find((m) => m.id === c.medicationId);
          return {
            id: generateId('conu').toLowerCase(),
            patientId: finalPatient.id,
            medicationId: c.medicationId,
            sku: c.sku,
            name: c.name,
            dosageForm: medRef?.dosageForm ?? 'Consumable',
            unitPrice: c.unitPrice,
            quantity: c.quantity,
            total: c.total,
            usedAt: nowIso,
            recordedBy: actor,
            recordedByRole: activeRole,
            source: 'emergency',
            emergencyCaseId: caseId,
            invoiceId: matchedInv?.id,
            notes: `Emergency ${caseNumber} (${input.triageLevel})`,
          };
        });

        const nextMeds = current.medications.map((med) => {
          const usedQty = resolvedConsumables
            .filter((c) => c.medicationId === med.id)
            .reduce((s, c) => s + c.quantity, 0);
          return usedQty > 0 ? { ...med, stockQuantity: Math.max(0, med.stockQuantity - usedQty) } : med;
        });

        return {
          ...current,
          nextMrnSequence: createdPatient ? current.nextMrnSequence + 1 : current.nextMrnSequence,
          nextQueueSequence: current.nextQueueSequence + 1,
          nextOrderSequence: Math.max(current.nextOrderSequence + 2, invResult.nextOrderSequence),
          patients: createdPatient ? [createdPatient, ...current.patients] : current.patients,
          medications: nextMeds,
          appointments: [emergencyApt, ...current.appointments],
          invoices: invResult.invoices,
          consumableUsages: [...usageEntries, ...(current.consumableUsages ?? [])],
          emergencyCases: [newCase, ...(current.emergencyCases ?? [])],
          auditLogs: appendAudit(
            current,
            'emergency',
            `Logged Triage ${input.triageLevel} emergency case`,
            caseNumber,
            `${finalPatient.firstName} ${finalPatient.lastName} (${finalPatient.mrn}): ${input.presentingComplaint.trim()}. ${resolvedConsumables.length} emergency item(s) billed (Total ₦${totalCostNgn.toLocaleString()}).`,
            'critical'
          ),
        };
      });

      notify(
        'warning',
        `Emergency ${caseNumber} logged`,
        `Billed ₦${totalCostNgn.toLocaleString()} and deducted ${resolvedConsumables.length} inventory item(s).`
      );
      return { ok: true, caseId, patientId: finalPatient.id };
    },
    [activeData, activeRole, activeStaff, appendAudit, notify, updateActiveTenant]
  );

  const updateEmergencyCaseStatus = useCallback(
    (caseId: string, status: EmergencyCaseRecord['status'], actionsTaken?: string) => {
      updateActiveTenant((current) => {
        const target = (current.emergencyCases ?? []).find((c) => c.id === caseId);
        return {
          ...current,
          emergencyCases: (current.emergencyCases ?? []).map((c) =>
            c.id === caseId
              ? {
                  ...c,
                  status,
                  actionsTaken: actionsTaken?.trim() ? actionsTaken.trim() : c.actionsTaken,
                }
              : c
          ),
          auditLogs: appendAudit(
            current,
            'emergency',
            'Updated emergency case status',
            target?.caseNumber ?? caseId,
            `Status moved to ${status}.`
          ),
        };
      });
      notify('info', 'Emergency case updated', `Marked case as ${status}.`);
    },
    [appendAudit, notify, updateActiveTenant]
  );

  // --- Wave 4: Blood Bank & Crossmatch ---
  const logBloodUnit = useCallback(
    (input: {
      bloodGroup: BloodGroup;
      component: BloodBankUnit['component'];
      volumeMl: number;
      expiryDate: string;
      notes?: string;
    }): BloodBankUnit | null => {
      if (!activeData) return null;
      const shortCode = activeData.tenantCode.replace(/^EHMP-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';
      const seq = 1047 + (activeData.bloodBankUnits?.length ?? 0);
      const unit: BloodBankUnit = {
        id: generateId('bb').toLowerCase(),
        bagCode: `BB-${shortCode}-${seq}`,
        bloodGroup: input.bloodGroup,
        component: input.component,
        volumeMl: Math.max(100, Math.round(input.volumeMl)),
        collectedDate: new Date().toISOString().slice(0, 10),
        expiryDate: input.expiryDate,
        status: 'screened_ready',
        notes: input.notes?.trim() || 'Screened negative — cleared for transfusion.',
      };
      updateActiveTenant((current) => ({
        ...current,
        bloodBankUnits: [unit, ...(current.bloodBankUnits ?? [])],
        auditLogs: appendAudit(
          current,
          'blood_bank',
          'Logged blood bank unit',
          unit.bagCode,
          `Added ${unit.bloodGroup} ${unit.component} (${unit.volumeMl} mL), expires ${unit.expiryDate}.`
        ),
      }));
      notify('success', 'Blood unit logged', `${unit.bagCode} (${unit.bloodGroup}) added to inventory.`);
      return unit;
    },
    [activeData, appendAudit, notify, updateActiveTenant]
  );

  const reserveBloodUnit = useCallback(
    (unitId: string, patientId: string) => {
      updateActiveTenant((current) => {
        const unit = (current.bloodBankUnits ?? []).find((u) => u.id === unitId);
        const patient = current.patients.find((p) => p.id === patientId);
        if (!unit || !patient) return current;
        return {
          ...current,
          bloodBankUnits: (current.bloodBankUnits ?? []).map((u) =>
            u.id === unitId
              ? { ...u, status: 'reserved', reservedForPatientId: patientId, reservedAt: new Date().toISOString() }
              : u
          ),
          auditLogs: appendAudit(
            current,
            'blood_bank',
            'Reserved blood unit',
            unit.bagCode,
            `Reserved ${unit.bloodGroup} ${unit.component} for ${patient.firstName} ${patient.lastName} (${patient.mrn}).`
          ),
        };
      });
      notify('info', 'Blood unit reserved', 'Crossmatched unit reserved for the selected patient.');
    },
    [appendAudit, notify, updateActiveTenant]
  );

  const issueBloodUnit = useCallback(
    (unitId: string, patientId: string) => {
      if (!activeData) return;
      const unit = (activeData.bloodBankUnits ?? []).find((u) => u.id === unitId);
      const patient = activeData.patients.find((p) => p.id === patientId);
      if (!unit || !patient) return;

      const shortCode = activeData.tenantCode.replace(/^EHMP-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';
      const fee = scalePrice(BLOOD_TRANSFUSION_FEE_USD, activeData.currency);
      const nowIso = new Date().toISOString();

      updateActiveTenant((current) => {
        const invResult = appendOrCreateInvoice(
          current,
          patient,
          [
            createInvoiceItem(
              'Blood Bank',
              `Crossmatch & Transfusion — ${unit.bloodGroup} ${unit.component} (${unit.bagCode})`,
              1,
              fee,
              unit.id
            ),
          ],
          shortCode
        );
        return {
          ...current,
          bloodBankUnits: (current.bloodBankUnits ?? []).map((u) =>
            u.id === unitId
              ? { ...u, status: 'issued', reservedForPatientId: patientId, issuedAt: nowIso }
              : u
          ),
          invoices: invResult.invoices,
          nextOrderSequence: invResult.nextOrderSequence,
          auditLogs: appendAudit(
            current,
            'blood_bank',
            'Issued blood unit & billed',
            unit.bagCode,
            `Issued ${unit.bloodGroup} ${unit.component} to ${patient.firstName} ${patient.lastName} (${patient.mrn}). Fee posted to invoice.`,
            'warning'
          ),
        };
      });
      notify('success', 'Blood unit issued & billed', `${unit.bagCode} issued to ${patient.firstName} ${patient.lastName} and posted to invoice.`);
    },
    [activeData, appendAudit, notify, updateActiveTenant]
  );

  // --- Wave 4: Emergency Walk-In Fast-Track ---
  const emergencyFastTrack = useCallback(
    (input: {
      existingPatientId?: string;
      newPatient?: {
        firstName: string;
        lastName: string;
        gender: HospitalPatient['gender'];
        phone: string;
        bloodGroup: BloodGroup;
      };
      vitals: {
        bloodPressure: string;
        pulseBpm: number;
        spo2Percent: number;
        temperatureC: number;
      };
      presentingComplaint: string;
    }) => {
      if (!activeData) return;
      const nowIso = new Date().toISOString();
      const today = nowIso.slice(0, 10);
      const timeNow = new Date().toTimeString().slice(0, 5);
      const onDutyDoctor =
        activeData.staff.find((s) => s.role === 'doctor' && s.status === 'active') ??
        activeData.staff.find((s) => s.role === 'doctor') ??
        activeData.staff[0];

      let targetPatientId = input.existingPatientId ?? '';
      let createdPatient: HospitalPatient | null = null;

      if (!targetPatientId && input.newPatient) {
        const seq = String(activeData.nextMrnSequence).padStart(4, '0');
        createdPatient = {
          id: generateId('pat').toLowerCase(),
          mrn: `${activeData.tenantCode}-2026-${seq}`,
          firstName: input.newPatient.firstName.trim(),
          lastName: input.newPatient.lastName.trim(),
          gender: input.newPatient.gender,
          dateOfBirth: '1990-01-01',
          phone: input.newPatient.phone.trim() || 'Emergency Walk-In',
          email: '',
          address: 'Emergency Arrival',
          nextOfKinName: 'Pending Emergency Contact',
          nextOfKinPhone: input.newPatient.phone.trim() || 'Pending',
          bloodGroup: input.newPatient.bloodGroup,
          genotype: 'AA',
          allergies: [],
          chronicConditions: [],
          insuranceProvider: 'Self-Pay',
          admissionStatus: 'outpatient',
          registeredAt: nowIso,
          vitalsHistory: [],
        };
        targetPatientId = createdPatient.id;
      }

      if (!targetPatientId || !onDutyDoctor) return;

      const vitalEntry: PatientVitals = {
        id: generateId('vit').toLowerCase(),
        recordedAt: nowIso,
        recordedBy: activeStaff?.name ?? 'Emergency Triage',
        bloodPressure: input.vitals.bloodPressure.trim() || '90/60',
        pulseBpm: Number(input.vitals.pulseBpm) || 110,
        spo2Percent: Number(input.vitals.spo2Percent) || 95,
        temperatureC: Number(input.vitals.temperatureC) || 37.0,
        respiratoryRate: 22,
        weightKg: 70,
        heightCm: 170,
        notes: `Emergency Fast-Track intake: ${input.presentingComplaint.trim()}`,
      };

      const qNum = `EM-${String(activeData.nextQueueSequence).padStart(3, '0')}`;
      const emergencyApt: HospitalAppointment = {
        id: generateId('apt').toLowerCase(),
        queueNumber: qNum,
        patientId: targetPatientId,
        doctorId: onDutyDoctor.id,
        department: 'Emergency',
        visitType: 'Emergency',
        scheduledDate: today,
        scheduledTime: timeNow,
        priority: 'emergency',
        status: 'in_consultation',
        reasonForVisit: input.presentingComplaint.trim(),
        checkedInAt: nowIso,
        triagedAt: nowIso,
        consultStartedAt: nowIso,
      };

      updateActiveTenant((current) => {
        const nextPatients = createdPatient
          ? [{ ...createdPatient, vitalsHistory: [vitalEntry] }, ...current.patients]
          : current.patients.map((p) =>
              p.id === targetPatientId ? { ...p, vitalsHistory: [vitalEntry, ...p.vitalsHistory] } : p
            );
        const ptObj = nextPatients.find((p) => p.id === targetPatientId);

        return {
          ...current,
          nextMrnSequence: createdPatient ? current.nextMrnSequence + 1 : current.nextMrnSequence,
          nextQueueSequence: current.nextQueueSequence + 1,
          patients: nextPatients,
          appointments: [emergencyApt, ...current.appointments],
          auditLogs: appendAudit(
            current,
            'clinical',
            'Emergency Fast-Track activated',
            qNum,
            `Emergency intake for ${ptObj ? `${ptObj.firstName} ${ptObj.lastName}` : targetPatientId}: BP ${vitalEntry.bloodPressure}, HR ${vitalEntry.pulseBpm}, SpO2 ${vitalEntry.spo2Percent}%, Temp ${vitalEntry.temperatureC}°C. Assigned to ${onDutyDoctor.name}.`,
            'critical'
          ),
        };
      });

      notify('warning', 'Emergency Fast-Track active', `Queue ${qNum} assigned to ${onDutyDoctor.name}. Opening Clinical EMR.`);
      setPreselectedPatientId(targetPatientId);
      setPreselectedAppointmentId(emergencyApt.id);
      setActivePage('clinical');
    },
    [activeData, activeStaff, appendAudit, notify, updateActiveTenant]
  );

  const value = useMemo<HospitalOpsContextValue>(
    () => ({
      activeHospital,
      activeData,
      activePage,
      activeRole,
      activeStaff,
      persistenceMode,
      preselectedPatientId,
      preselectedAppointmentId,
      preselectedEhrPatientId,
      activePatientProfileId,
      activePatientProfileTab,
      launchHospital,
      exitHospital,
      setActivePage,
      setActiveRole,
      openClinicalForPatient,
      openPatientEhr,
      openPatientProfile,
      closePatientProfile,
      clearPreselectedEhrPatient,
      isPageModuleEnabled,
      restoreActiveTenantData,
      getHospitalOpsData,
      portalTenantCode,
      portalHospital,
      isStandalonePortal,
      isPortalPreview,
      portalLookupState,
      portalNotFound,
      authenticatedStaff,
      previewHospitalPortal,
      exitPortalPreview,
      signInPortalStaff,
      signOutPortalStaff,
      registerPatient,
      recordVitals,
      bookAppointment,
      updateAppointmentStatus,
      submitConsultation,
      updateLabOrderStatus,
      verifyLabResult,
      dispensePrescription,
      issuePaidDrugOrder,
      sendPrescriptionToCashier,
      restockMedication,
      addMedication,
      updateMedication,
      bulkImportMedications,
      addServiceItem,
      updateServiceItem,
      deleteServiceItem,
      bulkImportServices,
      setInventoryVisibleRoles,
      createWalkInDrugSale,
      sendPatientToNurse,
      requestPatientServices,
      recordPatientConsumable,
      createPatientLabTest,
      logEmergencyCase,
      updateEmergencyCaseStatus,
      admitPatientToBed,
      dischargePatientFromBed,
      setBedStatus,
      collectInvoicePayment,
      updateInvoiceHmo,
      addManualCharge,
      onboardStaff,
      updateStaffMember,
      resetStaffPassword,
      clockInStaffShift,
      clockOutStaffShift,
      enrollAncPatient,
      addAncVisit,
      recordAncDelivery,
      orderRadiologyStudy,
      updateRadiologyStatus,
      submitRadiologyReport,
      scheduleSurgery,
      updateSurgeryChecklist,
      updateSurgeryStatus,
      logBloodUnit,
      reserveBloodUnit,
      issueBloodUnit,
      emergencyFastTrack,
    }),
    [
      activeHospital,
      activeData,
      activePage,
      activeRole,
      activeStaff,
      persistenceMode,
      preselectedPatientId,
      preselectedAppointmentId,
      preselectedEhrPatientId,
      activePatientProfileId,
      activePatientProfileTab,
      launchHospital,
      exitHospital,
      openClinicalForPatient,
      openPatientEhr,
      openPatientProfile,
      closePatientProfile,
      clearPreselectedEhrPatient,
      isPageModuleEnabled,
      restoreActiveTenantData,
      getHospitalOpsData,
      portalTenantCode,
      portalHospital,
      isStandalonePortal,
      isPortalPreview,
      portalLookupState,
      portalNotFound,
      authenticatedStaff,
      previewHospitalPortal,
      exitPortalPreview,
      signInPortalStaff,
      signOutPortalStaff,
      registerPatient,
      recordVitals,
      bookAppointment,
      updateAppointmentStatus,
      submitConsultation,
      updateLabOrderStatus,
      verifyLabResult,
      dispensePrescription,
      issuePaidDrugOrder,
      sendPrescriptionToCashier,
      restockMedication,
      addMedication,
      updateMedication,
      bulkImportMedications,
      addServiceItem,
      updateServiceItem,
      deleteServiceItem,
      bulkImportServices,
      setInventoryVisibleRoles,
      createWalkInDrugSale,
      sendPatientToNurse,
      requestPatientServices,
      recordPatientConsumable,
      createPatientLabTest,
      logEmergencyCase,
      updateEmergencyCaseStatus,
      admitPatientToBed,
      dischargePatientFromBed,
      setBedStatus,
      collectInvoicePayment,
      updateInvoiceHmo,
      addManualCharge,
      onboardStaff,
      updateStaffMember,
      resetStaffPassword,
      clockInStaffShift,
      clockOutStaffShift,
      enrollAncPatient,
      addAncVisit,
      recordAncDelivery,
      orderRadiologyStudy,
      updateRadiologyStatus,
      submitRadiologyReport,
      scheduleSurgery,
      updateSurgeryChecklist,
      updateSurgeryStatus,
      logBloodUnit,
      reserveBloodUnit,
      issueBloodUnit,
      emergencyFastTrack,
    ]
  );

  return <HospitalOpsContext.Provider value={value}>{children}</HospitalOpsContext.Provider>;
}

export function useHospitalOps(): HospitalOpsContextValue {
  const ctx = useContext(HospitalOpsContext);
  if (!ctx) throw new Error('useHospitalOps must be used inside HospitalOpsProvider');
  return ctx;
}
