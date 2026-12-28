import { createInitialSeedState } from '../data/seedData';
import { EHMPState } from '../types/ehmp';

/**
 * Local demonstration persistence adapter.
 *
 * Future integration seam:
 * Replace loadState / saveState calls with NestJS REST API repository services
 * backed by PostgreSQL + Prisma multi-tenant schemas.
 */
const STORAGE_KEY = 'ehmp_control_centre_demo_v1';

export function loadEHMPState(): EHMPState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createInitialSeedState();
      saveEHMPState(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<EHMPState>;
    if (!parsed || !Array.isArray(parsed.hospitals) || !Array.isArray(parsed.plans)) {
      const seed = createInitialSeedState();
      saveEHMPState(seed);
      return seed;
    }
    return {
      ...createInitialSeedState(),
      ...parsed,
    };
  } catch {
    return createInitialSeedState();
  }
}

export function saveEHMPState(state: EHMPState): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearEHMPState(): EHMPState {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage access issues
  }
  const fresh = createInitialSeedState();
  saveEHMPState(fresh);
  return fresh;
}
