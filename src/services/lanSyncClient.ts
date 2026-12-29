import { EHMPState } from '../types/ehmp';
import { HospitalOpsStoreMap } from '../types/hospitalOps';

export interface LanInfoPayload {
  mode: 'lan';
  port: number;
  hostIps: string[];
  urls: string[];
  version: number;
  updatedAt: string | null;
}

export interface LanSyncSnapshot {
  connected: boolean;
  probing: boolean;
  syncing: boolean;
  hostIps: string[];
  urls: string[];
  port: number;
  version: number;
  updatedAt: string | null;
  lastSyncedAt: string | null;
  clientId: string;
}

interface LanStateResponse {
  exists: boolean;
  version: number;
  updatedAt: string | null;
  sourceClientId: string | null;
  controlPlane: EHMPState | null;
  hospitalOps: HospitalOpsStoreMap | null;
}

type StatusListener = (snapshot: LanSyncSnapshot) => void;
type PullControlPlaneHandler = (remote: EHMPState) => void;
type PullHospitalOpsHandler = (remote: HospitalOpsStoreMap) => void;

const CLIENT_ID_STORAGE_KEY = 'multiv8x_lan_client_id';
const POLL_INTERVAL_MS = 3000;
const PUSH_DEBOUNCE_MS = 450;

function getOrCreateClientId(): string {
  try {
    const existing = window.sessionStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing) return existing;
    const generated = `client-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    window.sessionStorage.setItem(CLIENT_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `client-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

let clientId = 'client-boot';
let snapshot: LanSyncSnapshot = {
  connected: false,
  probing: false,
  syncing: false,
  hostIps: [],
  urls: [],
  port: 3000,
  version: 0,
  updatedAt: null,
  lastSyncedAt: null,
  clientId,
};

let initialized = false;
let pollTimer: number | null = null;
let pushTimer: number | null = null;
let lastKnownVersion = 0;
let pendingControlPlane: EHMPState | null | undefined = undefined;
let pendingHospitalOps: HospitalOpsStoreMap | null | undefined = undefined;
let inFlightPush = false;
let inFlightPull = false;

const statusListeners = new Set<StatusListener>();
const controlPlaneHandlers = new Set<PullControlPlaneHandler>();
const hospitalOpsHandlers = new Set<PullHospitalOpsHandler>();

function emitSnapshot(patch: Partial<LanSyncSnapshot>): void {
  snapshot = { ...snapshot, ...patch };
  statusListeners.forEach((listener) => listener(snapshot));
}

export function getLanSyncSnapshot(): LanSyncSnapshot {
  return snapshot;
}

export function subscribeLanSyncStatus(listener: StatusListener): () => void {
  statusListeners.add(listener);
  listener(snapshot);
  ensureLanSyncInitialized();
  return () => {
    statusListeners.delete(listener);
  };
}

export function registerLanControlPlanePull(handler: PullControlPlaneHandler): () => void {
  controlPlaneHandlers.add(handler);
  ensureLanSyncInitialized();
  return () => {
    controlPlaneHandlers.delete(handler);
  };
}

export function registerLanHospitalOpsPull(handler: PullHospitalOpsHandler): () => void {
  hospitalOpsHandlers.add(handler);
  ensureLanSyncInitialized();
  return () => {
    hospitalOpsHandlers.delete(handler);
  };
}

async function fetchJsonWithTimeout<T>(url: string, init?: RequestInit, timeoutMs = 2500): Promise<T | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function pullRemoteState(forceApply = false): Promise<void> {
  if (!snapshot.connected || inFlightPull || inFlightPush) return;
  inFlightPull = true;
  try {
    const remote = await fetchJsonWithTimeout<LanStateResponse>('/api/state', { cache: 'no-store' });
    if (!remote) {
      emitSnapshot({ connected: false, syncing: false });
      return;
    }
    const isNewer = remote.version > lastKnownVersion;
    const fromOtherClient = !remote.sourceClientId || remote.sourceClientId !== clientId;
    if ((forceApply || (isNewer && fromOtherClient)) && remote.exists) {
      if (remote.controlPlane && pendingControlPlane === undefined) {
        controlPlaneHandlers.forEach((fn) => fn(remote.controlPlane as EHMPState));
      }
      if (remote.hospitalOps && pendingHospitalOps === undefined) {
        hospitalOpsHandlers.forEach((fn) => fn(remote.hospitalOps as HospitalOpsStoreMap));
      }
    }
    if (remote.version >= lastKnownVersion) {
      lastKnownVersion = remote.version;
    }
    emitSnapshot({
      connected: true,
      version: remote.version,
      updatedAt: remote.updatedAt,
      lastSyncedAt: new Date().toISOString(),
    });
  } finally {
    inFlightPull = false;
  }
}

async function flushPendingPush(): Promise<void> {
  if (!snapshot.connected || inFlightPush) return;
  if (pendingControlPlane === undefined && pendingHospitalOps === undefined) return;

  const payload: {
    sourceClientId: string;
    controlPlane?: EHMPState;
    hospitalOps?: HospitalOpsStoreMap;
  } = { sourceClientId: clientId };

  const sentCp = pendingControlPlane;
  const sentOps = pendingHospitalOps;
  if (sentCp) payload.controlPlane = sentCp;
  if (sentOps) payload.hospitalOps = sentOps;

  pendingControlPlane = undefined;
  pendingHospitalOps = undefined;
  inFlightPush = true;
  emitSnapshot({ syncing: true });

  try {
    const result = await fetchJsonWithTimeout<{ ok: boolean; version?: number; updatedAt?: string }>(
      '/api/state',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      5000
    );

    if (result && result.ok) {
      if (typeof result.version === 'number') {
        lastKnownVersion = Math.max(lastKnownVersion, result.version);
      }
      emitSnapshot({
        connected: true,
        syncing: false,
        version: lastKnownVersion,
        updatedAt: result.updatedAt ?? new Date().toISOString(),
        lastSyncedAt: new Date().toISOString(),
      });
    } else {
      emitSnapshot({ syncing: false });
    }
  } finally {
    inFlightPush = false;
    if (pendingControlPlane !== undefined || pendingHospitalOps !== undefined) {
      schedulePush();
    }
  }
}

function schedulePush(): void {
  if (!snapshot.connected) return;
  if (pushTimer !== null) {
    window.clearTimeout(pushTimer);
  }
  pushTimer = window.setTimeout(() => {
    pushTimer = null;
    void flushPendingPush();
  }, PUSH_DEBOUNCE_MS);
}

export function pushControlPlaneToLan(state: EHMPState): void {
  if (!snapshot.connected) return;
  pendingControlPlane = state;
  schedulePush();
}

export function pushHospitalOpsToLan(store: HospitalOpsStoreMap): void {
  if (!snapshot.connected) return;
  pendingHospitalOps = store;
  schedulePush();
}

export async function probeAndRefreshLanSync(forcePull = false): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  emitSnapshot({ probing: true });
  const info = await fetchJsonWithTimeout<LanInfoPayload>('/api/lan-info', { cache: 'no-store' }, 2000);
  if (!info || info.mode !== 'lan') {
    emitSnapshot({
      connected: false,
      probing: false,
      syncing: false,
    });
    return false;
  }

  emitSnapshot({
    connected: true,
    probing: false,
    hostIps: Array.isArray(info.hostIps) ? info.hostIps : [],
    urls: Array.isArray(info.urls) ? info.urls : [],
    port: info.port || 3000,
    version: typeof info.version === 'number' ? info.version : lastKnownVersion,
    updatedAt: info.updatedAt ?? null,
  });

  await pullRemoteState(forcePull || lastKnownVersion === 0);
  return true;
}

export function ensureLanSyncInitialized(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  clientId = getOrCreateClientId();
  snapshot = { ...snapshot, clientId };

  void probeAndRefreshLanSync(true);

  pollTimer = window.setInterval(() => {
    if (snapshot.connected) {
      void pullRemoteState(false);
    }
  }, POLL_INTERVAL_MS);

  window.addEventListener('online', () => {
    void probeAndRefreshLanSync(false);
  });

  window.addEventListener('beforeunload', () => {
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
    }
    if (pushTimer !== null) {
      window.clearTimeout(pushTimer);
    }
  });
}
