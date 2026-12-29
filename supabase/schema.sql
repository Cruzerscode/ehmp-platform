-- =============================================================================
-- EHMP — Enterprise Hospital Management Platform
-- Production Multi-Tenant Supabase (PostgreSQL) Schema & RLS Migration
-- =============================================================================
-- Applies strict tenant isolation on every operational table via `hospital_id`
-- and PostgreSQL Row-Level Security (RLS) policies keyed to JWT claims.
--
-- Expected JWT claim structure:
--   {
--     "role": "authenticated",
--     "hospital_id": "<hospital-uuid-or-id>",
--     "app_role": "hospital_admin" | "doctor" | "nurse" | "pharmacist"
--                | "lab_scientist" | "receptionist_cashier" | "super_admin"
--   }
--
-- Compatible with Supabase SQL Editor and `supabase db push` migrations.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- Utility Functions
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.current_hospital_id()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(auth.jwt() ->> 'hospital_id', ''),
    NULLIF(auth.jwt() -> 'app_metadata' ->> 'hospital_id', '')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_platform_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    (auth.jwt() ->> 'app_role') = 'super_admin'
    OR (auth.jwt() -> 'app_metadata' ->> 'app_role') = 'super_admin',
    FALSE
  );
$$;

-- -----------------------------------------------------------------------------
-- 1. Hospitals (Tenants)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.hospitals (
  id                    TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  tenant_code           TEXT NOT NULL UNIQUE,
  name                  TEXT NOT NULL,
  facility_type         TEXT NOT NULL,
  country               TEXT NOT NULL,
  state                 TEXT,
  city                  TEXT,
  address               TEXT,
  telephone             TEXT,
  email                 TEXT,
  website               TEXT,
  timezone              TEXT NOT NULL DEFAULT 'Africa/Lagos',
  currency              TEXT NOT NULL DEFAULT 'NGN',
  status                TEXT NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active', 'trial', 'pending', 'provisioning', 'suspended', 'archived')),
  deployment_type       TEXT NOT NULL DEFAULT 'cloud'
                        CHECK (deployment_type IN ('cloud', 'hybrid', 'on-premise')),
  subscription_plan     TEXT NOT NULL DEFAULT 'plan-enterprise',
  billing_cycle         TEXT NOT NULL DEFAULT 'annual'
                        CHECK (billing_cycle IN ('monthly', 'annual')),
  custom_billing_amount NUMERIC(14, 2) CHECK (custom_billing_amount IS NULL OR custom_billing_amount >= 0),
  subscription_status   TEXT NOT NULL DEFAULT 'active'
                        CHECK (subscription_status IN ('active', 'trial', 'past_due', 'expiring_soon', 'cancelled')),
  registration_date     DATE NOT NULL DEFAULT CURRENT_DATE,
  renewal_date          DATE NOT NULL DEFAULT (CURRENT_DATE + INTERVAL '365 days')::DATE,
  bed_capacity          INTEGER NOT NULL DEFAULT 0 CHECK (bed_capacity >= 0),
  occupied_beds_count   INTEGER NOT NULL DEFAULT 0 CHECK (occupied_beds_count >= 0),
  active_users_count    INTEGER NOT NULL DEFAULT 0 CHECK (active_users_count >= 0),
  storage_used_gb       NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (storage_used_gb >= 0),
  enabled_module_ids    TEXT[] NOT NULL DEFAULT '{}',
  branding              JSONB NOT NULL DEFAULT '{}'::JSONB,
  administrators        JSONB NOT NULL DEFAULT '[]'::JSONB,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Migration-safe upgrades for existing Supabase deployments
ALTER TABLE public.hospitals ADD COLUMN IF NOT EXISTS website TEXT;
ALTER TABLE public.hospitals ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'Africa/Lagos';
ALTER TABLE public.hospitals ADD COLUMN IF NOT EXISTS deployment_type TEXT NOT NULL DEFAULT 'cloud';
ALTER TABLE public.hospitals ADD COLUMN IF NOT EXISTS billing_cycle TEXT NOT NULL DEFAULT 'annual';
ALTER TABLE public.hospitals ADD COLUMN IF NOT EXISTS custom_billing_amount NUMERIC(14, 2);
ALTER TABLE public.hospitals ADD COLUMN IF NOT EXISTS subscription_status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE public.hospitals ADD COLUMN IF NOT EXISTS registration_date DATE NOT NULL DEFAULT CURRENT_DATE;
ALTER TABLE public.hospitals ADD COLUMN IF NOT EXISTS renewal_date DATE NOT NULL DEFAULT (CURRENT_DATE + INTERVAL '365 days')::DATE;
ALTER TABLE public.hospitals ADD COLUMN IF NOT EXISTS storage_used_gb NUMERIC(12, 2) NOT NULL DEFAULT 0;
ALTER TABLE public.hospitals ADD COLUMN IF NOT EXISTS administrators JSONB NOT NULL DEFAULT '[]'::JSONB;

CREATE INDEX IF NOT EXISTS idx_hospitals_tenant_code ON public.hospitals (tenant_code);
CREATE INDEX IF NOT EXISTS idx_hospitals_status ON public.hospitals (status);
CREATE INDEX IF NOT EXISTS idx_hospitals_plan ON public.hospitals (subscription_plan);

DROP TRIGGER IF EXISTS trg_hospitals_updated_at ON public.hospitals;
CREATE TRIGGER trg_hospitals_updated_at
  BEFORE UPDATE ON public.hospitals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. Hospital Staff & RBAC Directory
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.hospital_staff (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  hospital_id    TEXT NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  auth_user_id   UUID,
  employee_code  TEXT NOT NULL,
  password       TEXT,
  full_name      TEXT NOT NULL,
  email          TEXT NOT NULL,
  phone          TEXT,
  role           TEXT NOT NULL CHECK (
                   role IN (
                     'hospital_admin',
                     'doctor',
                     'nurse',
                     'pharmacist',
                     'lab_scientist',
                     'receptionist_cashier'
                   )
                 ),
  department     TEXT NOT NULL,
  specialty      TEXT,
  shift          TEXT NOT NULL CHECK (shift IN ('Morning', 'Afternoon', 'Night', 'On-Call')),
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'on_leave', 'suspended')),
  license_number TEXT,
  joined_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (hospital_id, employee_code),
  UNIQUE (hospital_id, email)
);

-- Migration-safe column upgrade for existing Supabase deployments
ALTER TABLE public.hospital_staff ADD COLUMN IF NOT EXISTS password TEXT;

CREATE INDEX IF NOT EXISTS idx_hospital_staff_hospital_id ON public.hospital_staff (hospital_id);
CREATE INDEX IF NOT EXISTS idx_hospital_staff_employee_code ON public.hospital_staff (hospital_id, employee_code);
CREATE INDEX IF NOT EXISTS idx_hospital_staff_role ON public.hospital_staff (hospital_id, role);
CREATE INDEX IF NOT EXISTS idx_hospital_staff_auth_user ON public.hospital_staff (auth_user_id);

DROP TRIGGER IF EXISTS trg_hospital_staff_updated_at ON public.hospital_staff;
CREATE TRIGGER trg_hospital_staff_updated_at
  BEFORE UPDATE ON public.hospital_staff
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Patients & EHR Master Index
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.patients (
  id                      TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  hospital_id             TEXT NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  mrn                     TEXT NOT NULL,
  first_name              TEXT NOT NULL,
  last_name               TEXT NOT NULL,
  gender                  TEXT NOT NULL CHECK (gender IN ('Male', 'Female', 'Other')),
  date_of_birth           DATE NOT NULL,
  phone                   TEXT,
  email                   TEXT,
  address                 TEXT,
  next_of_kin_name        TEXT,
  next_of_kin_phone       TEXT,
  blood_group             TEXT CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  genotype                TEXT CHECK (genotype IN ('AA','AS','AC','SS','SC')),
  allergies               TEXT[] NOT NULL DEFAULT '{}',
  chronic_conditions      TEXT[] NOT NULL DEFAULT '{}',
  insurance_provider      TEXT NOT NULL DEFAULT 'Self-Pay'
                          CHECK (insurance_provider IN (
                            'Self-Pay',
                            'NHIA',
                            'Hygeia HMO',
                            'Reliance HMO',
                            'AXA Mansard Health',
                            'Leadway Health',
                            'Avon HMO',
                            'Total Health Trust'
                          )),
  insurance_policy_number TEXT,
  admission_status        TEXT NOT NULL DEFAULT 'outpatient'
                          CHECK (admission_status IN ('outpatient', 'admitted', 'discharged')),
  current_bed_id          TEXT,
  vitals_history          JSONB NOT NULL DEFAULT '[]'::JSONB,
  registered_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (hospital_id, mrn)
);

CREATE INDEX IF NOT EXISTS idx_patients_hospital_id ON public.patients (hospital_id);
CREATE INDEX IF NOT EXISTS idx_patients_mrn ON public.patients (hospital_id, mrn);
CREATE INDEX IF NOT EXISTS idx_patients_name ON public.patients (hospital_id, last_name, first_name);

DROP TRIGGER IF EXISTS trg_patients_updated_at ON public.patients;
CREATE TRIGGER trg_patients_updated_at
  BEFORE UPDATE ON public.patients
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Wards & Inpatient Beds
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.ward_beds (
  id                  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  hospital_id         TEXT NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  ward                TEXT NOT NULL,
  bed_code            TEXT NOT NULL,
  room_number         TEXT NOT NULL,
  daily_rate          NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (daily_rate >= 0),
  status              TEXT NOT NULL DEFAULT 'available'
                      CHECK (status IN ('available', 'occupied', 'cleaning', 'maintenance')),
  patient_id          TEXT REFERENCES public.patients(id) ON DELETE SET NULL,
  admitted_at         TIMESTAMPTZ,
  attending_doctor_id TEXT REFERENCES public.hospital_staff(id) ON DELETE SET NULL,
  admission_reason    TEXT,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (hospital_id, bed_code)
);

CREATE INDEX IF NOT EXISTS idx_ward_beds_hospital_id ON public.ward_beds (hospital_id);
CREATE INDEX IF NOT EXISTS idx_ward_beds_status ON public.ward_beds (hospital_id, status);

DROP TRIGGER IF EXISTS trg_ward_beds_updated_at ON public.ward_beds;
CREATE TRIGGER trg_ward_beds_updated_at
  BEFORE UPDATE ON public.ward_beds
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Appointments & Triage Queue
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.appointments (
  id                 TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  hospital_id        TEXT NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  queue_number       TEXT NOT NULL,
  patient_id         TEXT NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  doctor_id          TEXT NOT NULL REFERENCES public.hospital_staff(id) ON DELETE RESTRICT,
  department         TEXT NOT NULL,
  visit_type         TEXT NOT NULL,
  scheduled_date     DATE NOT NULL,
  scheduled_time     TEXT NOT NULL,
  priority           TEXT NOT NULL DEFAULT 'normal'
                     CHECK (priority IN ('normal', 'urgent', 'emergency')),
  status             TEXT NOT NULL DEFAULT 'scheduled'
                     CHECK (status IN ('scheduled', 'checked_in', 'triage_done', 'in_consultation', 'completed')),
  reason_for_visit   TEXT,
  checked_in_at      TIMESTAMPTZ,
  triaged_at         TIMESTAMPTZ,
  consult_started_at TIMESTAMPTZ,
  completed_at       TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_appointments_hospital_id ON public.appointments (hospital_id);
CREATE INDEX IF NOT EXISTS idx_appointments_schedule ON public.appointments (hospital_id, scheduled_date, status);
CREATE INDEX IF NOT EXISTS idx_appointments_patient ON public.appointments (hospital_id, patient_id);

DROP TRIGGER IF EXISTS trg_appointments_updated_at ON public.appointments;
CREATE TRIGGER trg_appointments_updated_at
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. Clinical Consultations (SOAP EMR)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.consultations (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  hospital_id     TEXT NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  patient_id      TEXT NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  appointment_id  TEXT REFERENCES public.appointments(id) ON DELETE SET NULL,
  doctor_id       TEXT NOT NULL REFERENCES public.hospital_staff(id) ON DELETE RESTRICT,
  doctor_name     TEXT NOT NULL,
  subjective      TEXT NOT NULL,
  objective       TEXT,
  assessment      TEXT,
  diagnosis_code  TEXT,
  diagnosis_name  TEXT NOT NULL,
  plan            TEXT NOT NULL,
  lab_order_ids   TEXT[] NOT NULL DEFAULT '{}',
  prescription_ids TEXT[] NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_consultations_hospital_id ON public.consultations (hospital_id);
CREATE INDEX IF NOT EXISTS idx_consultations_patient ON public.consultations (hospital_id, patient_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 7. Laboratory Orders & Verified Results
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.lab_orders (
  id                     TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  hospital_id            TEXT NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  order_number           TEXT NOT NULL,
  patient_id             TEXT NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  consultation_id        TEXT REFERENCES public.consultations(id) ON DELETE SET NULL,
  ordered_by_doctor_id   TEXT NOT NULL REFERENCES public.hospital_staff(id) ON DELETE RESTRICT,
  ordered_by_doctor_name TEXT NOT NULL,
  test_code              TEXT NOT NULL,
  test_name              TEXT NOT NULL,
  department             TEXT NOT NULL,
  priority               TEXT NOT NULL DEFAULT 'normal'
                         CHECK (priority IN ('normal', 'urgent', 'emergency')),
  price                  NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  status                 TEXT NOT NULL DEFAULT 'pending_sample'
                         CHECK (status IN ('pending_sample', 'processing', 'completed')),
  unit                   TEXT,
  reference_range        TEXT,
  result_value           TEXT,
  flag                   TEXT CHECK (flag IN ('normal', 'abnormal', 'critical')),
  scientist_notes        TEXT,
  verified_by            TEXT,
  ordered_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sample_collected_at    TIMESTAMPTZ,
  completed_at           TIMESTAMPTZ,
  UNIQUE (hospital_id, order_number)
);

CREATE INDEX IF NOT EXISTS idx_lab_orders_hospital_id ON public.lab_orders (hospital_id);
CREATE INDEX IF NOT EXISTS idx_lab_orders_status ON public.lab_orders (hospital_id, status);
CREATE INDEX IF NOT EXISTS idx_lab_orders_patient ON public.lab_orders (hospital_id, patient_id);

-- -----------------------------------------------------------------------------
-- 8. Radiology & Medical Imaging Orders
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.radiology_orders (
  id                     TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  hospital_id            TEXT NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  study_number           TEXT NOT NULL,
  patient_id             TEXT NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  consultation_id        TEXT REFERENCES public.consultations(id) ON DELETE SET NULL,
  ordered_by_doctor_id   TEXT NOT NULL REFERENCES public.hospital_staff(id) ON DELETE RESTRICT,
  ordered_by_doctor_name TEXT NOT NULL,
  modality               TEXT NOT NULL CHECK (
                           modality IN (
                             'X-Ray',
                             'Obstetric Ultrasound',
                             'Abdominal Ultrasound',
                             'CT Scan',
                             'MRI',
                             'Echocardiography'
                           )
                         ),
  study_name             TEXT NOT NULL,
  body_region            TEXT NOT NULL,
  clinical_indication    TEXT NOT NULL,
  priority               TEXT NOT NULL DEFAULT 'normal'
                         CHECK (priority IN ('normal', 'urgent', 'emergency')),
  price                  NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  status                 TEXT NOT NULL DEFAULT 'ordered'
                         CHECK (status IN ('ordered', 'imaging_in_progress', 'reported')),
  findings               TEXT,
  impression             TEXT,
  radiologist_name       TEXT,
  ordered_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at             TIMESTAMPTZ,
  reported_at            TIMESTAMPTZ,
  UNIQUE (hospital_id, study_number)
);

CREATE INDEX IF NOT EXISTS idx_radiology_orders_hospital_id ON public.radiology_orders (hospital_id);
CREATE INDEX IF NOT EXISTS idx_radiology_orders_status ON public.radiology_orders (hospital_id, status);
CREATE INDEX IF NOT EXISTS idx_radiology_orders_patient ON public.radiology_orders (hospital_id, patient_id);

-- -----------------------------------------------------------------------------
-- 9. Antenatal & Maternity Care (ANC) Enrollments
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.anc_enrollments (
  id               TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  hospital_id      TEXT NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  anc_number       TEXT NOT NULL,
  patient_id       TEXT NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  gravida          INTEGER NOT NULL DEFAULT 1 CHECK (gravida >= 1),
  parity           INTEGER NOT NULL DEFAULT 0 CHECK (parity >= 0),
  lmp_date         DATE NOT NULL,
  edd_date         DATE NOT NULL,
  risk_level       TEXT NOT NULL DEFAULT 'low' CHECK (risk_level IN ('low', 'moderate', 'high')),
  status           TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'delivered')),
  visits           JSONB NOT NULL DEFAULT '[]'::JSONB,
  delivery_outcome JSONB,
  enrolled_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (hospital_id, anc_number)
);

CREATE INDEX IF NOT EXISTS idx_anc_enrollments_hospital_id ON public.anc_enrollments (hospital_id);
CREATE INDEX IF NOT EXISTS idx_anc_enrollments_status ON public.anc_enrollments (hospital_id, status);
CREATE INDEX IF NOT EXISTS idx_anc_enrollments_patient ON public.anc_enrollments (hospital_id, patient_id);

DROP TRIGGER IF EXISTS trg_anc_enrollments_updated_at ON public.anc_enrollments;
CREATE TRIGGER trg_anc_enrollments_updated_at
  BEFORE UPDATE ON public.anc_enrollments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 10. Surgical Theater & Procedure Schedules
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.surgeries (
  id                      TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  hospital_id             TEXT NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  case_number             TEXT NOT NULL,
  patient_id              TEXT NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  suite                   TEXT NOT NULL CHECK (
                            suite IN (
                              'Main Theater A',
                              'Main Theater B',
                              'Maternity Theater',
                              'Minor Procedure Room'
                            )
                          ),
  procedure_name          TEXT NOT NULL,
  lead_surgeon_id         TEXT NOT NULL REFERENCES public.hospital_staff(id) ON DELETE RESTRICT,
  lead_surgeon_name       TEXT NOT NULL,
  anesthetist_name        TEXT NOT NULL,
  anesthesia_type         TEXT NOT NULL CHECK (anesthesia_type IN ('General', 'Spinal', 'Local')),
  scheduled_date          DATE NOT NULL,
  scheduled_time          TEXT NOT NULL,
  estimated_duration_mins INTEGER NOT NULL DEFAULT 60 CHECK (estimated_duration_mins > 0),
  fee                     NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (fee >= 0),
  status                  TEXT NOT NULL DEFAULT 'scheduled'
                          CHECK (status IN ('scheduled', 'pre_op', 'in_surgery', 'recovery', 'completed')),
  checklist               JSONB NOT NULL DEFAULT '{"consentSigned":false,"fastingConfirmed":false,"labCrossmatchReady":false}'::JSONB,
  notes                   TEXT,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (hospital_id, case_number)
);

CREATE INDEX IF NOT EXISTS idx_surgeries_hospital_id ON public.surgeries (hospital_id);
CREATE INDEX IF NOT EXISTS idx_surgeries_schedule ON public.surgeries (hospital_id, scheduled_date, suite);
CREATE INDEX IF NOT EXISTS idx_surgeries_status ON public.surgeries (hospital_id, status);

DROP TRIGGER IF EXISTS trg_surgeries_updated_at ON public.surgeries;
CREATE TRIGGER trg_surgeries_updated_at
  BEFORE UPDATE ON public.surgeries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 11. Pharmacy Inventory
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.pharmacy_inventory (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  hospital_id    TEXT NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  sku            TEXT NOT NULL,
  name           TEXT NOT NULL,
  generic_name   TEXT NOT NULL,
  category       TEXT NOT NULL,
  dosage_form    TEXT NOT NULL,
  strength       TEXT NOT NULL,
  batch_number   TEXT NOT NULL,
  expiry_date    DATE NOT NULL,
  unit_price     NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  reorder_level  INTEGER NOT NULL DEFAULT 20 CHECK (reorder_level >= 0),
  supplier       TEXT,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (hospital_id, sku)
);

CREATE INDEX IF NOT EXISTS idx_pharmacy_inventory_hospital_id ON public.pharmacy_inventory (hospital_id);
CREATE INDEX IF NOT EXISTS idx_pharmacy_inventory_expiry ON public.pharmacy_inventory (hospital_id, expiry_date);

DROP TRIGGER IF EXISTS trg_pharmacy_inventory_updated_at ON public.pharmacy_inventory;
CREATE TRIGGER trg_pharmacy_inventory_updated_at
  BEFORE UPDATE ON public.pharmacy_inventory
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 12. Prescriptions (e-Rx)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.prescriptions (
  id                       TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  hospital_id              TEXT NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  rx_number                TEXT NOT NULL,
  patient_id               TEXT NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  consultation_id          TEXT REFERENCES public.consultations(id) ON DELETE SET NULL,
  prescribed_by_doctor_id  TEXT NOT NULL REFERENCES public.hospital_staff(id) ON DELETE RESTRICT,
  prescribed_by_doctor_name TEXT NOT NULL,
  status                   TEXT NOT NULL DEFAULT 'pending'
                           CHECK (status IN ('pending', 'dispensed', 'cancelled')),
  items                    JSONB NOT NULL DEFAULT '[]'::JSONB,
  notes                    TEXT,
  prescribed_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  dispensed_at             TIMESTAMPTZ,
  dispensed_by             TEXT,
  UNIQUE (hospital_id, rx_number)
);

CREATE INDEX IF NOT EXISTS idx_prescriptions_hospital_id ON public.prescriptions (hospital_id);
CREATE INDEX IF NOT EXISTS idx_prescriptions_status ON public.prescriptions (hospital_id, status);
CREATE INDEX IF NOT EXISTS idx_prescriptions_patient ON public.prescriptions (hospital_id, patient_id);

-- -----------------------------------------------------------------------------
-- 13. Billing Invoices & HMO Co-Pay Split Ledger
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.invoices (
  id                   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  hospital_id          TEXT NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  invoice_number       TEXT NOT NULL,
  patient_id           TEXT NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  insurance_provider   TEXT NOT NULL DEFAULT 'Self-Pay',
  hmo_coverage_percent NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (hmo_coverage_percent BETWEEN 0 AND 100),
  hmo_auth_code        TEXT,
  status               TEXT NOT NULL DEFAULT 'unpaid'
                       CHECK (status IN ('unpaid', 'partially_paid', 'paid')),
  items                JSONB NOT NULL DEFAULT '[]'::JSONB,
  payments             JSONB NOT NULL DEFAULT '[]'::JSONB,
  subtotal             NUMERIC(12, 2) NOT NULL DEFAULT 0,
  hmo_portion          NUMERIC(12, 2) NOT NULL DEFAULT 0,
  patient_portion      NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_paid           NUMERIC(12, 2) NOT NULL DEFAULT 0,
  balance_due          NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (hospital_id, invoice_number)
);

CREATE INDEX IF NOT EXISTS idx_invoices_hospital_id ON public.invoices (hospital_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON public.invoices (hospital_id, status);
CREATE INDEX IF NOT EXISTS idx_invoices_patient ON public.invoices (hospital_id, patient_id);

DROP TRIGGER IF EXISTS trg_invoices_updated_at ON public.invoices;
CREATE TRIGGER trg_invoices_updated_at
  BEFORE UPDATE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 14. Hospital Audit Logs (Append-Only Compliance Trail)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.hospital_audit_logs (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  hospital_id TEXT NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  actor_name  TEXT NOT NULL,
  actor_role  TEXT NOT NULL,
  category    TEXT NOT NULL CHECK (
                category IN (
                  'patient',
                  'clinical',
                  'lab',
                  'radiology',
                  'pharmacy',
                  'antenatal',
                  'theater',
                  'billing',
                  'ward',
                  'staff',
                  'security'
                )
              ),
  action      TEXT NOT NULL,
  target      TEXT NOT NULL,
  details     TEXT NOT NULL,
  severity    TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_hospital_id ON public.hospital_audit_logs (hospital_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_category ON public.hospital_audit_logs (hospital_id, category);

-- -----------------------------------------------------------------------------
-- 15. Tenant Operational Snapshots (Dual-Mode Client Adapter Sync Table)
-- -----------------------------------------------------------------------------
-- Used by `src/services/opsRepository.ts` for optimistic PostgREST sync while
-- keeping instantaneous offline-capable fallback via `localStorage`.

CREATE TABLE IF NOT EXISTS public.tenant_ops_snapshots (
  hospital_id TEXT PRIMARY KEY,
  tenant_code TEXT NOT NULL,
  payload     JSONB NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenant_ops_snapshots_code ON public.tenant_ops_snapshots (tenant_code);

DROP TRIGGER IF EXISTS trg_tenant_ops_snapshots_updated_at ON public.tenant_ops_snapshots;
CREATE TRIGGER trg_tenant_ops_snapshots_updated_at
  BEFORE UPDATE ON public.tenant_ops_snapshots
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 16. Control Plane State Snapshot (Plans, Licenses, Deployments, Branding, Logs)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.control_plane_state (
  id         TEXT PRIMARY KEY,
  payload    JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_control_plane_state_updated_at ON public.control_plane_state;
CREATE TRIGGER trg_control_plane_state_updated_at
  BEFORE UPDATE ON public.control_plane_state
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- ROW-LEVEL SECURITY (RLS) — STRICT MULTI-TENANT ISOLATION
-- =============================================================================

DO $$
DECLARE
  tbl TEXT;
BEGIN
  -- Hospitals table (scoped by `id` rather than `hospital_id`)
  ALTER TABLE public.hospitals ENABLE ROW LEVEL SECURITY;

  DROP POLICY IF EXISTS hospitals_tenant_select ON public.hospitals;
  CREATE POLICY hospitals_tenant_select ON public.hospitals
    FOR SELECT USING (
      public.is_platform_super_admin() OR id = public.current_hospital_id()
    );

  DROP POLICY IF EXISTS hospitals_admin_write ON public.hospitals;
  CREATE POLICY hospitals_admin_write ON public.hospitals
    FOR ALL USING (public.is_platform_super_admin())
    WITH CHECK (public.is_platform_super_admin());

  -- Control plane state snapshot (platform super-admin access)
  ALTER TABLE public.control_plane_state ENABLE ROW LEVEL SECURITY;

  DROP POLICY IF EXISTS control_plane_state_admin_all ON public.control_plane_state;
  CREATE POLICY control_plane_state_admin_all ON public.control_plane_state
    FOR ALL USING (public.is_platform_super_admin())
    WITH CHECK (public.is_platform_super_admin());

  -- Tenant-scoped operational tables (scoped by `hospital_id`)
  FOREACH tbl IN ARRAY ARRAY[
    'hospital_staff',
    'patients',
    'ward_beds',
    'appointments',
    'consultations',
    'lab_orders',
    'radiology_orders',
    'anc_enrollments',
    'surgeries',
    'pharmacy_inventory',
    'prescriptions',
    'invoices',
    'tenant_ops_snapshots'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I_tenant_isolation ON public.%I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY %I_tenant_isolation ON public.%I
         FOR ALL
         USING (public.is_platform_super_admin() OR hospital_id = public.current_hospital_id())
         WITH CHECK (public.is_platform_super_admin() OR hospital_id = public.current_hospital_id())',
      tbl,
      tbl
    );
  END LOOP;

  -- Append-only audit logs: tenants may read & insert their own entries; no updates/deletes
  ALTER TABLE public.hospital_audit_logs ENABLE ROW LEVEL SECURITY;

  DROP POLICY IF EXISTS hospital_audit_logs_tenant_select ON public.hospital_audit_logs;
  CREATE POLICY hospital_audit_logs_tenant_select ON public.hospital_audit_logs
    FOR SELECT USING (
      public.is_platform_super_admin() OR hospital_id = public.current_hospital_id()
    );

  DROP POLICY IF EXISTS hospital_audit_logs_tenant_insert ON public.hospital_audit_logs;
  CREATE POLICY hospital_audit_logs_tenant_insert ON public.hospital_audit_logs
    FOR INSERT WITH CHECK (
      public.is_platform_super_admin() OR hospital_id = public.current_hospital_id()
    );
END;
$$;
