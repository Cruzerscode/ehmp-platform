import { EHMPState } from '../types/ehmp';
import { TenantOperationalData } from '../types/hospitalOps';
import {
  deleteHospitalFromSupabase,
  isSupabaseConfigured,
  syncControlPlaneStateToSupabase,
  syncTenantToSupabase,
} from './opsRepository';

export const OFFLINE_SYNC_QUEUE_KEY = 'ehmp_offline_sync_queue_v1';
export const CONTROL_PLANE_SYNC_QUEUE_KEY = 'ehmp_control_plane_sync_queue_v1';

export type NetworkSyncState = 'online' | 'offline' | 'syncing';

export interface OfflineQueueItem {
  id: string;
  hospitalId: string;
  tenantCode: string;
  payload: TenantOperationalData;
  queuedAt: string;
  attempts: number;
}

interface PendingControlPlaneSync {
  state: EHMPState;
  deletedHospitalIds: string[];
  queuedAt: string;
  attempts: number;
}

export interface SyncStatusSnapshot {
  isOnline: boolean;
  status: NetworkSyncState;
  pendingCount: number;
  lastSyncedAt: string | null;
  supabaseConfigured: boolean;
}

type SyncListener = (snapshot: SyncStatusSnapshot) => void;

const listeners = new Set<SyncListener>();
let isSyncing = false;
let lastSyncedAt: string | null = null;
let initialized = false;

function readQueue(): OfflineQueueItem[] {
  try {
    const raw = window.localStorage.getItem(OFFLINE_SYNC_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as OfflineQueueItem[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(items: OfflineQueueItem[]): void {
  try {
    window.localStorage.setItem(OFFLINE_SYNC_QUEUE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota limits
  }
}

function readControlPlanePending(): PendingControlPlaneSync | null {
  try {
    const raw = window.localStorage.getItem(CONTROL_PLANE_SYNC_QUEUE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingControlPlaneSync;
    if (!parsed || !parsed.state) return null;
    return {
      state: parsed.state,
      deletedHospitalIds: Array.isArray(parsed.deletedHospitalIds) ? parsed.deletedHospitalIds : [],
      queuedAt: parsed.queuedAt || new Date().toISOString(),
      attempts: Number(parsed.attempts) || 0,
    };
  } catch {
    return null;
  }
}

function writeControlPlanePending(pending: PendingControlPlaneSync | null): void {
  try {
    if (!pending) {
      window.localStorage.removeItem(CONTROL_PLANE_SYNC_QUEUE_KEY);
    } else {
      window.localStorage.setItem(CONTROL_PLANE_SYNC_QUEUE_KEY, JSON.stringify(pending));
    }
  } catch {
    // ignore storage quota limits
  }
}

function checkOnline(): boolean {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

export function getPendingHospitalIds(): Set<string> {
  return new Set(readQueue().map((item) => item.hospitalId));
}

export function hasPendingControlPlaneSync(): boolean {
  return Boolean(readControlPlanePending());
}

export function getSyncSnapshot(): SyncStatusSnapshot {
  const online = checkOnline();
  const pendingCount = readQueue().length + (readControlPlanePending() ? 1 : 0);
  const status: NetworkSyncState = !online ? 'offline' : isSyncing ? 'syncing' : 'online';
  return {
    isOnline: online,
    status,
    pendingCount,
    lastSyncedAt,
    supabaseConfigured: isSupabaseConfigured(),
  };
}

function emit(): void {
  const snap = getSyncSnapshot();
  listeners.forEach((cb) => cb(snap));
}

function ensureGlobalListeners(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  window.addEventListener('online', () => {
    emit();
    void flushSyncQueue();
  });
  window.addEventListener('offline', () => {
    emit();
  });
}

export function subscribeSyncStatus(listener: SyncListener): () => void {
  ensureGlobalListeners();
  listeners.add(listener);
  listener(getSyncSnapshot());
  return () => {
    listeners.delete(listener);
  };
}

export function enqueueOfflineMutation(hospitalId: string, payload: TenantOperationalData): void {
  ensureGlobalListeners();
  const queue = readQueue();
  const filtered = queue.filter((item) => item.hospitalId !== hospitalId);
  filtered.push({
    id: `sync-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    hospitalId,
    tenantCode: payload.tenantCode,
    payload,
    queuedAt: new Date().toISOString(),
    attempts: 0,
  });
  writeQueue(filtered);

  if (checkOnline() && isSupabaseConfigured()) {
    void flushSyncQueue();
  } else {
    emit();
  }
}

export function enqueueControlPlaneSync(state: EHMPState, deletedHospitalId?: string): void {
  ensureGlobalListeners();
  const existing = readControlPlanePending();
  const deletedHospitalIds = Array.from(
    new Set([
      ...(existing?.deletedHospitalIds ?? []),
      ...(deletedHospitalId ? [deletedHospitalId] : []),
    ])
  );

  writeControlPlanePending({
    state,
    deletedHospitalIds,
    queuedAt: new Date().toISOString(),
    attempts: 0,
  });

  if (checkOnline() && isSupabaseConfigured()) {
    void flushSyncQueue();
  } else {
    emit();
  }
}

export async function flushSyncQueue(): Promise<{ synced: number; remaining: number }> {
  ensureGlobalListeners();
  if (isSyncing) {
    return {
      synced: 0,
      remaining: readQueue().length + (readControlPlanePending() ? 1 : 0),
    };
  }

  const queue = readQueue();
  const controlPending = readControlPlanePending();

  if (queue.length === 0 && !controlPending) {
    if (checkOnline() && !lastSyncedAt) {
      lastSyncedAt = new Date().toISOString();
    }
    emit();
    return { synced: 0, remaining: 0 };
  }

  if (!checkOnline()) {
    emit();
    return { synced: 0, remaining: queue.length + (controlPending ? 1 : 0) };
  }

  if (!isSupabaseConfigured()) {
    writeQueue([]);
    writeControlPlanePending(null);
    lastSyncedAt = new Date().toISOString();
    emit();
    return { synced: queue.length + (controlPending ? 1 : 0), remaining: 0 };
  }

  isSyncing = true;
  emit();

  let syncedCount = 0;
  let controlRemaining = 0;

  // 1. Flush Control Plane state & deletions first so foreign keys for hospitals exist
  if (controlPending) {
    try {
      const remainingDeletes: string[] = [];
      for (const delId of controlPending.deletedHospitalIds) {
        const deleted = await deleteHospitalFromSupabase(delId);
        if (!deleted) remainingDeletes.push(delId);
      }

      const cpResult = await syncControlPlaneStateToSupabase(controlPending.state);
      if (cpResult.synced && remainingDeletes.length === 0) {
        writeControlPlanePending(null);
        syncedCount += 1;
      } else {
        writeControlPlanePending({
          ...controlPending,
          deletedHospitalIds: remainingDeletes,
          attempts: controlPending.attempts + 1,
        });
        controlRemaining = 1;
      }
    } catch {
      writeControlPlanePending({
        ...controlPending,
        attempts: controlPending.attempts + 1,
      });
      controlRemaining = 1;
    }
  }

  // 2. Flush Hospital Workspace tenant snapshots
  const remaining: OfflineQueueItem[] = [];
  for (const item of queue) {
    try {
      const result = await syncTenantToSupabase(item.hospitalId, item.payload);
      if (result.synced) {
        syncedCount += 1;
      } else {
        remaining.push({ ...item, attempts: item.attempts + 1 });
      }
    } catch {
      remaining.push({ ...item, attempts: item.attempts + 1 });
    }
  }

  writeQueue(remaining);
  isSyncing = false;

  const totalRemaining = remaining.length + controlRemaining;
  if (syncedCount > 0 || totalRemaining === 0) {
    lastSyncedAt = new Date().toISOString();
  }
  emit();
  return { synced: syncedCount, remaining: totalRemaining };
}

export function triggerManualSync(): Promise<{ synced: number; remaining: number }> {
  return flushSyncQueue();
}
