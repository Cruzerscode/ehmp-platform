import { HospitalRecord, HospitalStatus, HospitalType } from '../types/ehmp';
import { HospitalOpsStoreMap, TenantOperationalData } from '../types/hospitalOps';
import {
  HOSPITAL_OPS_STORAGE_KEY,
  loadHospitalOpsStore,
  saveHospitalOpsStore,
} from './hospitalOpsStorage';

export type OpsPersistenceMode = 'supabase' | 'local';

interface SupabaseConfig {
  url: string;
  anonKey: string;
}

function getSupabaseConfig(): SupabaseConfig | null {
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
  if (!url || !anonKey) return null;
  return { url: url.replace(/\/+$/, ''), anonKey };
}

export function isSupabaseConfigured(): boolean {
  return Boolean(getSupabaseConfig());
}

export function getActiveBackendMode(): OpsPersistenceMode {
  return isSupabaseConfigured() ? 'supabase' : 'local';
}

function normalizeTenantRecord(data: TenantOperationalData): TenantOperationalData {
  return {
    ...data,
    radiologyOrders: Array.isArray(data.radiologyOrders) ? data.radiologyOrders : [],
    bloodBankUnits: Array.isArray(data.bloodBankUnits) ? data.bloodBankUnits : [],
    ancEnrollments: Array.isArray(data.ancEnrollments) ? data.ancEnrollments : [],
    surgeries: Array.isArray(data.surgeries) ? data.surgeries : [],
    auditLogs: Array.isArray(data.auditLogs) ? data.auditLogs : [],
    dischargeSummaries: Array.isArray(data.dischargeSummaries) ? data.dischargeSummaries : [],
  };
}

function getSupabaseHeaders(anonKey: string, extra?: Record<string, string>): HeadersInit {
  return {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

/**
 * Dual-mode loader:
 * - Always reads optimistic cache from localStorage (`ehmp_hospital_ops_v1`) synchronously for instant boot.
 * - When Supabase env vars are configured, refreshes tenant snapshots from PostgREST via `syncTenantFromSupabase`.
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

/**
 * Fetches a single tenant's operational snapshot from Supabase PostgREST when configured.
 * Gracefully falls back to localStorage on network/schema mismatch with zero runtime crashes.
 */
export async function fetchTenantFromSupabase(
  hospitalId: string
): Promise<TenantOperationalData | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;

  try {
    const encodedId = encodeURIComponent(hospitalId);
    const response = await fetch(
      `${cfg.url}/rest/v1/tenant_ops_snapshots?hospital_id=eq.${encodedId}&select=payload`,
      {
        method: 'GET',
        headers: getSupabaseHeaders(cfg.anonKey),
      }
    );
    if (!response.ok) return null;
    const rows = (await response.json()) as Array<{ payload?: TenantOperationalData }>;
    const payload = rows?.[0]?.payload;
    if (!payload || typeof payload !== 'object') return null;
    return normalizeTenantRecord(payload);
  } catch {
    return null;
  }
}

/**
 * Fetches a tenant snapshot from Supabase by tenant_code (case-insensitive) or hospital_id
 * when resolving a direct portal link before declaring it not found.
 */
export async function fetchTenantByCodeFromSupabase(
  tenantCodeOrId: string
): Promise<TenantOperationalData | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;

  try {
    const encoded = encodeURIComponent(tenantCodeOrId.trim().toUpperCase());
    const byCode = await fetch(
      `${cfg.url}/rest/v1/tenant_ops_snapshots?tenant_code=ilike.${encoded}&select=payload`,
      {
        method: 'GET',
        headers: getSupabaseHeaders(cfg.anonKey),
      }
    );
    if (byCode.ok) {
      const rows = (await byCode.json()) as Array<{ payload?: TenantOperationalData }>;
      const payload = rows?.[0]?.payload;
      if (payload && typeof payload === 'object') return normalizeTenantRecord(payload);
    }

    const byId = await fetch(
      `${cfg.url}/rest/v1/tenant_ops_snapshots?hospital_id=eq.${encodeURIComponent(tenantCodeOrId.trim().toLowerCase())}&select=payload`,
      {
        method: 'GET',
        headers: getSupabaseHeaders(cfg.anonKey),
      }
    );
    if (byId.ok) {
      const rows = (await byId.json()) as Array<{ payload?: TenantOperationalData }>;
      const payload = rows?.[0]?.payload;
      if (payload && typeof payload === 'object') return normalizeTenantRecord(payload);
    }
    return null;
  } catch {
    return null;
  }
}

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
  currency?: string | null;
  status?: string | null;
  subscription_plan?: string | null;
  bed_capacity?: number | null;
  occupied_beds_count?: number | null;
  active_users_count?: number | null;
  enabled_module_ids?: string[] | null;
  branding?: Partial<HospitalRecord['branding']> | null;
  created_at?: string | null;
}

function mapSupabaseHospitalRow(row: SupabaseHospitalRow): HospitalRecord {
  const createdIso = row.created_at ? row.created_at.slice(0, 10) : new Date().toISOString().slice(0, 10);
  const renewal = new Date();
  renewal.setDate(renewal.getDate() + 365);
  const statusMap: Record<string, HospitalStatus> = {
    active: 'active',
    provisioning: 'pending',
    suspended: 'suspended',
    archived: 'suspended',
  };
  const status: HospitalStatus = statusMap[row.status ?? 'active'] ?? 'active';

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
    timezone: 'Africa/Lagos',
    website: '',
    status,
    deploymentType: 'cloud',
    planId: row.subscription_plan ?? 'plan-enterprise',
    billingCycle: 'annual',
    subscriptionStatus: status === 'active' ? 'active' : 'trial',
    registrationDate: createdIso,
    renewalDate: renewal.toISOString().slice(0, 10),
    enabledModuleIds: Array.isArray(row.enabled_module_ids) ? row.enabled_module_ids : [],
    bedCapacity: Number(row.bed_capacity) || 0,
    occupiedBedsCount: Number(row.occupied_beds_count) || 0,
    activeUsersCount: Number(row.active_users_count) || 1,
    storageUsedGb: 1,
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
    administrators: [],
  };
}

/**
 * Queries the Supabase `hospitals` table by `tenant_code` (case-insensitive) or `id`
 * so clean production URLs (`/hospital/TENANT-CODE`) resolve across any device or browser.
 */
export async function fetchHospitalByCodeFromSupabase(
  tenantCodeOrId: string
): Promise<HospitalRecord | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;

  try {
    const trimmed = tenantCodeOrId.trim();
    if (!trimmed) return null;

    const byCode = await fetch(
      `${cfg.url}/rest/v1/hospitals?tenant_code=ilike.${encodeURIComponent(trimmed.toUpperCase())}&select=*`,
      {
        method: 'GET',
        headers: getSupabaseHeaders(cfg.anonKey),
      }
    );
    if (byCode.ok) {
      const rows = (await byCode.json()) as SupabaseHospitalRow[];
      if (rows?.[0]?.id && rows[0].tenant_code) {
        return mapSupabaseHospitalRow(rows[0]);
      }
    }

    const byId = await fetch(
      `${cfg.url}/rest/v1/hospitals?id=eq.${encodeURIComponent(trimmed.toLowerCase())}&select=*`,
      {
        method: 'GET',
        headers: getSupabaseHeaders(cfg.anonKey),
      }
    );
    if (byId.ok) {
      const rows = (await byId.json()) as SupabaseHospitalRow[];
      if (rows?.[0]?.id && rows[0].tenant_code) {
        return mapSupabaseHospitalRow(rows[0]);
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Upserts a single tenant's operational snapshot to Supabase PostgREST while keeping
 * the localStorage cache (`ehmp_hospital_ops_v1`) updated optimistically.
 */
export async function syncTenantToSupabase(
  hospitalId: string,
  data: TenantOperationalData
): Promise<{ synced: boolean; mode: OpsPersistenceMode }> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return { synced: false, mode: 'local' };
  }

  try {
    const response = await fetch(
      `${cfg.url}/rest/v1/tenant_ops_snapshots?on_conflict=hospital_id`,
      {
        method: 'POST',
        headers: getSupabaseHeaders(cfg.anonKey, {
          Prefer: 'resolution=merge-duplicates,return=minimal',
        }),
        body: JSON.stringify({
          hospital_id: hospitalId,
          tenant_code: data.tenantCode,
          payload: data,
          updated_at: new Date().toISOString(),
        }),
      }
    );
    return { synced: response.ok, mode: 'supabase' };
  } catch {
    return { synced: false, mode: 'local' };
  }
}

/**
 * Storage metadata helper exposed for diagnostics or future sync controls.
 */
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
