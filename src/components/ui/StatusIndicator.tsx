import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  PauseCircle,
  Wrench,
  XCircle,
} from 'lucide-react';

type KnownStatus =
  | 'active'
  | 'healthy'
  | 'connected'
  | 'trial'
  | 'invited'
  | 'pending'
  | 'pending_setup'
  | 'expiring'
  | 'expiring_soon'
  | 'degraded'
  | 'intermittent'
  | 'maintenance'
  | 'suspended'
  | 'past_due'
  | 'disabled'
  | 'revoked'
  | 'cancelled'
  | 'offline'
  | 'disconnected'
  | 'legacy'
  | 'draft';

const STATUS_MAP: Record<
  KnownStatus,
  { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  active: { label: 'Active', colorClass: 'text-emerald-700', Icon: CheckCircle2 },
  healthy: { label: 'Healthy', colorClass: 'text-emerald-700', Icon: CheckCircle2 },
  connected: { label: 'Connected', colorClass: 'text-emerald-700', Icon: CheckCircle2 },
  trial: { label: 'Trial', colorClass: 'text-[#14171D]', Icon: Clock },
  invited: { label: 'Invited', colorClass: 'text-[#14171D]', Icon: Clock },
  pending: { label: 'Pending', colorClass: 'text-amber-700', Icon: Clock },
  pending_setup: { label: 'Pending setup', colorClass: 'text-amber-700', Icon: Clock },
  expiring: { label: 'Expiring', colorClass: 'text-amber-700', Icon: AlertTriangle },
  expiring_soon: { label: 'Expiring soon', colorClass: 'text-amber-700', Icon: AlertTriangle },
  degraded: { label: 'Degraded', colorClass: 'text-amber-700', Icon: AlertTriangle },
  intermittent: { label: 'Intermittent', colorClass: 'text-amber-700', Icon: AlertTriangle },
  maintenance: { label: 'Maintenance', colorClass: 'text-slate-700', Icon: Wrench },
  suspended: { label: 'Suspended', colorClass: 'text-[#C81D1A]', Icon: PauseCircle },
  past_due: { label: 'Past due', colorClass: 'text-[#C81D1A]', Icon: AlertCircle },
  disabled: { label: 'Disabled', colorClass: 'text-slate-600', Icon: XCircle },
  revoked: { label: 'Revoked', colorClass: 'text-[#C81D1A]', Icon: XCircle },
  cancelled: { label: 'Cancelled', colorClass: 'text-slate-600', Icon: XCircle },
  offline: { label: 'Offline', colorClass: 'text-[#C81D1A]', Icon: XCircle },
  disconnected: { label: 'Disconnected', colorClass: 'text-[#C81D1A]', Icon: XCircle },
  legacy: { label: 'Legacy', colorClass: 'text-slate-600', Icon: Clock },
  draft: { label: 'Draft', colorClass: 'text-slate-600', Icon: Clock },
};

interface StatusIndicatorProps {
  status: string;
  customLabel?: string;
  compact?: boolean;
}

/**
 * Unboxed semantic status indicator with icon + explicit text label
 * (WCAG accessible — never signals state by color alone or uses loud pills).
 */
export function StatusIndicator({ status, customLabel, compact = false }: StatusIndicatorProps) {
  const key = status.toLowerCase() as KnownStatus;
  const config = STATUS_MAP[key] ?? {
    label: status.replace(/_/g, ' '),
    colorClass: 'text-slate-700',
    Icon: AlertCircle,
  };
  const { Icon } = config;

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${
        compact ? 'text-xs' : 'text-[13px]'
      } ${config.colorClass}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span className="capitalize">{customLabel ?? config.label}</span>
    </span>
  );
}
