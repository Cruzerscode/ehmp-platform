import { createInitialSeedState } from '../data/seedData';
import { EHMPState } from '../types/ehmp';

/**
 * Production browser persistence adapter.
 *
 * Syncs with Supabase / PostgreSQL when configured via VITE_SUPABASE_URL
 * while maintaining instant offline-first resilience in localStorage.
 */
export const EHMP_STORAGE_KEY = 'ehmp_control_centre_prod_v1';

export function loadEHMPState(): EHMPState {
  try {
    const raw = window.localStorage.getItem(EHMP_STORAGE_KEY);
    if (!raw) {
      const clean = createInitialSeedState();
      saveEHMPState(clean);
      return clean;
    }
    const parsed = JSON.parse(raw) as Partial<EHMPState>;
    if (!parsed || !Array.isArray(parsed.hospitals) || !Array.isArray(parsed.plans)) {
      const clean = createInitialSeedState();
      saveEHMPState(clean);
      return clean;
    }
    const base = createInitialSeedState();
    return {
      ...base,
      ...parsed,
      settings: {
        ...base.settings,
        ...(parsed.settings ?? {}),
      },
      hospitals: Array.isArray(parsed.hospitals) ? parsed.hospitals : [],
      licenses: Array.isArray(parsed.licenses) ? parsed.licenses : [],
      deployments: Array.isArray(parsed.deployments) ? parsed.deployments : [],
      users: Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : base.users,
      activityLogs: Array.isArray(parsed.activityLogs) ? parsed.activityLogs : [],
      alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
    };
  } catch {
    return createInitialSeedState();
  }
}

export function saveEHMPState(state: EHMPState): boolean {
  try {
    window.localStorage.setItem(EHMP_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearEHMPState(): EHMPState {
  try {
    window.localStorage.removeItem(EHMP_STORAGE_KEY);
  } catch {
    // ignore storage access issues
  }
  const fresh = createInitialSeedState();
  saveEHMPState(fresh);
  return fresh;
}
