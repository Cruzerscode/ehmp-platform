import React, { useState } from 'react';
import { Edit3, Plus } from 'lucide-react';
import { useEHMP } from '../context/EHMPContext';
import {
  formatBillingCycleUnit,
  formatCurrency,
  formatDate,
  getContractedBillingAmount,
  hasCustomBillingAmount,
} from '../services/formatters';
import { SubscriptionPlan } from '../types/ehmp';
import { Button } from '../components/ui/Button';
import { FormField, inputClassName } from '../components/ui/FormField';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusIndicator } from '../components/ui/StatusIndicator';

const EMPTY_PLAN: Omit<SubscriptionPlan, 'id'> = {
  name: '',
  code: '',
  targetAudience: '',
  description: '',
  monthlyPrice: 250000,
  annualPrice: 2550000,
  trialDays: 21,
  maxUsers: 200,
  maxStorageGb: 1000,
  maxFacilities: 3,
  entitledModuleIds: ['mod-patient', 'mod-emr', 'mod-appointments', 'mod-billing'],
  status: 'active',
  supportTier: 'Business Hours (8×5)',
};

export function SubscriptionsPage() {
  const { state, addPlan, updatePlan, navigate, notify } = useEHMP();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);
  const [form, setForm] = useState<Omit<SubscriptionPlan, 'id'>>(EMPTY_PLAN);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const openCreate = () => {
    setEditingPlan(null);
    setForm(EMPTY_PLAN);
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (plan: SubscriptionPlan) => {
    setEditingPlan(plan);
    setForm({
      name: plan.name,
      code: plan.code,
      targetAudience: plan.targetAudience,
      description: plan.description,
      monthlyPrice: plan.monthlyPrice,
      annualPrice: plan.annualPrice,
      trialDays: plan.trialDays,
      maxUsers: plan.maxUsers,
      maxStorageGb: plan.maxStorageGb,
      maxFacilities: plan.maxFacilities,
      entitledModuleIds: [...plan.entitledModuleIds],
      status: plan.status,
      supportTier: plan.supportTier,
    });
    setErrors({});
    setModalOpen(true);
  };

  const toggleModule = (modId: string) => {
    setForm((prev) => ({
      ...prev,
      entitledModuleIds: prev.entitledModuleIds.includes(modId)
        ? prev.entitledModuleIds.filter((id) => id !== modId)
        : [...prev.entitledModuleIds, modId],
    }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!form.name.trim()) next.name = 'Plan name is required.';
    if (!form.code.trim()) next.code = 'Plan code is required.';
    if (form.monthlyPrice < 0) next.monthlyPrice = 'Price cannot be negative.';
    if (form.annualPrice < 0) next.annualPrice = 'Annual price cannot be negative.';
    if (form.maxUsers < 1) next.maxUsers = 'Must allow at least 1 user.';
    if (form.entitledModuleIds.length === 0) next.entitledModuleIds = 'Select at least one module.';
    setErrors(next);
    if (Object.keys(next).length > 0) {
      notify('warning', 'Check plan fields', 'Fix validation errors before saving.');
      return;
    }

    if (editingPlan) {
      updatePlan(editingPlan.id, form);
    } else {
      addPlan(form);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Commercial Packaging · NGN (₦)"
        title="Subscriptions & Plans"
        description="Define subscription tiers, user and storage quotas, trial durations, and module entitlements. Inspect active hospital renewal schedules below."
        actions={
          <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openCreate}>
            Create Plan
          </Button>
        }
      />

      {/* Plan Cards Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
        {state.plans.map((plan) => {
          const subscriberCount = state.hospitals.filter((h) => h.planId === plan.id).length;
          return (
            <div
              key={plan.id}
              className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-mono text-slate-400">{plan.code}</p>
                    <h2 className="text-base font-semibold text-[#0F172A] font-display mt-0.5">
                      {plan.name}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEdit(plan)}
                    aria-label={`Edit ${plan.name}`}
                    className="p-1.5 rounded text-slate-400 hover:text-[#0B1628] hover:bg-slate-100"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-slate-500 mt-1">{plan.targetAudience}</p>

                <div className="mt-4 pb-4 border-b border-slate-100">
                  <p className="text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">
                    {formatCurrency(plan.monthlyPrice)}
                    <span className="text-xs font-sans font-normal text-slate-500"> / mo</span>
                  </p>
                  <p className="text-xs font-mono tabular-nums text-slate-500 mt-1">
                    {formatCurrency(plan.annualPrice)} / yr billed annually
                  </p>
                </div>

                <dl className="mt-4 space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Trial period</dt>
                    <dd className="font-mono tabular-nums text-[#0F172A]">{plan.trialDays} days</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">User limit</dt>
                    <dd className="font-mono tabular-nums text-[#0F172A]">
                      {plan.maxUsers.toLocaleString()} seats
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Storage limit</dt>
                    <dd className="font-mono tabular-nums text-[#0F172A]">
                      {plan.maxStorageGb.toLocaleString()} GB
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Modules</dt>
                    <dd className="font-mono tabular-nums text-[#0F172A]">
                      {plan.entitledModuleIds.length} / {state.modules.length}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <StatusIndicator status={plan.status} compact />
                <span className="font-mono tabular-nums text-slate-500">
                  {subscriberCount} {subscriberCount === 1 ? 'hospital' : 'hospitals'}
                </span>
              </div>
            </div>
          );
        })}
      </section>

      {/* Active Hospital Subscriptions Ledger */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-[#0F172A] font-display">
            Tenant Subscription Schedule
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Active terms, billing cadences, and renewal dates
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                <th className="py-3 px-5">Hospital</th>
                <th className="py-3 px-3">Plan</th>
                <th className="py-3 px-3 hidden sm:table-cell">Billing cycle</th>
                <th className="py-3 px-3 text-right">Term value</th>
                <th className="py-3 px-3">Renewal date</th>
                <th className="py-3 px-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {state.hospitals.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-5 text-center">
                    <p className="text-sm font-medium text-[#0F172A]">No subscribed hospitals yet</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Register a hospital tenant to assign a plan and track its renewal schedule.
                    </p>
                    <div className="mt-4">
                      <Button variant="primary" size="sm" onClick={() => navigate('hospitals')}>
                        Go to Hospitals
                      </Button>
                    </div>
                  </td>
                </tr>
              ) : (
                state.hospitals.map((h) => {
                  const plan = state.plans.find((p) => p.id === h.planId);
                  const amount = getContractedBillingAmount(h, plan);
                  const isCustom = hasCustomBillingAmount(h);
                  return (
                    <tr
                      key={h.id}
                      onClick={() => navigate('hospitals', h.id)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-5 font-medium text-[#0F172A]">{h.name}</td>
                      <td className="py-3 px-3 text-slate-700 whitespace-nowrap">{plan?.name ?? '—'}</td>
                      <td className="py-3 px-3 capitalize text-slate-600 hidden sm:table-cell">
                        {h.billingCycle}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <span className="font-mono tabular-nums text-[#0F172A] font-medium">
                          {formatCurrency(amount, 'NGN')} / {formatBillingCycleUnit(h.billingCycle)}
                        </span>
                        {isCustom ? (
                          <span className="block text-[11px] text-[#1D4ED8] font-medium">
                            Custom negotiated
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDate(h.renewalDate)}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <StatusIndicator status={h.subscriptionStatus} compact />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Create/Edit Plan Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size="lg"
        title={editingPlan ? `Edit Plan: ${editingPlan.name}` : 'Create Subscription Plan'}
        description="Configure pricing, trial window, operational limits, and included modules."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSave}>
              {editingPlan ? 'Save Plan' : 'Create Plan'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Plan name" htmlFor="plan-name" required error={errors.name}>
              <input
                id="plan-name"
                type="text"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Regional Growth"
                className={inputClassName}
              />
            </FormField>
            <FormField label="Plan code" htmlFor="plan-code" required error={errors.code}>
              <input
                id="plan-code"
                type="text"
                value={form.code}
                onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                placeholder="EHMP-GRW"
                className={`${inputClassName} font-mono uppercase`}
              />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Target audience" htmlFor="plan-aud">
                <input
                  id="plan-aud"
                  type="text"
                  value={form.targetAudience}
                  onChange={(e) => setForm((p) => ({ ...p, targetAudience: e.target.value }))}
                  placeholder="For multi-clinic regional providers"
                  className={inputClassName}
                />
              </FormField>
            </div>
            <FormField label="Monthly price (NGN ₦)" htmlFor="plan-mo" required error={errors.monthlyPrice}>
              <input
                id="plan-mo"
                type="number"
                min={0}
                value={form.monthlyPrice}
                onChange={(e) => setForm((p) => ({ ...p, monthlyPrice: Number(e.target.value) }))}
                className={`${inputClassName} font-mono tabular-nums`}
              />
            </FormField>
            <FormField label="Annual price (NGN ₦)" htmlFor="plan-yr" required error={errors.annualPrice}>
              <input
                id="plan-yr"
                type="number"
                min={0}
                value={form.annualPrice}
                onChange={(e) => setForm((p) => ({ ...p, annualPrice: Number(e.target.value) }))}
                className={`${inputClassName} font-mono tabular-nums`}
              />
            </FormField>
            <FormField label="Trial period (days)" htmlFor="plan-trial">
              <input
                id="plan-trial"
                type="number"
                min={0}
                max={180}
                value={form.trialDays}
                onChange={(e) => setForm((p) => ({ ...p, trialDays: Number(e.target.value) }))}
                className={`${inputClassName} font-mono tabular-nums`}
              />
            </FormField>
            <FormField label="User seat limit" htmlFor="plan-users" required error={errors.maxUsers}>
              <input
                id="plan-users"
                type="number"
                min={1}
                value={form.maxUsers}
                onChange={(e) => setForm((p) => ({ ...p, maxUsers: Number(e.target.value) }))}
                className={`${inputClassName} font-mono tabular-nums`}
              />
            </FormField>
            <FormField label="Storage limit (GB)" htmlFor="plan-storage">
              <input
                id="plan-storage"
                type="number"
                min={10}
                value={form.maxStorageGb}
                onChange={(e) => setForm((p) => ({ ...p, maxStorageGb: Number(e.target.value) }))}
                className={`${inputClassName} font-mono tabular-nums`}
              />
            </FormField>
            <FormField label="Plan status" htmlFor="plan-status">
              <select
                id="plan-status"
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as SubscriptionPlan['status'] }))}
                className={inputClassName}
              >
                <option value="active">Active</option>
                <option value="draft">Draft</option>
                <option value="legacy">Legacy</option>
              </select>
            </FormField>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-700">
              Module entitlements ({form.entitledModuleIds.length} selected)
            </p>
            {errors.entitledModuleIds ? (
              <p className="text-xs text-red-700">{errors.entitledModuleIds}</p>
            ) : null}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {state.modules.map((mod) => {
                const checked = form.entitledModuleIds.includes(mod.id);
                return (
                  <label
                    key={mod.id}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded border text-xs cursor-pointer ${
                      checked ? 'bg-slate-50 border-[#0B1628]/40 text-[#0F172A]' : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleModule(mod.id)}
                      className="rounded border-slate-300"
                    />
                    <span className="truncate">{mod.name}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
