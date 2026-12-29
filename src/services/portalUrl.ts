/**
 * Helpers for resolving, normalizing, building, and copying direct white-label hospital portal URLs.
 * Supports path routing (/hospital/:tenantCode), query string (?hospital=:tenantCode),
 * and hash routing (#/hospital/:tenantCode) for both production and sandboxed preview environments.
 */

export function normalizeTenantCode(raw: string): string {
  try {
    return decodeURIComponent(raw).trim().toUpperCase();
  } catch {
    return raw.trim().toUpperCase();
  }
}

export function extractPortalTenantCodeFromLocation(): string | null {
  if (typeof window === 'undefined') return null;

  // 1. Path routing: /hospital/:tenantCode
  const pathMatch = window.location.pathname.match(/^\/hospital\/([^/]+)\/?$/i);
  if (pathMatch && pathMatch[1]) {
    const code = normalizeTenantCode(pathMatch[1]);
    if (code) return code;
  }

  // 2. Hash routing: #/hospital/:tenantCode or #/hospital?hospital=:tenantCode
  const hash = window.location.hash || '';
  if (hash && !/^#payload=/i.test(hash)) {
    const hashPathMatch = hash.match(/^#\/?hospital\/([^/?#&]+)/i);
    if (hashPathMatch && hashPathMatch[1]) {
      const code = normalizeTenantCode(hashPathMatch[1]);
      if (code) return code;
    }
    const hashQueryIdx = hash.indexOf('?');
    if (hashQueryIdx >= 0) {
      const hashParams = new URLSearchParams(hash.slice(hashQueryIdx + 1));
      const hashCode = hashParams.get('hospital');
      if (hashCode) {
        const code = normalizeTenantCode(hashCode);
        if (code) return code;
      }
    }
  }

  // 3. Query string routing: ?hospital=:tenantCode
  const params = new URLSearchParams(window.location.search);
  const queryCode = params.get('hospital');
  if (queryCode) {
    const code = normalizeTenantCode(queryCode);
    if (code) return code;
  }

  return null;
}

export function isSuperAdminRouteFromLocation(): boolean {
  if (typeof window === 'undefined') return false;
  if (/^\/super-admin\/?$/i.test(window.location.pathname)) {
    return true;
  }
  const hash = window.location.hash || '';
  if (/^#\/?super-admin(?:\/|\?|#|$)/i.test(hash)) {
    return true;
  }
  return false;
}

export function getEnvDefaultTenantCode(): string | null {
  try {
    const raw = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_DEFAULT_TENANT_CODE;
    if (!raw || typeof raw !== 'string') return null;
    const normalized = normalizeTenantCode(raw);
    return normalized || null;
  } catch {
    return null;
  }
}

export function matchesHospitalPortalCode(
  hospital: { id: string; tenantCode: string },
  portalCode: string
): boolean {
  const normalized = normalizeTenantCode(portalCode);
  if (!normalized) return false;
  return (
    hospital.tenantCode.trim().toUpperCase() === normalized ||
    hospital.id.trim().toUpperCase() === normalized
  );
}

export function buildHospitalPortalUrl(tenantCode: string): string {
  const normalized = normalizeTenantCode(tenantCode);
  const safeCode = encodeURIComponent(normalized);
  if (typeof window === 'undefined') {
    return `/hospital/${safeCode}`;
  }
  return `${window.location.origin}/hospital/${safeCode}`;
}

export async function copyHospitalPortalUrl(tenantCode: string): Promise<{ ok: boolean; url: string }> {
  const url = buildHospitalPortalUrl(tenantCode);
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
