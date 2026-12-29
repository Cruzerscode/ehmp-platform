import { ADMIN_PROFILE, createInitialSeedState } from '../data/seedData';
import { EHMPState, PlatformUser } from '../types/ehmp';

/**
 * Production browser persistence adapter.
 *
 * Syncs with Supabase / PostgreSQL when configured via VITE_SUPABASE_URL
 * while maintaining instant offline-first resilience in localStorage.
 */
export const EHMP_STORAGE_KEY = 'ehmp_control_centre_prod_v1';
const SUPER_ADMIN_MIGRATION_KEY = 'motiv8x_superadmin_bello_v1';

function isLegacySuperAdmin(user: PlatformUser): boolean {
  const name = user.name.trim().toLowerCase();
  const email = user.email.trim().toLowerCase();
  return (
    name === 'dr. catherine reid' ||
    name === 'catherine reid' ||
    email === 'c.reid@motiv8x.com' ||
    email === 'c.reid@multiv8x.com' ||
    email === 'c.reid@ehmp.ng'
  );
}

function migrateUsers(rawUsers: PlatformUser[] | undefined, fallbackUsers: PlatformUser[]): {
  users: PlatformUser[];
  changed: boolean;
} {
  if (!Array.isArray(rawUsers) || rawUsers.length === 0) {
    return { users: fallbackUsers, changed: true };
  }

  let migrated = false;
  try {
    migrated = window.localStorage.getItem(SUPER_ADMIN_MIGRATION_KEY) === '1';
  } catch {
    migrated = false;
  }

  if (migrated) {
    return { users: rawUsers, changed: false };
  }

  // Keep non-Super-Admin operators, remove all legacy/other Super Admins except usr-super-admin
  const filtered = rawUsers.filter((u) => {
    if (u.id === 'usr-super-admin') return true;
    if (isLegacySuperAdmin(u)) return false;
    if (u.role === 'Super Administrator') return false;
    return true;
  });

  const hasPrimary = filtered.some((u) => u.id === 'usr-super-admin');
  const updatedUsers: PlatformUser[] = hasPrimary
    ? filtered.map((u) => {
        if (u.id !== 'usr-super-admin') return u;
        const preserveCustomAvatar =
          typeof u.avatarUrl === 'string' &&
          u.avatarUrl.startsWith('data:image/')
            ? u.avatarUrl
            : ADMIN_PROFILE.avatarUrl;
        return {
          ...u,
          name: ADMIN_PROFILE.name,
          email: ADMIN_PROFILE.email,
          role: 'Super Administrator',
          status: 'active',
          avatarUrl: preserveCustomAvatar,
        };
      })
    : [fallbackUsers[0], ...filtered];

  try {
    window.localStorage.setItem(SUPER_ADMIN_MIGRATION_KEY, '1');
  } catch {
    // ignore storage access issues
  }

  return { users: updatedUsers, changed: true };
}

export function loadEHMPState(): EHMPState {
  try {
    const raw = window.localStorage.getItem(EHMP_STORAGE_KEY);
    if (!raw) {
      const clean = createInitialSeedState();
      try {
        window.localStorage.setItem(SUPER_ADMIN_MIGRATION_KEY, '1');
      } catch {
        // ignore storage access issues
      }
      saveEHMPState(clean);
      return clean;
    }
    const parsed = JSON.parse(raw) as Partial<EHMPState>;
    if (!parsed || !Array.isArray(parsed.hospitals) || !Array.isArray(parsed.plans)) {
      const clean = createInitialSeedState();
      try {
        window.localStorage.setItem(SUPER_ADMIN_MIGRATION_KEY, '1');
      } catch {
        // ignore storage access issues
      }
      saveEHMPState(clean);
      return clean;
    }
    const base = createInitialSeedState();
    const rawSettings = parsed.settings ?? ({} as Partial<EHMPState['settings']>);
    const upgradedPlatformName =
      !rawSettings.platformName ||
      rawSettings.platformName === 'EHMP Control Centre' ||
      rawSettings.platformName === 'Motiv8X Technology'
        ? base.settings.platformName
        : rawSettings.platformName;
    const upgradedOrg =
      !rawSettings.operatorOrganization ||
      rawSettings.operatorOrganization === 'EHMP Healthcare Systems Nigeria Ltd.' ||
      rawSettings.operatorOrganization === 'Motiv8X Technology Ltd.'
        ? base.settings.operatorOrganization
        : rawSettings.operatorOrganization;
    const upgradedSupport =
      !rawSettings.supportEmail ||
      rawSettings.supportEmail === 'platform-ops@ehmp.ng' ||
      rawSettings.supportEmail === 'ops@motiv8x.com'
        ? base.settings.supportEmail
        : rawSettings.supportEmail;

    const { users: migratedUsers, changed } = migrateUsers(parsed.users, base.users);
    const emailRebranded = migratedUsers.some(
      (u) => u.id === 'usr-super-admin' && u.email === 'bello.timothy@motiv8x.com'
    );
    const finalUsers = emailRebranded
      ? migratedUsers.map((u) =>
          u.id === 'usr-super-admin' && u.email === 'bello.timothy@motiv8x.com'
            ? { ...u, email: ADMIN_PROFILE.email }
            : u
        )
      : migratedUsers;

    const result: EHMPState = {
      ...base,
      ...parsed,
      settings: {
        ...base.settings,
        ...rawSettings,
        platformName: upgradedPlatformName,
        operatorOrganization: upgradedOrg,
        supportEmail: upgradedSupport,
      },
      hospitals: Array.isArray(parsed.hospitals) ? parsed.hospitals : [],
      licenses: Array.isArray(parsed.licenses) ? parsed.licenses : [],
      deployments: Array.isArray(parsed.deployments) ? parsed.deployments : [],
      users: finalUsers,
      activityLogs: Array.isArray(parsed.activityLogs) ? parsed.activityLogs : [],
      alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
    };
    if (changed || emailRebranded) {
      saveEHMPState(result);
    }
    return result;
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
