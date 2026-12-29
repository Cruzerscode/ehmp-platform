export function formatCurrency(amount: number, currency = 'NGN', compact = false): string {
  try {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: compact ? 1 : 0,
      notation: compact ? 'compact' : 'standard',
    }).format(amount);
  } catch {
    const symbol = currency === 'NGN' ? '₦' : `${currency} `;
    return `${symbol}${Math.round(amount).toLocaleString('en-NG')}`;
  }
}

export function getContractedBillingAmount(
  hospital: { billingCycle: 'monthly' | 'annual'; customBillingAmount?: number },
  plan?: { monthlyPrice: number; annualPrice: number } | null
): number {
  const custom = hospital.customBillingAmount;
  if (typeof custom === 'number' && Number.isFinite(custom) && custom > 0) {
    return Math.round(custom);
  }
  if (!plan) return 0;
  return hospital.billingCycle === 'annual' ? Math.round(plan.annualPrice) : Math.round(plan.monthlyPrice);
}

export function getHospitalMonthlyEquivalent(
  hospital: { billingCycle: 'monthly' | 'annual'; customBillingAmount?: number },
  plan?: { monthlyPrice: number; annualPrice: number } | null
): number {
  const contracted = getContractedBillingAmount(hospital, plan);
  return hospital.billingCycle === 'annual' ? Math.round(contracted / 12) : contracted;
}

export function getHospitalAnnualEquivalent(
  hospital: { billingCycle: 'monthly' | 'annual'; customBillingAmount?: number },
  plan?: { monthlyPrice: number; annualPrice: number } | null
): number {
  const contracted = getContractedBillingAmount(hospital, plan);
  return hospital.billingCycle === 'annual' ? contracted : contracted * 12;
}

export function hasCustomBillingAmount(hospital: { customBillingAmount?: number }): boolean {
  return (
    typeof hospital.customBillingAmount === 'number' &&
    Number.isFinite(hospital.customBillingAmount) &&
    hospital.customBillingAmount > 0
  );
}

export function formatBillingCycleUnit(cycle: 'monthly' | 'annual'): string {
  return cycle === 'annual' ? 'year' : 'month';
}

export function formatDate(isoString: string | null | undefined, includeTime = false): string {
  if (!isoString) return 'Never';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  if (includeTime) {
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(isoString: string | null | undefined): string {
  return formatDate(isoString, true);
}

export function formatRelativeTime(isoString: string | null | undefined): string {
  if (!isoString) return 'Never';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);
  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return formatDate(isoString);
}

export function daysUntil(isoString: string): number {
  const target = new Date(isoString).getTime();
  const now = Date.now();
  return Math.ceil((target - now) / (1000 * 60 * 60 * 24));
}

export function generateId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8).toUpperCase();
  const stamp = Date.now().toString(36).slice(-4).toUpperCase();
  return `${prefix}-${stamp}${random}`;
}

export function generateTenantCode(name: string): string {
  const cleaned = name
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 3)
    .map((word) => word.slice(0, 2).toUpperCase())
    .join('');
  const suffix = Math.floor(100 + Math.random() * 899);
  return `EHMP-${cleaned || 'TEN'}-${suffix}`;
}

export function generateLicenseKey(tenantCode: string): string {
  const segment = () => Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, 'X');
  const shortTenant = tenantCode.replace(/^EHMP-/, '').slice(0, 4).toUpperCase().padEnd(4, '0');
  return `EHMP-${shortTenant}-${segment()}-${segment()}-${segment()}`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'H';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidHexColor(color: string): boolean {
  return /^#([0-9A-Fa-f]{6})$/.test(color.trim());
}

export function isValidUrl(url: string): boolean {
  if (!url.trim()) return true;
  try {
    const normalized = url.startsWith('http://') || url.startsWith('https://') ? url : `https://${url}`;
    const parsed = new URL(normalized);
    return Boolean(parsed.hostname && parsed.hostname.includes('.'));
  } catch {
    return false;
  }
}

export function getContrastText(hexColor: string): string {
  if (!isValidHexColor(hexColor)) return '#FFFFFF';
  const r = parseInt(hexColor.slice(1, 3), 16);
  const g = parseInt(hexColor.slice(3, 5), 16);
  const b = parseInt(hexColor.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0F172A' : '#FFFFFF';
}

export function csvEscape(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>): void {
  const lines = [
    headers.map(csvEscape).join(','),
    ...rows.map((row) => row.map(csvEscape).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
