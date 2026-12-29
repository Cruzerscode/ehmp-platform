export type NavSection =
  | 'overview'
  | 'hospitals'
  | 'subscriptions'
  | 'licenses'
  | 'deployments'
  | 'modules'
  | 'branding'
  | 'users'
  | 'activity'
  | 'settings';

export type HospitalStatus = 'active' | 'trial' | 'suspended' | 'pending';

export type HospitalType =
  | 'Tertiary Referral Hospital'
  | 'General Hospital'
  | 'Specialist Medical Centre'
  | 'Teaching Hospital'
  | 'Community Clinic Network'
  | 'Diagnostic & Surgical Centre';

export type DeploymentType = 'cloud' | 'on-premise' | 'hybrid';

export type SubscriptionStatus = 'active' | 'trial' | 'past_due' | 'expiring_soon' | 'cancelled';

export type BillingCycle = 'monthly' | 'annual';

export type DeploymentHealth = 'healthy' | 'degraded' | 'maintenance' | 'offline';

export type ConnectionStatus = 'connected' | 'intermittent' | 'disconnected' | 'pending_setup';

export type LicenseStatus = 'active' | 'expiring' | 'revoked' | 'suspended';

export type PlatformRole =
  | 'Super Administrator'
  | 'Operations Manager'
  | 'Billing Administrator'
  | 'Deployment Engineer'
  | 'Compliance Auditor';

export type ActivityCategory =
  | 'hospital'
  | 'subscription'
  | 'branding'
  | 'module'
  | 'deployment'
  | 'license'
  | 'user'
  | 'settings';

export interface HospitalBranding {
  displayName: string;
  tagline: string;
  logoDataUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  supportEmail: string;
  loginHeadline: string;
  loginSubtext: string;
}

export interface HospitalAdministrator {
  id: string;
  name: string;
  email: string;
  role: 'Primary Administrator' | 'IT Lead' | 'Medical Director' | 'Finance Controller';
  status: 'active' | 'invited' | 'disabled';
  lastLogin: string | null;
  phone?: string;
}

export interface HospitalRecord {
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
  website: string;
  status: HospitalStatus;
  deploymentType: DeploymentType;
  planId: string;
  billingCycle: BillingCycle;
  customBillingAmount?: number;
  subscriptionStatus: SubscriptionStatus;
  registrationDate: string; // ISO date
  renewalDate: string; // ISO date
  enabledModuleIds: string[];
  branding: HospitalBranding;
  administrators: HospitalAdministrator[];
  bedCapacity: number;
  occupiedBedsCount?: number;
  activeUsersCount: number;
  storageUsedGb: number;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  code: string;
  targetAudience: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  trialDays: number;
  maxUsers: number;
  maxStorageGb: number;
  maxFacilities: number;
  entitledModuleIds: string[];
  status: 'active' | 'legacy' | 'draft';
  supportTier: string;
}

export interface LicenseRecord {
  id: string;
  licenseKey: string;
  hospitalId: string;
  planId: string;
  deploymentType: DeploymentType;
  issuedDate: string;
  expiryDate: string;
  maxSeats: number;
  usedSeats: number;
  status: LicenseStatus;
  notes: string;
}

export interface DeploymentRecord {
  id: string;
  hospitalId: string;
  environmentName: string;
  type: DeploymentType;
  regionOrSite: string;
  appVersion: string;
  health: DeploymentHealth;
  connectionStatus: ConnectionStatus;
  lastSyncAt: string;
  uptimePercent: number;
  databaseSchemaVersion: string;
  notes: string;
}

export type ModuleCategory =
  | 'Clinical Core'
  | 'Patient Services'
  | 'Diagnostics & Ancillary'
  | 'Operations & Finance'
  | 'Analytics & Access';

export interface HospitalModule {
  id: string;
  name: string;
  code: string;
  category: ModuleCategory;
  description: string;
  version: string;
  globallyEnabled: boolean;
  isCore: boolean;
  monthlyAddonPrice: number;
  dependencies: string[];
}

export interface PlatformUser {
  id: string;
  name: string;
  email: string;
  role: PlatformRole;
  department: string;
  avatarUrl?: string | null;
  status: 'active' | 'invited' | 'suspended';
  mfaEnabled: boolean;
  lastActive: string | null;
  createdAt: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: string;
  category: ActivityCategory;
  action: string;
  targetName: string;
  targetId?: string;
  details: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface PlatformAlert {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  type: 'subscription' | 'deployment' | 'trial' | 'license';
  severity: 'warning' | 'critical' | 'info';
  targetSection: NavSection;
  targetId?: string;
  read: boolean;
}

export interface PlatformSettings {
  platformName: string;
  operatorOrganization: string;
  supportEmail: string;
  defaultCurrency: string;
  defaultTimezone: string;
  defaultTrialDays: number;
  enforceMfaForHospitals: boolean;
  dataRetentionYears: number;
  maintenanceBannerEnabled: boolean;
  maintenanceBannerMessage: string;
  defaultAppVersion: string;
}

export interface EHMPState {
  hospitals: HospitalRecord[];
  plans: SubscriptionPlan[];
  licenses: LicenseRecord[];
  deployments: DeploymentRecord[];
  modules: HospitalModule[];
  users: PlatformUser[];
  activityLogs: ActivityLogEntry[];
  alerts: PlatformAlert[];
  settings: PlatformSettings;
  lastResetAt: string;
}

export interface HospitalFormValues {
  name: string;
  type: HospitalType;
  logoDataUrl: string | null;
  email: string;
  telephone: string;
  address: string;
  country: string;
  state: string;
  city: string;
  currency: string;
  timezone: string;
  website: string;
  deploymentType: DeploymentType;
  planId: string;
  billingCycle: BillingCycle;
  customBillingAmount?: number;
  enabledModuleIds: string[];
  initialAdminName: string;
  initialAdminEmail: string;
  bedCapacity: number;
  status?: HospitalStatus;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}

export interface RevenueTrendPoint {
  month: string;
  mrr: number;
  newHospitals: number;
  totalHospitals: number;
  churned: number;
}
