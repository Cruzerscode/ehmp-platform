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
  HospitalAppointment,
  HospitalAuditEntry,
  HospitalNavPage,
  HospitalOpsStoreMap,
  HospitalPatient,
  HospitalStaffMember,
  HospitalStaffRole,
  InvoiceLineItem,
  LabFlag,
  LabOrderStatus,
  LabTestOrder,
  OperatingSuite,
  PatientVitals,
  PaymentMethod,
  PharmacyMedication,
  PreOpChecklist,
  PrescriptionItem,
  PrescriptionOrder,
  RadiologyOrder,
  RadiologyOrderStatus,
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
  extractPortalPayloadFromHash,
  hydrateHospitalRecordFromPayload,
} from '../services/portalLink';
import {
  extractPortalTenantCodeFromLocation,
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
  launchHospital: (hospitalId: string, initialPage?: HospitalNavPage) => void;
  exitHospital: () => void;
  setActivePage: (page: HospitalNavPage) => void;
  setActiveRole: (role: HospitalStaffRole) => void;
  openClinicalForPatient: (patientId: string, appointmentId?: string) => void;
  openPatientEhr: (patientId: string) => void;
  clearPreselectedEhrPatient: () => void;
  isPageModuleEnabled: (page: HospitalNavPage) => boolean;
  restoreActiveTenantData: (data: TenantOperationalData) => void;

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

  // Pharmacy
  dispensePrescription: (prescriptionId: string) => { ok: boolean; error?: string };
  restockMedication: (medicationId: string, addedQuantity: number, batchNumber?: string) => void;
  addMedication: (input: Omit<PharmacyMedication, 'id'>) => PharmacyMedication | null;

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

export function HospitalOpsProvider({ children }: { children: React.ReactNode }) {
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
  const [portalTenantCode, setPortalTenantCode] = useState<string | null>(() =>
    extractPortalTenantCodeFromLocation()
  );
  const [isPortalPreview, setIsPortalPreview] = useState<boolean>(false);
  const [portalReturnUrl, setPortalReturnUrl] = useState<string>('/');
  const [portalLookupState, setPortalLookupState] = useState<'idle' | 'checking' | 'found' | 'not_found'>(() =>
    extractPortalTenantCodeFromLocation() ? 'checking' : 'idle'
  );
  const [authenticatedStaffId, setAuthenticatedStaffId] = useState<string | null>(null);
  const persistenceMode = useMemo<OpsPersistenceMode>(() => getActiveBackendMode(), []);

  useEffect(() => {
    const syncFromUrl = () => {
      const nextCode = extractPortalTenantCodeFromLocation();
      setPortalTenantCode(nextCode);
      if (!nextCode) {
        setIsPortalPreview(false);
        setAuthenticatedStaffId(null);
      }
    };
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('hashchange', syncFromUrl);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('hashchange', syncFromUrl);
    };
  }, []);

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

  useEffect(() => {
    persistFullOpsStore(store);
  }, [store]);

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
          createdRx.push({
            id: generateId('rx').toLowerCase(),
            rxNumber: `RX-${shortCode}-${String(activeData.nextOrderSequence + seqOffset).padStart(4, '0')}`,
            patientId: patient.id,
            consultationId: consultId,
            prescribedByDoctorId: doctor.id,
            prescribedByDoctorName: doctor.name,
            prescribedAt: nowIso,
            status: 'pending',
            items: rxItems,
            notes: input.prescriptionNotes,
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

  const dispensePrescription = useCallback(
    (prescriptionId: string): { ok: boolean; error?: string } => {
      if (!activeData) return { ok: false, error: 'Hospital workspace not initialized.' };
      const rx = activeData.prescriptions.find((r) => r.id === prescriptionId);
      if (!rx) return { ok: false, error: 'Prescription not found.' };
      if (rx.status === 'dispensed') return { ok: false, error: 'Already dispensed.' };

      for (const item of rx.items) {
        const med = activeData.medications.find((m) => m.id === item.medicationId);
        if (!med) return { ok: false, error: `Medication missing from inventory: ${item.medicationName}.` };
        if (med.stockQuantity < item.quantity) {
          return {
            ok: false,
            error: `Insufficient stock for ${med.name} (${med.stockQuantity} in stock, ${item.quantity} required).`,
          };
        }
      }

      const patient = activeData.patients.find((p) => p.id === rx.patientId);
      const shortCode = activeData.tenantCode.replace(/^EHMP-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';
      const dispenser = activeStaff?.name ?? 'Hospital Pharmacist';
      const nowIso = new Date().toISOString();

      updateActiveTenant((current) => {
        const updatedMeds = current.medications.map((med) => {
          const rxItem = rx.items.find((i) => i.medicationId === med.id);
          if (!rxItem) return med;
          return { ...med, stockQuantity: Math.max(0, med.stockQuantity - rxItem.quantity) };
        });

        const updatedRx = current.prescriptions.map((r) =>
          r.id === prescriptionId
            ? { ...r, status: 'dispensed' as const, dispensedAt: nowIso, dispensedBy: dispenser }
            : r
        );

        const billingItems = rx.items.map((item) =>
          createInvoiceItem(
            'Pharmacy',
            `${item.medicationName} × ${item.quantity}`,
            item.quantity,
            item.unitPrice,
            rx.id
          )
        );

        const invResult = patient
          ? appendOrCreateInvoice(current, patient, billingItems, shortCode)
          : { invoices: current.invoices, nextOrderSequence: current.nextOrderSequence };

        return {
          ...current,
          medications: updatedMeds,
          prescriptions: updatedRx,
          invoices: invResult.invoices,
          nextOrderSequence: invResult.nextOrderSequence,
          auditLogs: appendAudit(
            current,
            'pharmacy',
            'Dispensed prescription',
            rx.rxNumber,
            `Dispensed ${rx.items.length} item(s) to ${patient ? `${patient.firstName} ${patient.lastName}` : rx.patientId}.`
          ),
        };
      });

      notify('success', 'Prescription dispensed & billed', `${rx.rxNumber} deducted from stock and added to patient invoice.`);
      return { ok: true };
    },
    [activeData, activeStaff, appendAudit, notify, updateActiveTenant]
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

      updateActiveTenant((current) => ({
        ...current,
        nextOrderSequence: current.nextOrderSequence + 1,
        invoices: current.invoices.map((item) => {
          if (item.id !== invoiceId) return item;
          return recalculateInvoice({
            ...item,
            updatedAt: new Date().toISOString(),
            payments: [
              ...item.payments,
              {
                id: generateId('pay').toLowerCase(),
                receiptNumber,
                amount: Math.min(input.amount, item.balanceDue > 0 ? item.balanceDue : input.amount),
                method: input.method,
                paidAt: new Date().toISOString(),
                collectedBy: collector,
                referenceNote: input.referenceNote,
              },
            ],
          });
        }),
        auditLogs: appendAudit(
          current,
          'billing',
          'Collected invoice payment',
          receiptNumber,
          `Received ${input.amount} via ${input.method} for invoice ${inv.invoiceNumber}.`
        ),
      }));

      notify('success', 'Payment recorded', `Receipt ${receiptNumber} issued via ${input.method}.`);
      return { ok: true, receiptNumber };
    },
    [activeData, activeStaff, appendAudit, notify, updateActiveTenant]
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

  const openPatientEhr = useCallback((patientId: string) => {
    setPreselectedEhrPatientId(patientId);
    setActivePage('patients');
  }, []);

  const clearPreselectedEhrPatient = useCallback(() => {
    setPreselectedEhrPatientId(null);
  }, []);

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
      launchHospital,
      exitHospital,
      setActivePage,
      setActiveRole,
      openClinicalForPatient,
      openPatientEhr,
      clearPreselectedEhrPatient,
      isPageModuleEnabled,
      restoreActiveTenantData,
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
      restockMedication,
      addMedication,
      admitPatientToBed,
      dischargePatientFromBed,
      setBedStatus,
      collectInvoicePayment,
      updateInvoiceHmo,
      addManualCharge,
      onboardStaff,
      updateStaffMember,
      resetStaffPassword,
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
      launchHospital,
      exitHospital,
      openClinicalForPatient,
      openPatientEhr,
      clearPreselectedEhrPatient,
      isPageModuleEnabled,
      restoreActiveTenantData,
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
      restockMedication,
      addMedication,
      admitPatientToBed,
      dischargePatientFromBed,
      setBedStatus,
      collectInvoicePayment,
      updateInvoiceHmo,
      addManualCharge,
      onboardStaff,
      updateStaffMember,
      resetStaffPassword,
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
