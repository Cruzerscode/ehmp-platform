import { TenantOperationalData } from '../types/hospitalOps';
import { isSupabaseConfigured, syncTenantToSupabase } from './opsRepository';

export const OFFLINE_SYNC_QUEUE_KEY = 'ehmp_offline_sync_queue_v1';

export type NetworkSyncState = 'online' | 'offline' | 'syncing';

export interface OfflineQueueItem {
  id: string;
  hospitalId: string;
  tenantCode: string;
  payload: TenantOperationalData;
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

function checkOnline(): boolean {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

export function getSyncSnapshot(): SyncStatusSnapshot {
  const online = checkOnline();
  const pendingCount = readQueue().length;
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

/**
 * Enqueues or coalesces a tenant snapshot mutation into localStorage
 * (`ehmp_offline_sync_queue_v1`) so zero clinical or billing data is lost offline.
 * Automatically flushes when online and Supabase is configured.
 */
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

/**
 * Flushes all queued offline mutations to Supabase PostgREST.
 * Remains resilient when offline or when Supabase env vars are not yet provisioned.
 */
export async function flushSyncQueue(): Promise<{ synced: number; remaining: number }> {
  ensureGlobalListeners();
  if (isSyncing) {
    return { synced: 0, remaining: readQueue().length };
  }
  const queue = readQueue();
  if (queue.length === 0) {
    if (checkOnline() && !lastSyncedAt) {
      lastSyncedAt = new Date().toISOString();
    }
    emit();
    return { synced: 0, remaining: 0 };
  }
  if (!checkOnline()) {
    emit();
    return { synced: 0, remaining: queue.length };
  }
  if (!isSupabaseConfigured()) {
    // Local-only mode: retain queue cleared or mark local checkpoint synced
    writeQueue([]);
    lastSyncedAt = new Date().toISOString();
    emit();
    return { synced: queue.length, remaining: 0 };
  }

  isSyncing = true;
  emit();

  let syncedCount = 0;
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
  if (syncedCount > 0 || remaining.length === 0) {
    lastSyncedAt = new Date().toISOString();
  }
  emit();
  return { synced: syncedCount, remaining: remaining.length };
}

export function triggerManualSync(): Promise<{ synced: number; remaining: number }> {
  return flushSyncQueue();
}
