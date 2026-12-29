import React, { useMemo, useState } from 'react';
import { Copy, KeyRound, Plus, Search } from 'lucide-react';
import { useEHMP } from '../context/EHMPContext';
import { formatDate } from '../services/formatters';
import { LicenseStatus } from '../types/ehmp';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { FormField, inputClassName } from '../components/ui/FormField';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusIndicator } from '../components/ui/StatusIndicator';

export function LicensesPage() {
  const { state, issueLicense, updateLicenseStatus, navigate, notify } = useEHMP();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LicenseStatus>('all');
  const [issueOpen, setIssueOpen] = useState(false);
  const [revokeTargetId, setRevokeTargetId] = useState<string | null>(null);

  const [hospitalId, setHospitalId] = useState(state.hospitals[0]?.id ?? '');
  const [planId, setPlanId] = useState(state.plans[0]?.id ?? '');
  const [expiryDate, setExpiryDate] = useState('2027-12-31');
  const [maxSeats, setMaxSeats] = useState(350);
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.licenses.filter((lic) => {
      if (statusFilter !== 'all' && lic.status !== statusFilter) return false;
      if (!q) return true;
      const hospitalName = state.hospitals.find((h) => h.id === lic.hospitalId)?.name.toLowerCase() ?? '';
      return lic.licenseKey.toLowerCase().includes(q) || hospitalName.includes(q);
    });
  }, [state.licenses, state.hospitals, search, statusFilter]);

  const handleCopy = (key: string) => {
    navigator.clipboard?.writeText(key).catch(() => undefined);
    notify('info', 'Copied licence key', key);
  };

  const handleIssue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hospitalId) return;
    issueLicense({ hospitalId, planId, expiryDate, maxSeats: Number(maxSeats) || 100, notes });
    setNotes('');
    setIssueOpen(false);
  };

  const totalSeats = state.licenses.reduce((s, l) => s + l.maxSeats, 0);
  const usedSeats = state.licenses.reduce((s, l) => s + l.usedSeats, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Entitlement Control · Tenant Licence Inventory"
        title="Licenses"
        description="Track issued tenant licence keys, seat utilization, expiration dates, and operational status across subscribed hospitals."
        actions={
          <Button
            variant="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => {
              if (!state.hospitals.some((h) => h.id === hospitalId) && state.hospitals[0]) {
                setHospitalId(state.hospitals[0].id);
              }
              setIssueOpen(true);
            }}
          >
            Issue Licence Key
          </Button>
        }
      />

      {/* Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 lg:grid-cols-4 overflow-hidden">
        {[
          { label: 'Total keys issued', value: state.licenses.length },
          { label: 'Active keys', value: state.licenses.filter((l) => l.status === 'active').length },
          { label: 'Expiring soon', value: state.licenses.filter((l) => l.status === 'expiring').length },
          { label: 'Allocated seat usage', value: `${usedSeats.toLocaleString()} / ${totalSeats.toLocaleString()}` },
        ].map((stat, idx) => (
          <div
            key={stat.label}
            className={`p-5 ${idx % 2 === 1 ? 'border-l border-slate-200' : idx > 0 ? 'lg:border-l lg:border-slate-200' : ''} ${
              idx >= 2 ? 'border-t border-slate-200 lg:border-t-0' : ''
            }`}
          >
            <p className="text-xs font-medium text-slate-500">{stat.label}</p>
            <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-[#0F172A]">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search licence key or hospital name..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <select
            aria-label="Filter licence status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | LicenseStatus)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="expiring">Expiring</option>
            <option value="suspended">Suspended</option>
            <option value="revoked">Revoked</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          state.hospitals.length === 0 ? (
            <EmptyState
              icon={<KeyRound className="w-5 h-5" />}
              title="No licence keys issued yet"
              description="Register a hospital tenant first so a production licence key can be generated and tracked."
              action={
                <Button variant="primary" onClick={() => navigate('hospitals')}>
                  Register a Hospital First
                </Button>
              }
            />
          ) : state.licenses.length === 0 ? (
            <EmptyState
              icon={<KeyRound className="w-5 h-5" />}
              title="No licence keys issued yet"
              description="Generate a tenant licence key to authorize seats and track expiration."
              action={
                <Button
                  variant="primary"
                  icon={<Plus className="w-4 h-4" />}
                  onClick={() => {
                    if (!state.hospitals.some((h) => h.id === hospitalId) && state.hospitals[0]) {
                      setHospitalId(state.hospitals[0].id);
                    }
                    setIssueOpen(true);
                  }}
                >
                  Issue First Licence Key
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<KeyRound className="w-5 h-5" />}
              title="No licence keys match"
              description="Try adjusting your filters or issue a new licence key."
            />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                  <th className="py-3 px-5">Licence Key</th>
                  <th className="py-3 px-3">Hospital</th>
                  <th className="py-3 px-3 hidden md:table-cell">Deployment</th>
                  <th className="py-3 px-3 text-right">Seats</th>
                  <th className="py-3 px-3">Expiry</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13.5px]">
                {filtered.map((lic) => {
                  const hospital = state.hospitals.find((h) => h.id === lic.hospitalId);
                  return (
                    <tr key={lic.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-medium text-[#0F172A]">
                            {lic.licenseKey}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(lic.licenseKey)}
                            aria-label="Copy licence key"
                            className="p-1 text-slate-400 hover:text-[#0B1628]"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-800">{hospital?.name ?? 'Unknown'}</td>
                      <td className="py-3 px-3 capitalize text-slate-600 hidden md:table-cell">
                        {lic.deploymentType}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        {lic.usedSeats} / {lic.maxSeats}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                        {formatDate(lic.expiryDate)}
                      </td>
                      <td className="py-3 px-3">
                        <StatusIndicator status={lic.status} compact />
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        {lic.status === 'active' || lic.status === 'expiring' ? (
                          <button
                            type="button"
                            onClick={() => setRevokeTargetId(lic.id)}
                            className="text-xs font-medium text-red-700 hover:underline"
                          >
                            Revoke
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => updateLicenseStatus(lic.id, 'active')}
                            className="text-xs font-medium text-[#1D4ED8] hover:underline"
                          >
                            Restore
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={issueOpen}
        onClose={() => setIssueOpen(false)}
        title="Issue Licence Key"
        description="Generates a licence key assigned to the selected hospital tenant."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIssueOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleIssue}>
              Issue Key
            </Button>
          </>
        }
      >
        <form onSubmit={handleIssue} className="space-y-4">
          <FormField label="Hospital" htmlFor="lic-hosp" required>
            <select
              id="lic-hosp"
              value={hospitalId}
              onChange={(e) => setHospitalId(e.target.value)}
              className={inputClassName}
            >
              {state.hospitals.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Plan entitlement" htmlFor="lic-plan" required>
            <select
              id="lic-plan"
              value={planId}
              onChange={(e) => {
                setPlanId(e.target.value);
                const p = state.plans.find((pl) => pl.id === e.target.value);
                if (p) setMaxSeats(p.maxUsers);
              }}
              className={inputClassName}
            >
              {state.plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Max seats" htmlFor="lic-seats" required>
              <input
                id="lic-seats"
                type="number"
                min={1}
                value={maxSeats}
                onChange={(e) => setMaxSeats(Number(e.target.value))}
                className={`${inputClassName} font-mono tabular-nums`}
              />
            </FormField>
            <FormField label="Expiry date" htmlFor="lic-exp" required>
              <input
                id="lic-exp"
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className={`${inputClassName} font-mono`}
              />
            </FormField>
          </div>
          <FormField label="Notes" htmlFor="lic-notes">
            <textarea
              id="lic-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contract addendum or offline issuance reference"
              className={inputClassName}
            />
          </FormField>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(revokeTargetId)}
        onClose={() => setRevokeTargetId(null)}
        title="Revoke licence key?"
        description="Marks this licence key as revoked and pauses seat entitlements until restored."
        confirmLabel="Revoke Key"
        destructive
        onConfirm={() => {
          if (revokeTargetId) updateLicenseStatus(revokeTargetId, 'revoked');
        }}
      />
    </div>
  );
}
