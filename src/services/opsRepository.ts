import {
  BillingCycle,
  DeploymentType,
  EHMPState,
  HospitalAdministrator,
  HospitalRecord,
  HospitalStatus,
  HospitalType,
  SubscriptionStatus,
} from '../types/ehmp';
import { HospitalOpsStoreMap, HospitalStaffRole, TenantOperationalData } from '../types/hospitalOps';
import {
  DEFAULT_INVENTORY_VISIBLE_ROLES,
  HOSPITAL_OPS_STORAGE_KEY,
  createDefaultHospitalServices,
  loadHospitalOpsStore,
  saveHospitalOpsStore,
} from './hospitalOpsStorage';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

export { isSupabaseConfigured };

export type OpsPersistenceMode = 'supabase' | 'local';

export const CONTROL_PLANE_STATE_ROW_ID = 'global';

export function getActiveBackendMode(): OpsPersistenceMode {
  return isSupabaseConfigured() ? 'supabase' : 'local';
}

function normalizeTenantRecord(data: TenantOperationalData): TenantOperationalData {
  return {
    ...data,
    staff: Array.isArray(data.staff) ? data.staff : [],
    patients: Array.isArray(data.patients) ? data.patients : [],
    appointments: Array.isArray(data.appointments) ? data.appointments : [],
    consultations: Array.isArray(data.consultations) ? data.consultations : [],
    labOrders: Array.isArray(data.labOrders) ? data.labOrders : [],
    radiologyOrders: Array.isArray(data.radiologyOrders) ? data.radiologyOrders : [],
    bloodBankUnits: Array.isArray(data.bloodBankUnits) ? data.bloodBankUnits : [],
    ancEnrollments: Array.isArray(data.ancEnrollments) ? data.ancEnrollments : [],
    surgeries: Array.isArray(data.surgeries) ? data.surgeries : [],
    medications: Array.isArray(data.medications) ? data.medications : [],
    prescriptions: Array.isArray(data.prescriptions) ? data.prescriptions : [],
    beds: Array.isArray(data.beds) ? data.beds : [],
    invoices: Array.isArray(data.invoices) ? data.invoices : [],
    services: Array.isArray(data.services)
      ? data.services
      : createDefaultHospitalServices(data.hospitalId),
    serviceRequests: Array.isArray(data.serviceRequests) ? data.serviceRequests : [],
    consumableUsages: Array.isArray(data.consumableUsages) ? data.consumableUsages : [],
    emergencyCases: Array.isArray(data.emergencyCases) ? data.emergencyCases : [],
    inventoryVisibleRoles: Array.isArray(data.inventoryVisibleRoles)
      ? Array.from(new Set<HospitalStaffRole>(['hospital_admin', ...data.inventoryVisibleRoles]))
      : [...DEFAULT_INVENTORY_VISIBLE_ROLES],
    posShiftLogs: Array.isArray(data.posShiftLogs) ? data.posShiftLogs : [],
    shiftLogs: Array.isArray(data.shiftLogs) ? data.shiftLogs : [],
    auditLogs: Array.isArray(data.auditLogs) ? data.auditLogs : [],
    dischargeSummaries: Array.isArray(data.dischargeSummaries) ? data.dischargeSummaries : [],
  };
}

/**
 * Dual-mode loader:
 * - Always reads optimistic cache from localStorage (`ehmp_hospital_ops_v1`) synchronously for instant boot.
 * - When Supabase env vars are configured, refreshes tenant snapshots via `@supabase/supabase-js`.
 */
export function loadLocalOpsStore(): HospitalOpsStoreMap {
  const raw = loadHospitalOpsStore();
  const normalized: HospitalOpsStoreMap = {};
  for (const [hospitalId, entry] of Object.entries(raw)) {
    normalized[hospitalId] = normalizeTenantRecord(entry);
  }
  return normalized;
}

export function persistFullOpsStore(store: HospitalOpsStoreMap): void {
  saveHospitalOpsStore(store);
}

// -----------------------------------------------------------------------------
// Hospital Directory & Control Plane Row Mapping
// -----------------------------------------------------------------------------

interface SupabaseHospitalRow {
  id: string;
  tenant_code: string;
  name: string;
  facility_type?: string | null;
  country?: string | null;
  state?: string | null;
  city?: string | null;
  address?: string | null;
  telephone?: string | null;
  email?: string | null;
  website?: string | null;
  timezone?: string | null;
  currency?: string | null;
  status?: string | null;
  deployment_type?: string | null;
  subscription_plan?: string | null;
  billing_cycle?: string | null;
  custom_billing_amount?: number | string | null;
  subscription_status?: string | null;
  registration_date?: string | null;
  renewal_date?: string | null;
  bed_capacity?: number | null;
  occupied_beds_count?: number | null;
  active_users_count?: number | null;
  storage_used_gb?: number | null;
  enabled_module_ids?: string[] | null;
  branding?: Partial<HospitalRecord['branding']> | null;
  administrators?: HospitalAdministrator[] | null;
  created_at?: string | null;
}

function mapSupabaseHospitalRow(row: SupabaseHospitalRow): HospitalRecord {
  const createdIso = row.registration_date
    ? row.registration_date.slice(0, 10)
    : row.created_at
    ? row.created_at.slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const renewal = new Date();
  renewal.setDate(renewal.getDate() + 365);
  const renewalIso = row.renewal_date ? row.renewal_date.slice(0, 10) : renewal.toISOString().slice(0, 10);

  const statusMap: Record<string, HospitalStatus> = {
    active: 'active',
    trial: 'trial',
    pending: 'pending',
    provisioning: 'pending',
    suspended: 'suspended',
    archived: 'suspended',
  };
  const status: HospitalStatus = statusMap[row.status ?? 'active'] ?? 'active';

  const billingCycle: BillingCycle = row.billing_cycle === 'monthly' ? 'monthly' : 'annual';
  const rawCustom = row.custom_billing_amount;
  const parsedCustom =
    rawCustom !== null && rawCustom !== undefined && rawCustom !== '' ? Number(rawCustom) : NaN;
  const customBillingAmount =
    Number.isFinite(parsedCustom) && parsedCustom > 0 ? Math.round(parsedCustom) : undefined;

  const deploymentType: DeploymentType =
    row.deployment_type === 'hybrid' || row.deployment_type === 'on-premise'
      ? row.deployment_type
      : 'cloud';

  const subStatusMap: Record<string, SubscriptionStatus> = {
    active: 'active',
    trial: 'trial',
    past_due: 'past_due',
    expiring_soon: 'expiring_soon',
    cancelled: 'cancelled',
  };
  const subscriptionStatus: SubscriptionStatus =
    subStatusMap[row.subscription_status ?? ''] ?? (status === 'trial' ? 'trial' : status === 'suspended' ? 'past_due' : 'active');

  return {
    id: row.id,
    tenantCode: row.tenant_code.trim().toUpperCase(),
    name: row.name,
    type: (row.facility_type as HospitalType) || 'General Hospital',
    email: row.email ?? '',
    telephone: row.telephone ?? '',
    address: row.address ?? '',
    country: row.country ?? 'Nigeria',
    state: row.state ?? '',
    city: row.city ?? '',
    currency: row.currency ?? 'NGN',
    timezone: row.timezone ?? 'Africa/Lagos',
    website: row.website ?? '',
    status,
    deploymentType,
    planId: row.subscription_plan ?? 'plan-enterprise',
    billingCycle,
    customBillingAmount,
    subscriptionStatus,
    registrationDate: createdIso,
    renewalDate: renewalIso,
    enabledModuleIds: Array.isArray(row.enabled_module_ids) ? row.enabled_module_ids : [],
    bedCapacity: Number(row.bed_capacity) || 0,
    occupiedBedsCount: Number(row.occupied_beds_count) || 0,
    activeUsersCount: Number(row.active_users_count) || 1,
    storageUsedGb: Number(row.storage_used_gb) || 1,
    branding: {
      displayName: row.branding?.displayName || row.name,
      tagline: row.branding?.tagline || row.facility_type || 'Healthcare Operations',
      logoDataUrl: row.branding?.logoDataUrl ?? null,
      primaryColor: row.branding?.primaryColor || '#0B1628',
      secondaryColor: row.branding?.secondaryColor || '#1E3A5F',
      accentColor: row.branding?.accentColor || '#1D4ED8',
      supportEmail: row.branding?.supportEmail || row.email || '',
      loginHeadline: row.branding?.loginHeadline || `${row.name} Staff Portal`,
      loginSubtext:
        row.branding?.loginSubtext || 'Sign in with your hospital account to continue.',
    },
    administrators: Array.isArray(row.administrators) ? row.administrators : [],
  };
}

function mapHospitalToSupabaseRow(hospital: HospitalRecord): Record<string, unknown> {
  return {
    id: hospital.id,
    tenant_code: hospital.tenantCode.trim().toUpperCase(),
    name: hospital.name,
    facility_type: hospital.type,
    country: hospital.country,
    state: hospital.state,
    city: hospital.city,
    address: hospital.address,
    telephone: hospital.telephone,
    email: hospital.email,
    website: hospital.website || null,
    timezone: hospital.timezone || 'Africa/Lagos',
    currency: hospital.currency || 'NGN',
    status: hospital.status,
    deployment_type: hospital.deploymentType,
    subscription_plan: hospital.planId,
    billing_cycle: hospital.billingCycle,
    custom_billing_amount:
      typeof hospital.customBillingAmount === 'number' && hospital.customBillingAmount > 0
        ? Math.round(hospital.customBillingAmount)
        : null,
    subscription_status: hospital.subscriptionStatus,
    registration_date: hospital.registrationDate,
    renewal_date: hospital.renewalDate,
    bed_capacity: Math.max(0, Math.round(hospital.bedCapacity || 0)),
    occupied_beds_count: Math.max(0, Math.round(hospital.occupiedBedsCount || 0)),
    active_users_count: Math.max(0, Math.round(hospital.activeUsersCount || 0)),
    storage_used_gb: Math.max(0, Number(hospital.storageUsedGb) || 0),
    enabled_module_ids: Array.isArray(hospital.enabledModuleIds) ? hospital.enabledModuleIds : [],
    branding: hospital.branding,
    administrators: Array.isArray(hospital.administrators) ? hospital.administrators : [],
    updated_at: new Date().toISOString(),
  };
}

export async function fetchAllHospitalsFromSupabase(): Promise<HospitalRecord[] | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const { data, error } = await client
      .from('hospitals')
      .select('*')
      .order('created_at', { ascending: false });

    if (error || !Array.isArray(data)) return null;
    return (data as SupabaseHospitalRow[])
      .filter((row) => row?.id && row?.tenant_code)
      .map(mapSupabaseHospitalRow);
  } catch {
    return null;
  }
}

export async function fetchHospitalByCodeFromSupabase(
  tenantCodeOrId: string
): Promise<HospitalRecord | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const trimmed = tenantCodeOrId.trim();
    if (!trimmed) return null;

    const { data: byCode, error: codeError } = await client
      .from('hospitals')
      .select('*')
      .ilike('tenant_code', trimmed.toUpperCase())
      .limit(1);

    if (!codeError && Array.isArray(byCode) && byCode[0]?.id) {
      return mapSupabaseHospitalRow(byCode[0] as SupabaseHospitalRow);
    }

    const { data: byId, error: idError } = await client
      .from('hospitals')
      .select('*')
      .eq('id', trimmed.toLowerCase())
      .limit(1);

    if (!idError && Array.isArray(byId) && byId[0]?.id) {
      return mapSupabaseHospitalRow(byId[0] as SupabaseHospitalRow);
    }

    return null;
  } catch {
    return null;
  }
}

export async function upsertHospitalToSupabase(hospital: HospitalRecord): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;

  try {
    const row = mapHospitalToSupabaseRow(hospital);
    const { error } = await client.from('hospitals').upsert(row, { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
}

export async function deleteHospitalFromSupabase(hospitalId: string): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;

  try {
    const { error } = await client.from('hospitals').delete().eq('id', hospitalId);
    return !error;
  } catch {
    return false;
  }
}

// -----------------------------------------------------------------------------
// Control Plane Full State Sync (Plans, Licenses, Deployments, Branding, Logs)
// -----------------------------------------------------------------------------

export async function fetchControlPlaneStateFromSupabase(): Promise<EHMPState | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const { data, error } = await client
      .from('control_plane_state')
      .select('payload')
      .eq('id', CONTROL_PLANE_STATE_ROW_ID)
      .limit(1);

    if (error || !Array.isArray(data) || !data[0]?.payload) return null;
    const payload = data[0].payload as EHMPState;
    if (!payload || !Array.isArray(payload.hospitals) || !Array.isArray(payload.plans)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export async function syncControlPlaneStateToSupabase(
  state: EHMPState
): Promise<{ synced: boolean; mode: OpsPersistenceMode }> {
  const client = getSupabaseClient();
  if (!client) {
    return { synced: false, mode: 'local' };
  }

  try {
    const stateRes = await client.from('control_plane_state').upsert(
      {
        id: CONTROL_PLANE_STATE_ROW_ID,
        payload: state,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    // Also sync normalized `hospitals` rows so direct `/hospital/:tenantCode` lookup works from any device
    if (state.hospitals.length > 0) {
      const rows = state.hospitals.map(mapHospitalToSupabaseRow);
      await client.from('hospitals').upsert(rows, { onConflict: 'id' });
    }

    return { synced: !stateRes.error, mode: 'supabase' };
  } catch {
    return { synced: false, mode: 'local' };
  }
}

// -----------------------------------------------------------------------------
// Tenant Operational Data Sync (Snapshots + Best-Effort Relational Mirror)
// -----------------------------------------------------------------------------

export async function fetchTenantFromSupabase(
  hospitalId: string
): Promise<TenantOperationalData | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const { data, error } = await client
      .from('tenant_ops_snapshots')
      .select('payload')
      .eq('hospital_id', hospitalId)
      .limit(1);

    if (error || !Array.isArray(data)) return null;
    const payload = data[0]?.payload as TenantOperationalData | undefined;
    if (!payload || typeof payload !== 'object') return null;
    return normalizeTenantRecord(payload);
  } catch {
    return null;
  }
}

export async function fetchTenantByCodeFromSupabase(
  tenantCodeOrId: string
): Promise<TenantOperationalData | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const trimmed = tenantCodeOrId.trim();
    if (!trimmed) return null;

    const { data: byCode, error: codeError } = await client
      .from('tenant_ops_snapshots')
      .select('payload')
      .ilike('tenant_code', trimmed.toUpperCase())
      .limit(1);

    if (!codeError && Array.isArray(byCode) && byCode[0]?.payload) {
      return normalizeTenantRecord(byCode[0].payload as TenantOperationalData);
    }

    const { data: byId, error: idError } = await client
      .from('tenant_ops_snapshots')
      .select('payload')
      .eq('hospital_id', trimmed.toLowerCase())
      .limit(1);

    if (!idError && Array.isArray(byId) && byId[0]?.payload) {
      return normalizeTenantRecord(byId[0].payload as TenantOperationalData);
    }

    return null;
  } catch {
    return null;
  }
}

async function mirrorTenantRelationalTables(
  hospitalId: string,
  data: TenantOperationalData
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  try {
    const safeUpsert = async (table: string, rows: Array<Record<string, unknown>>) => {
      if (rows.length === 0) return;
      await client.from(table).upsert(rows, { onConflict: 'id' });
    };

    await safeUpsert(
      'hospital_staff',
      data.staff.map((s) => ({
        id: s.id,
        hospital_id: hospitalId,
        employee_code: s.employeeCode,
        password: s.password,
        full_name: s.name,
        email: s.email,
        phone: s.phone || null,
        role: s.role,
        department: s.department,
        specialty: s.specialty || null,
        shift: s.shift,
        status: s.status,
        license_number: s.licenseNumber || null,
        joined_date: s.joinedDate,
      }))
    );

    await safeUpsert(
      'patients',
      data.patients.map((p) => ({
        id: p.id,
        hospital_id: hospitalId,
        mrn: p.mrn,
        first_name: p.firstName,
        last_name: p.lastName,
        gender: p.gender,
        date_of_birth: p.dateOfBirth,
        phone: p.phone || null,
        email: p.email || null,
        address: p.address || null,
        next_of_kin_name: p.nextOfKinName || null,
        next_of_kin_phone: p.nextOfKinPhone || null,
        blood_group: p.bloodGroup || null,
        genotype: p.genotype || null,
        allergies: p.allergies ?? [],
        chronic_conditions: p.chronicConditions ?? [],
        insurance_provider: p.insuranceProvider || 'Self-Pay',
        insurance_policy_number: p.insurancePolicyNumber || null,
        admission_status: p.admissionStatus || 'outpatient',
        current_bed_id: p.currentBedId || null,
        vitals_history: p.vitalsHistory ?? [],
        registered_at: p.registeredAt,
      }))
    );

    await safeUpsert(
      'ward_beds',
      data.beds.map((b) => ({
        id: b.id,
        hospital_id: hospitalId,
        ward: b.ward,
        bed_code: b.bedCode,
        room_number: b.roomNumber,
        daily_rate: b.dailyRate,
        status: b.status,
        patient_id: b.patientId || null,
        admitted_at: b.admittedAt || null,
        attending_doctor_id: b.attendingDoctorId || null,
        admission_reason: b.admissionReason || null,
      }))
    );

    await safeUpsert(
      'appointments',
      data.appointments.map((a) => ({
        id: a.id,
        hospital_id: hospitalId,
        queue_number: a.queueNumber,
        patient_id: a.patientId,
        doctor_id: a.doctorId,
        department: a.department,
        visit_type: a.visitType,
        scheduled_date: a.scheduledDate,
        scheduled_time: a.scheduledTime,
        priority: a.priority,
        status: a.status,
        reason_for_visit: a.reasonForVisit || null,
        checked_in_at: a.checkedInAt || null,
        triaged_at: a.triagedAt || null,
        consult_started_at: a.consultStartedAt || null,
        completed_at: a.completedAt || null,
      }))
    );

    await safeUpsert(
      'consultations',
      data.consultations.map((c) => ({
        id: c.id,
        hospital_id: hospitalId,
        patient_id: c.patientId,
        appointment_id: c.appointmentId || null,
        doctor_id: c.doctorId,
        doctor_name: c.doctorName,
        subjective: c.subjective,
        objective: c.objective || null,
        assessment: c.assessment || null,
        diagnosis_code: c.diagnosisCode || null,
        diagnosis_name: c.diagnosisName,
        plan: c.plan,
        lab_order_ids: c.labOrderIds ?? [],
        prescription_ids: c.prescriptionIds ?? [],
        created_at: c.createdAt,
      }))
    );

    await safeUpsert(
      'lab_orders',
      data.labOrders.map((l) => ({
        id: l.id,
        hospital_id: hospitalId,
        order_number: l.orderNumber,
        patient_id: l.patientId,
        consultation_id: l.consultationId || null,
        ordered_by_doctor_id: l.orderedByDoctorId,
        ordered_by_doctor_name: l.orderedByDoctorName,
        test_code: l.testCode,
        test_name: l.testName,
        department: l.department,
        priority: l.priority,
        price: l.price,
        status: l.status,
        unit: l.unit || null,
        reference_range: l.referenceRange || null,
        result_value: l.resultValue || null,
        flag: l.flag || null,
        scientist_notes: l.scientistNotes || null,
        verified_by: l.verifiedBy || null,
        ordered_at: l.orderedAt,
        sample_collected_at: l.sampleCollectedAt || null,
        completed_at: l.completedAt || null,
      }))
    );

    await safeUpsert(
      'radiology_orders',
      data.radiologyOrders.map((r) => ({
        id: r.id,
        hospital_id: hospitalId,
        study_number: r.studyNumber,
        patient_id: r.patientId,
        consultation_id: r.consultationId || null,
        ordered_by_doctor_id: r.orderedByDoctorId,
        ordered_by_doctor_name: r.orderedByDoctorName,
        modality: r.modality,
        study_name: r.studyName,
        body_region: r.bodyRegion,
        clinical_indication: r.clinicalIndication,
        priority: r.priority,
        price: r.price,
        status: r.status,
        findings: r.findings || null,
        impression: r.impression || null,
        radiologist_name: r.radiologistName || null,
        ordered_at: r.orderedAt,
        started_at: r.startedAt || null,
        reported_at: r.reportedAt || null,
      }))
    );

    await safeUpsert(
      'anc_enrollments',
      data.ancEnrollments.map((a) => ({
        id: a.id,
        hospital_id: hospitalId,
        anc_number: a.ancNumber,
        patient_id: a.patientId,
        gravida: a.gravida,
        parity: a.parity,
        lmp_date: a.lmpDate,
        edd_date: a.eddDate,
        risk_level: a.riskLevel,
        status: a.status,
        visits: a.visits ?? [],
        delivery_outcome: a.deliveryOutcome || null,
        enrolled_at: a.enrolledAt,
      }))
    );

    await safeUpsert(
      'surgeries',
      data.surgeries.map((s) => ({
        id: s.id,
        hospital_id: hospitalId,
        case_number: s.caseNumber,
        patient_id: s.patientId,
        suite: s.suite,
        procedure_name: s.procedureName,
        lead_surgeon_id: s.leadSurgeonId,
        lead_surgeon_name: s.leadSurgeonName,
        anesthetist_name: s.anesthetistName,
        anesthesia_type: s.anesthesiaType,
        scheduled_date: s.scheduledDate,
        scheduled_time: s.scheduledTime,
        estimated_duration_mins: s.estimatedDurationMins,
        fee: s.fee,
        status: s.status,
        checklist: s.checklist,
        notes: s.notes || null,
      }))
    );

    await safeUpsert(
      'pharmacy_inventory',
      data.medications.map((m) => ({
        id: m.id,
        hospital_id: hospitalId,
        sku: m.sku,
        name: m.name,
        generic_name: m.genericName,
        category: m.category,
        dosage_form: m.dosageForm,
        strength: m.strength,
        batch_number: m.batchNumber,
        expiry_date: m.expiryDate,
        unit_price: m.unitPrice,
        stock_quantity: m.stockQuantity,
        reorder_level: m.reorderLevel,
        supplier: m.supplier || null,
      }))
    );

    await safeUpsert(
      'prescriptions',
      data.prescriptions.map((p) => ({
        id: p.id,
        hospital_id: hospitalId,
        rx_number: p.rxNumber,
        patient_id: p.patientId,
        consultation_id: p.consultationId || null,
        prescribed_by_doctor_id: p.prescribedByDoctorId,
        prescribed_by_doctor_name: p.prescribedByDoctorName,
        status: p.status,
        items: p.items ?? [],
        notes: p.notes || null,
        prescribed_at: p.prescribedAt,
        dispensed_at: p.dispensedAt || null,
        dispensed_by: p.dispensedBy || null,
      }))
    );

    await safeUpsert(
      'invoices',
      data.invoices.map((inv) => ({
        id: inv.id,
        hospital_id: hospitalId,
        invoice_number: inv.invoiceNumber,
        patient_id: inv.patientId,
        insurance_provider: inv.insuranceProvider,
        hmo_coverage_percent: inv.hmoCoveragePercent,
        hmo_auth_code: inv.hmoAuthCode || null,
        status: inv.status,
        items: inv.items ?? [],
        payments: inv.payments ?? [],
        subtotal: inv.subtotal,
        hmo_portion: inv.hmoPortion,
        patient_portion: inv.patientPortion,
        total_paid: inv.totalPaid,
        balance_due: inv.balanceDue,
        created_at: inv.createdAt,
      }))
    );
  } catch {
    // Best-effort relational mirror; snapshot remains authoritative for offline-first sync
  }
}

export async function syncTenantToSupabase(
  hospitalId: string,
  data: TenantOperationalData
): Promise<{ synced: boolean; mode: OpsPersistenceMode }> {
  const client = getSupabaseClient();
  if (!client) {
    return { synced: false, mode: 'local' };
  }

  try {
    const { error } = await client.from('tenant_ops_snapshots').upsert(
      {
        hospital_id: hospitalId,
        tenant_code: data.tenantCode,
        payload: data,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'hospital_id' }
    );

    if (!error) {
      void mirrorTenantRelationalTables(hospitalId, data);
    }

    return { synced: !error, mode: 'supabase' };
  } catch {
    return { synced: false, mode: 'local' };
  }
}

export function getRepositoryInfo(): {
  mode: OpsPersistenceMode;
  storageKey: string;
  supabaseConfigured: boolean;
} {
  const supabaseConfigured = isSupabaseConfigured();
  return {
    mode: supabaseConfigured ? 'supabase' : 'local',
    storageKey: HOSPITAL_OPS_STORAGE_KEY,
    supabaseConfigured,
  };
}
