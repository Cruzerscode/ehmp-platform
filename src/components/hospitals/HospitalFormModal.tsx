import React, { useEffect, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { CURRENCIES, HOSPITAL_TYPES, TIMEZONES } from '../../data/seedData';
import { useEHMP } from '../../context/EHMPContext';
import {
  formatBillingCycleUnit,
  formatCurrency,
  isValidEmail,
  isValidUrl,
} from '../../services/formatters';
import {
  BillingCycle,
  DeploymentType,
  HospitalFormValues,
  HospitalRecord,
  HospitalStatus,
  HospitalType,
} from '../../types/ehmp';
import { Button } from '../ui/Button';
import { FormField, inputClassName } from '../ui/FormField';
import { HospitalMark } from '../ui/HospitalMark';
import { Modal } from '../ui/Modal';

interface HospitalFormModalProps {
  open: boolean;
  onClose: () => void;
  editingHospital?: HospitalRecord | null;
  onSaved?: (hospital: HospitalRecord) => void;
}

const DEFAULT_VALUES: HospitalFormValues = {
  name: '',
  type: 'General Hospital',
  logoDataUrl: null,
  email: '',
  telephone: '',
  address: '',
  country: '',
  state: '',
  city: '',
  currency: 'NGN',
  timezone: 'Africa/Lagos',
  website: '',
  deploymentType: 'cloud',
  planId: 'plan-professional',
  billingCycle: 'annual',
  customBillingAmount: undefined,
  enabledModuleIds: [],
  initialAdminName: '',
  initialAdminEmail: '',
  bedCapacity: 150,
  status: 'trial',
};

export function HospitalFormModal({
  open,
  onClose,
  editingHospital,
  onSaved,
}: HospitalFormModalProps) {
  const { state, addHospital, updateHospital, notify } = useEHMP();
  const [values, setValues] = useState<HospitalFormValues>(DEFAULT_VALUES);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editingHospital) {
      setValues({
        name: editingHospital.name,
        type: editingHospital.type,
        logoDataUrl: editingHospital.branding.logoDataUrl,
        email: editingHospital.email,
        telephone: editingHospital.telephone,
        address: editingHospital.address,
        country: editingHospital.country,
        state: editingHospital.state,
        city: editingHospital.city,
        currency: editingHospital.currency,
        timezone: editingHospital.timezone,
        website: editingHospital.website,
        deploymentType: editingHospital.deploymentType,
        planId: editingHospital.planId,
        billingCycle: editingHospital.billingCycle,
        customBillingAmount: editingHospital.customBillingAmount,
        enabledModuleIds: editingHospital.enabledModuleIds,
        initialAdminName: editingHospital.administrators[0]?.name ?? '',
        initialAdminEmail: editingHospital.administrators[0]?.email ?? '',
        bedCapacity: editingHospital.bedCapacity,
        status: editingHospital.status,
      });
    } else {
      const defaultPlan = state.plans.find((p) => p.id === 'plan-professional') ?? state.plans[0];
      setValues({
        ...DEFAULT_VALUES,
        currency: state.settings.defaultCurrency,
        timezone: state.settings.defaultTimezone,
        planId: defaultPlan?.id ?? '',
        enabledModuleIds: defaultPlan ? [...defaultPlan.entitledModuleIds] : [],
      });
    }
  }, [open, editingHospital, state.plans, state.settings.defaultCurrency, state.settings.defaultTimezone]);

  const setField = <K extends keyof HospitalFormValues>(key: K, val: HospitalFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: val }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handlePlanChange = (planId: string) => {
    const plan = state.plans.find((p) => p.id === planId);
    setValues((prev) => ({
      ...prev,
      planId,
      enabledModuleIds: plan && !editingHospital ? [...plan.entitledModuleIds] : prev.enabledModuleIds,
    }));
  };

  const toggleModule = (moduleId: string) => {
    setValues((prev) => ({
      ...prev,
      enabledModuleIds: prev.enabledModuleIds.includes(moduleId)
        ? prev.enabledModuleIds.filter((id) => id !== moduleId)
        : [...prev.enabledModuleIds, moduleId],
    }));
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('error', 'Invalid file type', 'Please select a PNG, JPG, SVG, or WebP image.');
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      notify('error', 'File too large', 'Hospital logo files must be under 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setField('logoDataUrl', reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (!values.name.trim() || values.name.trim().length < 3) {
      next.name = 'Enter a hospital name (at least 3 characters).';
    }
    if (!isValidEmail(values.email)) {
      next.email = 'Enter a valid organizational email address.';
    }
    if (!values.telephone.trim()) {
      next.telephone = 'Telephone number is required.';
    }
    if (!values.address.trim()) {
      next.address = 'Street address is required.';
    }
    if (!values.country.trim()) {
      next.country = 'Country is required.';
    }
    if (!values.state.trim()) {
      next.state = 'State or region is required.';
    }
    if (!values.city.trim()) {
      next.city = 'City is required.';
    }
    if (!isValidUrl(values.website)) {
      next.website = 'Enter a valid website URL (e.g. https://hospital.example).';
    }
    if (
      values.customBillingAmount !== undefined &&
      (!Number.isFinite(values.customBillingAmount) || values.customBillingAmount < 0)
    ) {
      next.customBillingAmount = 'Enter a valid non-negative NGN amount.';
    }
    if (values.enabledModuleIds.length === 0) {
      next.enabledModuleIds = 'Select at least one module for this hospital.';
    }
    if (!editingHospital) {
      if (!values.initialAdminName.trim()) {
        next.initialAdminName = 'Initial administrator name is required.';
      }
      if (!isValidEmail(values.initialAdminEmail)) {
        next.initialAdminEmail = 'Enter a valid administrator email address.';
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      notify('warning', 'Review required fields', 'Please resolve the highlighted validation errors.');
      return;
    }
    setSubmitting(true);
    window.setTimeout(() => {
      if (editingHospital) {
        const updatedRecord: HospitalRecord = {
          ...editingHospital,
          name: values.name.trim(),
          type: values.type,
          email: values.email.trim(),
          telephone: values.telephone.trim(),
          address: values.address.trim(),
          country: values.country.trim(),
          state: values.state.trim(),
          city: values.city.trim(),
          currency: values.currency,
          timezone: values.timezone,
          website: values.website.trim(),
          deploymentType: values.deploymentType,
          planId: values.planId,
          billingCycle: values.billingCycle,
          customBillingAmount:
            typeof values.customBillingAmount === 'number' &&
            Number.isFinite(values.customBillingAmount) &&
            values.customBillingAmount > 0
              ? Math.round(values.customBillingAmount)
              : undefined,
          enabledModuleIds: values.enabledModuleIds,
          bedCapacity: Number(values.bedCapacity) || 0,
          status: values.status ?? editingHospital.status,
          branding: {
            ...editingHospital.branding,
            logoDataUrl: values.logoDataUrl,
          },
        };
        updateHospital(
          editingHospital.id,
          updatedRecord,
          `Updated profile, location, plan, and ${values.enabledModuleIds.length} module entitlements.`
        );
        onSaved?.(updatedRecord);
      } else {
        const created = addHospital(values);
        onSaved?.(created);
      }
      setSubmitting(false);
      onClose();
    }, 220);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={editingHospital ? `Edit ${editingHospital.name}` : 'Register New Hospital'}
      description={
        editingHospital
          ? 'Update tenant organization metadata, deployment configuration, subscription plan, and enabled modules.'
          : 'Creates a hospital tenant with an operational workspace, initial administrator, deployment record, and licence key.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" loading={submitting} onClick={handleSubmit}>
            {editingHospital ? 'Save Changes' : 'Register Hospital'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-7" noValidate>
        {/* Section 1: Organization Identity */}
        <section className="space-y-4">
          <h3 className="text-sm font-semibold text-[#0F172A] font-display pb-2 border-b border-slate-200">
            01. Organization Identity
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField label="Hospital name" htmlFor="hosp-name" required error={errors.name}>
              <input
                id="hosp-name"
                type="text"
                value={values.name}
                onChange={(e) => setField('name', e.target.value)}
                placeholder="e.g. St. Jude Metropolitan Hospital"
                className={inputClassName}
              />
            </FormField>

            <FormField label="Hospital type" htmlFor="hosp-type" required>
              <select
                id="hosp-type"
                value={values.type}
                onChange={(e) => setField('type', e.target.value as HospitalType)}
                className={inputClassName}
              >
                {HOSPITAL_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Hospital logo" htmlFor="hosp-logo" hint="PNG, JPG, SVG, or WebP up to 1.5 MB.">
              <div className="flex items-center gap-3">
                <HospitalMark
                  name={values.name || 'Hospital'}
                  logoDataUrl={values.logoDataUrl}
                  primaryColor={editingHospital?.branding.primaryColor ?? '#0B1628'}
                  size="lg"
                />
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="hosp-logo"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload logo
                  </label>
                  <input
                    id="hosp-logo"
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="sr-only"
                  />
                  {values.logoDataUrl ? (
                    <button
                      type="button"
                      onClick={() => setField('logoDataUrl', null)}
                      className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-slate-600 hover:text-red-700"
                    >
                      <X className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  ) : null}
                </div>
              </div>
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="Bed capacity" htmlFor="hosp-beds">
                <input
                  id="hosp-beds"
                  type="number"
                  min={0}
                  max={10000}
                  value={values.bedCapacity}
                  onChange={(e) => setField('bedCapacity', Number(e.target.value))}
                  className={`${inputClassName} font-mono tabular-nums`}
                />
              </FormField>

              <FormField label="Initial status" htmlFor="hosp-status">
                <select
                  id="hosp-status"
                  value={values.status ?? 'trial'}
                  onChange={(e) => setField('status', e.target.value as HospitalStatus)}
                  className={inputClassName}
                >
                  <option value="trial">Trial</option>
                  <option value="active">Active</option>
                  <option value="pending">Pending</option>
                  {editingHospital ? <option value="suspended">Suspended</option> : null}
                </select>
              </FormField>
            </div>
          </div>
        </section>

        {/* Section 2: Contact & Location */}
        <section className="space-y-4">
          <h3 className="text-sm font-semibold text-[#0F172A] font-display pb-2 border-b border-slate-200">
            02. Contact &amp; Regional Details
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField label="Official email" htmlFor="hosp-email" required error={errors.email}>
              <input
                id="hosp-email"
                type="email"
                value={values.email}
                onChange={(e) => setField('email', e.target.value)}
                placeholder="administration@hospital.example"
                className={inputClassName}
              />
            </FormField>

            <FormField label="Telephone" htmlFor="hosp-phone" required error={errors.telephone}>
              <input
                id="hosp-phone"
                type="tel"
                value={values.telephone}
                onChange={(e) => setField('telephone', e.target.value)}
                placeholder="+234 803 000 0000"
                className={`${inputClassName} font-mono`}
              />
            </FormField>

            <div className="md:col-span-2">
              <FormField label="Address" htmlFor="hosp-address" required error={errors.address}>
                <input
                  id="hosp-address"
                  type="text"
                  value={values.address}
                  onChange={(e) => setField('address', e.target.value)}
                  placeholder="Street address, campus building, or medical precinct"
                  className={inputClassName}
                />
              </FormField>
            </div>

            <FormField label="Country" htmlFor="hosp-country" required error={errors.country}>
              <input
                id="hosp-country"
                type="text"
                value={values.country}
                onChange={(e) => setField('country', e.target.value)}
                placeholder="Nigeria"
                className={inputClassName}
              />
            </FormField>

            <FormField label="State / Province" htmlFor="hosp-state" required error={errors.state}>
              <input
                id="hosp-state"
                type="text"
                value={values.state}
                onChange={(e) => setField('state', e.target.value)}
                placeholder="Lagos"
                className={inputClassName}
              />
            </FormField>

            <FormField label="City" htmlFor="hosp-city" required error={errors.city}>
              <input
                id="hosp-city"
                type="text"
                value={values.city}
                onChange={(e) => setField('city', e.target.value)}
                placeholder="Victoria Island"
                className={inputClassName}
              />
            </FormField>

            <FormField label="Website" htmlFor="hosp-website" error={errors.website}>
              <input
                id="hosp-website"
                type="url"
                value={values.website}
                onChange={(e) => setField('website', e.target.value)}
                placeholder="https://hospital.example"
                className={inputClassName}
              />
            </FormField>

            <FormField label="Currency" htmlFor="hosp-currency" required>
              <select
                id="hosp-currency"
                value={values.currency}
                onChange={(e) => setField('currency', e.target.value)}
                className={inputClassName}
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Time zone" htmlFor="hosp-tz" required>
              <select
                id="hosp-tz"
                value={values.timezone}
                onChange={(e) => setField('timezone', e.target.value)}
                className={inputClassName}
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
        </section>

        {/* Section 3: Deployment & Subscription */}
        <section className="space-y-4">
          <h3 className="text-sm font-semibold text-[#0F172A] font-display pb-2 border-b border-slate-200">
            03. Deployment &amp; Subscription Plan
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <FormField label="Deployment preference" htmlFor="hosp-deploy" required>
              <select
                id="hosp-deploy"
                value={values.deploymentType}
                onChange={(e) => setField('deploymentType', e.target.value as DeploymentType)}
                className={inputClassName}
              >
                <option value="cloud">Cloud (Managed SaaS)</option>
                <option value="hybrid">Hybrid (Cloud + Local Edge)</option>
                <option value="on-premise">On-Premise (Self-hosted)</option>
              </select>
            </FormField>

            <FormField label="Subscription plan" htmlFor="hosp-plan" required>
              <select
                id="hosp-plan"
                value={values.planId}
                onChange={(e) => handlePlanChange(e.target.value)}
                className={inputClassName}
              >
                {state.plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatCurrency(p.monthlyPrice, 'NGN')}/mo)
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Billing cycle" htmlFor="hosp-cycle" required>
              <select
                id="hosp-cycle"
                value={values.billingCycle}
                onChange={(e) => setField('billingCycle', e.target.value as BillingCycle)}
                className={inputClassName}
              >
                <option value="annual">Annual Billing</option>
                <option value="monthly">Monthly Billing</option>
              </select>
            </FormField>
          </div>

          {(() => {
            const selectedPlan = state.plans.find((p) => p.id === values.planId);
            const basePlanAmount = selectedPlan
              ? values.billingCycle === 'annual'
                ? selectedPlan.annualPrice
                : selectedPlan.monthlyPrice
              : 0;
            const customVal =
              typeof values.customBillingAmount === 'number' &&
              Number.isFinite(values.customBillingAmount) &&
              values.customBillingAmount > 0
                ? values.customBillingAmount
                : null;
            const effectiveAmount = customVal ?? basePlanAmount;
            const equivLabel =
              values.billingCycle === 'annual'
                ? `${formatCurrency(Math.round(effectiveAmount / 12), 'NGN')} / month`
                : `${formatCurrency(effectiveAmount * 12, 'NGN')} / year`;
            const cycleUnit = formatBillingCycleUnit(values.billingCycle);

            return (
              <div className="rounded-md border border-slate-200 bg-slate-50/70 p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                <div className="md:col-span-6">
                  <FormField
                    label={`Contracted Subscription Price (₦ / ${cycleUnit})`}
                    htmlFor="hosp-custom-price"
                    error={errors.customBillingAmount}
                    hint="Leave blank to use the selected plan's standard rate."
                  >
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500 pointer-events-none">
                        ₦
                      </span>
                      <input
                        id="hosp-custom-price"
                        type="number"
                        min={0}
                        step={1000}
                        value={values.customBillingAmount ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '') {
                            setField('customBillingAmount', undefined);
                          } else {
                            const num = Number(raw);
                            setField('customBillingAmount', Number.isFinite(num) ? num : undefined);
                          }
                        }}
                        placeholder={String(basePlanAmount || 0)}
                        className={`${inputClassName} pl-8 font-mono tabular-nums`}
                      />
                    </div>
                  </FormField>
                </div>
                <div className="md:col-span-6 space-y-1.5 text-xs pt-0.5 md:pt-6">
                  <div className="flex items-center justify-between gap-2 text-slate-600">
                    <span>Base {selectedPlan?.name ?? 'plan'} price:</span>
                    <span className="font-mono tabular-nums text-slate-800">
                      {formatCurrency(basePlanAmount, 'NGN')} / {cycleUnit}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-slate-600">
                    <span>Effective contracted rate:</span>
                    <span className="font-mono tabular-nums font-semibold text-[#0F172A]">
                      {formatCurrency(effectiveAmount, 'NGN')} / {cycleUnit}
                      {customVal ? ' (Custom)' : ''}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-slate-500">
                    <span>{values.billingCycle === 'annual' ? 'Monthly equivalent:' : 'Annualized value:'}</span>
                    <span className="font-mono tabular-nums">{equivLabel}</span>
                  </div>
                  {customVal !== null ? (
                    <button
                      type="button"
                      onClick={() => setField('customBillingAmount', undefined)}
                      className="text-[11px] font-medium text-[#1D4ED8] hover:underline pt-1"
                    >
                      Reset to standard plan price
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })()}
        </section>

        {/* Section 4: Enabled Modules */}
        <section className="space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-[#0F172A] font-display">
              04. Enabled Hospital Modules ({values.enabledModuleIds.length} of {state.modules.length})
            </h3>
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => setField('enabledModuleIds', state.modules.map((m) => m.id))}
                className="text-[#1D4ED8] hover:underline font-medium"
              >
                Select all
              </button>
              <button
                type="button"
                onClick={() => {
                  const plan = state.plans.find((p) => p.id === values.planId);
                  setField('enabledModuleIds', plan ? [...plan.entitledModuleIds] : []);
                }}
                className="text-slate-600 hover:underline font-medium"
              >
                Reset to plan defaults
              </button>
            </div>
          </div>
          {errors.enabledModuleIds ? (
            <p className="text-xs text-red-700" role="alert">
              {errors.enabledModuleIds}
            </p>
          ) : null}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {state.modules.map((mod) => {
              const checked = values.enabledModuleIds.includes(mod.id);
              return (
                <label
                  key={mod.id}
                  className={`flex items-start gap-2.5 px-3 py-2.5 rounded-md border text-xs cursor-pointer transition-colors ${
                    checked
                      ? 'bg-slate-50 border-[#0B1628]/40 text-[#0F172A]'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleModule(mod.id)}
                    className="mt-0.5 rounded border-slate-300 text-[#0B1628] focus:ring-[#1D4ED8]"
                  />
                  <span className="min-w-0">
                    <span className="block font-medium text-[13px] text-[#0F172A] leading-tight">
                      {mod.name}
                    </span>
                    <span className="block text-[11px] text-slate-500 mt-0.5 font-mono">
                      {mod.code} · {mod.isCore ? 'Core' : 'Add-on'}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </section>

        {/* Section 5: Initial Administrator (Create only) */}
        {!editingHospital ? (
          <section className="space-y-4">
            <h3 className="text-sm font-semibold text-[#0F172A] font-display pb-2 border-b border-slate-200">
              05. Initial Hospital Administrator
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                label="Administrator full name"
                htmlFor="hosp-admin-name"
                required
                error={errors.initialAdminName}
              >
                <input
                  id="hosp-admin-name"
                  type="text"
                  value={values.initialAdminName}
                  onChange={(e) => setField('initialAdminName', e.target.value)}
                  placeholder="Dr. Eleanor Vance"
                  className={inputClassName}
                />
              </FormField>

              <FormField
                label="Administrator email"
                htmlFor="hosp-admin-email"
                required
                error={errors.initialAdminEmail}
              >
                <input
                  id="hosp-admin-email"
                  type="email"
                  value={values.initialAdminEmail}
                  onChange={(e) => setField('initialAdminEmail', e.target.value)}
                  placeholder="e.vance@hospital.example"
                  className={inputClassName}
                />
              </FormField>
            </div>
          </section>
        ) : null}
      </form>
    </Modal>
  );
}
