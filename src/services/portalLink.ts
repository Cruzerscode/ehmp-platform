import { HospitalAdministrator, HospitalBranding, HospitalRecord, HospitalStatus, HospitalType } from '../types/ehmp';
import { normalizeTenantCode } from './portalUrl';

export interface MinimalHospitalPayload {
  id: string;
  tenantCode: string;
  name: string;
  type: HospitalType;
  email: string;
  telephone: string;
  address: string;
  country: string;
  state: string;
  city: string;
  currency: string;
  timezone: string;
  status: HospitalStatus;
  planId?: string;
  billingCycle?: HospitalRecord['billingCycle'];
  customBillingAmount?: number;
  enabledModuleIds: string[];
  bedCapacity: number;
  branding: HospitalBranding;
  administrators: HospitalAdministrator[];
}

const DEFAULT_BRANDING: HospitalBranding = {
  displayName: 'Hospital Portal',
  tagline: 'Healthcare Operations',
  logoDataUrl: null,
  primaryColor: '#0B1628',
  secondaryColor: '#1E3A5F',
  accentColor: '#1D4ED8',
  supportEmail: '',
  loginHeadline: 'Hospital Staff Portal',
  loginSubtext: 'Sign in with your hospital account to continue.',
};

function encodePayload(payload: MinimalHospitalPayload): string {
  return encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(payload)))));
}

function decodePayload(encoded: string): MinimalHospitalPayload | null {
  try {
    const json = decodeURIComponent(escape(atob(decodeURIComponent(encoded))));
    const parsed = JSON.parse(json) as Partial<MinimalHospitalPayload>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!parsed.id || !parsed.tenantCode || !parsed.name) return null;
    return parsed as MinimalHospitalPayload;
  } catch {
    return null;
  }
}

export function extractMinimalHospitalPayload(hospital: HospitalRecord): MinimalHospitalPayload {
  return {
    id: hospital.id,
    tenantCode: hospital.tenantCode,
    name: hospital.name,
    type: hospital.type,
    email: hospital.email,
    telephone: hospital.telephone,
    address: hospital.address,
    country: hospital.country,
    state: hospital.state,
    city: hospital.city,
    currency: hospital.currency,
    timezone: hospital.timezone,
    status: hospital.status,
    planId: hospital.planId,
    billingCycle: hospital.billingCycle,
    customBillingAmount: hospital.customBillingAmount,
    enabledModuleIds: Array.isArray(hospital.enabledModuleIds) ? hospital.enabledModuleIds : [],
    bedCapacity: Number.isFinite(hospital.bedCapacity) ? hospital.bedCapacity : 0,
    branding: {
      ...DEFAULT_BRANDING,
      ...hospital.branding,
      displayName: hospital.branding?.displayName || hospital.name,
      supportEmail: hospital.branding?.supportEmail || hospital.email || '',
    },
    administrators: Array.isArray(hospital.administrators) ? hospital.administrators : [],
  };
}

export function buildCleanHospitalPortalUrl(tenantCode: string): string {
  const normalized = normalizeTenantCode(tenantCode);
  const safeCode = encodeURIComponent(normalized);
  if (typeof window === 'undefined') {
    return `/hospital/${safeCode}`;
  }
  return `${window.location.origin}/hospital/${safeCode}`;
}

export function buildHospitalPortalUrl(hospital: HospitalRecord): string {
  const baseUrl = buildCleanHospitalPortalUrl(hospital.tenantCode);
  try {
    const minimalHospitalPayload = extractMinimalHospitalPayload(hospital);
    return `${baseUrl}#payload=${encodePayload(minimalHospitalPayload)}`;
  } catch {
    return baseUrl;
  }
}

export function extractPortalPayloadFromHash(hashOverride?: string): MinimalHospitalPayload | null {
  if (typeof window === 'undefined' && hashOverride === undefined) return null;
  const rawHash = hashOverride !== undefined ? hashOverride : window.location.hash;
  if (!rawHash) return null;

  const marker = 'payload=';
  const idx = rawHash.indexOf(marker);
  if (idx === -1) return null;

  const afterMarker = rawHash.slice(idx + marker.length);
  const ampIdx = afterMarker.indexOf('&');
  const encoded = ampIdx >= 0 ? afterMarker.slice(0, ampIdx) : afterMarker;
  if (!encoded) return null;

  return decodePayload(encoded);
}

export function hydrateHospitalRecordFromPayload(payload: MinimalHospitalPayload): HospitalRecord {
  const todayIso = new Date().toISOString().slice(0, 10);
  const renewal = new Date();
  renewal.setDate(renewal.getDate() + 365);
  const renewalIso = renewal.toISOString().slice(0, 10);

  return {
    id: String(payload.id).trim(),
    tenantCode: normalizeTenantCode(payload.tenantCode),
    name: String(payload.name).trim(),
    type: payload.type || 'General Hospital',
    email: payload.email || '',
    telephone: payload.telephone || '',
    address: payload.address || '',
    country: payload.country || 'Nigeria',
    state: payload.state || '',
    city: payload.city || '',
    currency: payload.currency || 'NGN',
    timezone: payload.timezone || 'Africa/Lagos',
    website: '',
    status: payload.status || 'active',
    deploymentType: 'cloud',
    planId: payload.planId || 'plan-enterprise',
    billingCycle: payload.billingCycle || 'annual',
    customBillingAmount:
      typeof payload.customBillingAmount === 'number' && payload.customBillingAmount > 0
        ? payload.customBillingAmount
        : undefined,
    subscriptionStatus: payload.status === 'trial' ? 'trial' : 'active',
    registrationDate: todayIso,
    renewalDate: renewalIso,
    enabledModuleIds: Array.isArray(payload.enabledModuleIds) ? payload.enabledModuleIds : [],
    branding: {
      ...DEFAULT_BRANDING,
      ...(payload.branding ?? {}),
      displayName: payload.branding?.displayName || String(payload.name).trim(),
      supportEmail: payload.branding?.supportEmail || payload.email || '',
      loginHeadline:
        payload.branding?.loginHeadline || `${String(payload.name).trim()} Staff Portal`,
      loginSubtext:
        payload.branding?.loginSubtext || 'Sign in with your hospital account to continue.',
    },
    administrators: Array.isArray(payload.administrators) ? payload.administrators : [],
    bedCapacity: Number.isFinite(Number(payload.bedCapacity)) ? Number(payload.bedCapacity) : 0,
    activeUsersCount: Array.isArray(payload.administrators) ? Math.max(1, payload.administrators.length) : 1,
    storageUsedGb: 1,
  };
}

export async function copyHospitalPortalUrl(
  hospital: HospitalRecord
): Promise<{ ok: boolean; url: string }> {
  const url = buildHospitalPortalUrl(hospital);
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(url);
      return { ok: true, url };
    }
  } catch {
    // Fallback below handles restricted iframe clipboard permissions
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = url;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return { ok: copied, url };
  } catch {
    return { ok: false, url };
  }
}
