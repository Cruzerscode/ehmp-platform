import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building2,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  Link2,
  Loader2,
  Package,
  Plus,
  Search,
} from 'lucide-react';
import { HOSPITAL_TYPES } from '../data/seedData';
import { useEHMP } from '../context/EHMPContext';
import { useHospitalOps } from '../context/HospitalOpsContext';
import {
  downloadCsv,
  formatBillingCycleUnit,
  formatCurrency,
  formatDate,
  getContractedBillingAmount,
  hasCustomBillingAmount,
} from '../services/formatters';
import { buildCleanHospitalPortalUrl, buildHospitalPortalUrl, copyHospitalPortalUrl } from '../services/portalLink';
import { downloadCompleteHospitalBundle } from '../services/hospitalBundleExporter';
import { DeploymentType, HospitalRecord, HospitalStatus } from '../types/ehmp';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { HospitalMark } from '../components/ui/HospitalMark';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { HospitalDetailView } from '../components/hospitals/HospitalDetailView';
import { HospitalFormModal } from '../components/hospitals/HospitalFormModal';

type SortKey = 'name' | 'registrationDate' | 'status' | 'deploymentType';
type SortDir = 'asc' | 'desc';

const PAGE_SIZE = 7;

export function HospitalsPage() {
  const { state, selectedHospitalId, setSelectedHospitalId, notify } = useEHMP();
  const { launchHospital, previewHospitalPortal, getHospitalOpsData } = useHospitalOps();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | HospitalStatus>('all');
  const [deployFilter, setDeployFilter] = useState<'all' | DeploymentType>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [sortKey, setSortKey] = useState<SortKey>('registrationDate');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingHospital, setEditingHospital] = useState<HospitalRecord | null>(null);
  const [downloadingHospitalId, setDownloadingHospitalId] = useState<string | null>(null);

  const selectedHospital = useMemo(
    () => state.hospitals.find((h) => h.id === selectedHospitalId) ?? null,
    [state.hospitals, selectedHospitalId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = state.hospitals.filter((h) => {
      if (statusFilter !== 'all' && h.status !== statusFilter) return false;
      if (deployFilter !== 'all' && h.deploymentType !== deployFilter) return false;
      if (typeFilter !== 'all' && h.type !== typeFilter) return false;
      if (!q) return true;
      const adminName = h.administrators[0]?.name.toLowerCase() ?? '';
      return (
        h.name.toLowerCase().includes(q) ||
        h.tenantCode.toLowerCase().includes(q) ||
        h.city.toLowerCase().includes(q) ||
        h.country.toLowerCase().includes(q) ||
        h.email.toLowerCase().includes(q) ||
        adminName.includes(q)
      );
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'registrationDate') {
        cmp = new Date(a.registrationDate).getTime() - new Date(b.registrationDate).getTime();
      } else {
        cmp = String(a[sortKey]).localeCompare(String(b[sortKey]));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [state.hospitals, search, statusFilter, deployFilter, typeFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  if (selectedHospital) {
    return (
      <HospitalDetailView
        hospital={selectedHospital}
        onBack={() => setSelectedHospitalId(null)}
      />
    );
  }

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'registrationDate' ? 'desc' : 'asc');
    }
  };

  const sortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-[#0B1628]" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-[#0B1628]" />
    );
  };

  const handleExport = () => {
    downloadCsv(
      'ehmp-hospitals.csv',
      ['Tenant Code', 'Hospital Name', 'Type', 'City', 'Country', 'Deployment', 'Plan', 'Billing Cycle', 'Contracted Price (NGN)', 'Pricing Type', 'Status', 'Registered', 'Administrator', 'Admin Email'],
      filtered.map((h) => {
        const plan = state.plans.find((p) => p.id === h.planId);
        return [
          h.tenantCode,
          h.name,
          h.type,
          h.city,
          h.country,
          h.deploymentType,
          plan?.name ?? h.planId,
          h.billingCycle,
          getContractedBillingAmount(h, plan),
          hasCustomBillingAmount(h) ? 'Custom' : 'Standard',
          h.status,
          h.registrationDate,
          h.administrators[0]?.name ?? '',
          h.administrators[0]?.email ?? '',
        ];
      })
    );
    notify('success', 'CSV exported', `Exported ${filtered.length} hospital records.`);
  };

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setDeployFilter('all');
    setTypeFilter('all');
    setPage(1);
  };

  const handleCopyPortalLink = async (hospital: HospitalRecord) => {
    const { ok, url } = await copyHospitalPortalUrl(hospital);
    if (ok) {
      notify('success', 'Portal link copied', `${hospital.name} self-contained portal URL copied to clipboard.`);
    } else {
      notify('info', 'Portal link ready', url);
    }
  };

  const handleDownloadHospitalBundle = async (hospital: HospitalRecord) => {
    setDownloadingHospitalId(hospital.id);
    notify(
      'info',
      'Preparing hospital package...',
      `Packaging ${hospital.name} (${hospital.tenantCode}) with Windows installer and pre-seeded database.`
    );
    try {
      const liveOpsData = getHospitalOpsData(hospital.id);
      const { filename, fullServerBundle } = await downloadCompleteHospitalBundle(hospital, {
        existingOpsData: liveOpsData,
      });
      notify(
        'success',
        fullServerBundle ? 'Complete hospital package downloaded' : 'Hospital setup kit downloaded',
        fullServerBundle
          ? `Saved ${filename} with the full platform, Windows installer, pre-seeded database, and README.`
          : `Saved ${filename} with Windows installer, configuration, pre-seeded database, schema.sql, and README.`
      );
    } catch {
      notify('error', 'Download failed', `Could not package ${hospital.name}. Please try again.`);
    } finally {
      setDownloadingHospitalId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`Tenant Directory · ${state.hospitals.length} subscribed hospitals`}
        title="Hospitals"
        description="Manage subscribed hospital organizations, review deployment and subscription posture, register new tenants, or inspect full account configurations."
        actions={
          <>
            <Button variant="secondary" icon={<Download className="w-4 h-4" />} onClick={handleExport}>
              Export CSV
            </Button>
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => {
                setEditingHospital(null);
                setFormOpen(true);
              }}
            >
              Add Hospital
            </Button>
          </>
        }
      />

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, code, city, country, or administrator..."
              aria-label="Search hospitals"
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | HospitalStatus);
                setPage(1);
              }}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-700"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="trial">Trial</option>
              <option value="pending">Pending</option>
              <option value="suspended">Suspended</option>
            </select>

            <select
              aria-label="Filter by deployment"
              value={deployFilter}
              onChange={(e) => {
                setDeployFilter(e.target.value as 'all' | DeploymentType);
                setPage(1);
              }}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-700"
            >
              <option value="all">All deployments</option>
              <option value="cloud">Cloud</option>
              <option value="hybrid">Hybrid</option>
              <option value="on-premise">On-Premise</option>
            </select>

            <select
              aria-label="Filter by hospital type"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-700 max-w-[200px]"
            >
              <option value="all">All types</option>
              {HOSPITAL_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            {search || statusFilter !== 'all' || deployFilter !== 'all' || typeFilter !== 'all' ? (
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-medium text-[#1D4ED8] hover:underline px-2 py-1 whitespace-nowrap"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>

        {/* Table */}
        {paginated.length === 0 ? (
          state.hospitals.length === 0 ? (
            <EmptyState
              icon={<Building2 className="w-5 h-5" />}
              title="No hospitals registered yet"
              description="Onboard your first hospital tenant to create its operational workspace, licence key, and deployment record."
              action={
                <Button
                  variant="primary"
                  icon={<Plus className="w-4 h-4" />}
                  onClick={() => {
                    setEditingHospital(null);
                    setFormOpen(true);
                  }}
                >
                  Register Your First Hospital
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<Building2 className="w-5 h-5" />}
              title="No matching hospitals"
              description="Adjust your search terms or filters, or register a new hospital tenant."
              action={
                <Button variant="secondary" onClick={clearFilters}>
                  Clear Filters
                </Button>
              }
            />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                  <th className="py-3 px-5">
                    <button
                      type="button"
                      onClick={() => toggleSort('name')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                    >
                      Hospital {sortIcon('name')}
                    </button>
                  </th>
                  <th className="py-3 px-3 hidden xl:table-cell">Type</th>
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('deploymentType')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                    >
                      Deployment {sortIcon('deploymentType')}
                    </button>
                  </th>
                  <th className="py-3 px-3 hidden md:table-cell">Plan</th>
                  <th className="py-3 px-3 hidden lg:table-cell">Administrator</th>
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('registrationDate')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                    >
                      Registered {sortIcon('registrationDate')}
                    </button>
                  </th>
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('status')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                    >
                      Status {sortIcon('status')}
                    </button>
                  </th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13.5px]">
                {paginated.map((hospital) => {
                  const plan = state.plans.find((p) => p.id === hospital.planId);
                  const primaryAdmin = hospital.administrators[0];
                  return (
                    <tr
                      key={hospital.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-5">
                        <button
                          type="button"
                          onClick={() => setSelectedHospitalId(hospital.id)}
                          className="flex items-center gap-3 text-left group min-w-0"
                        >
                          <HospitalMark
                            name={hospital.name}
                            logoDataUrl={hospital.branding.logoDataUrl}
                            primaryColor={hospital.branding.primaryColor}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-[#0F172A] group-hover:text-[#1D4ED8] transition-colors truncate max-w-[240px]">
                              {hospital.name}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {hospital.city}, {hospital.country} ·{' '}
                              <span className="font-mono text-[11px]">{hospital.tenantCode}</span>
                            </p>
                          </div>
                        </button>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 hidden xl:table-cell max-w-[180px] truncate">
                        {hospital.type}
                      </td>
                      <td className="py-3 px-3 text-slate-700 capitalize whitespace-nowrap">
                        {hospital.deploymentType}
                      </td>
                      <td className="py-3 px-3 text-slate-700 hidden md:table-cell whitespace-nowrap">
                        <p className="font-medium text-slate-800">{plan?.name ?? '—'}</p>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                          {formatCurrency(getContractedBillingAmount(hospital, plan), 'NGN')} /{' '}
                          {formatBillingCycleUnit(hospital.billingCycle)}
                          {hasCustomBillingAmount(hospital) ? (
                            <span className="font-sans text-[#1D4ED8] ml-1">· Custom</span>
                          ) : null}
                        </p>
                      </td>
                      <td className="py-3 px-3 hidden lg:table-cell">
                        {primaryAdmin ? (
                          <div className="min-w-0 max-w-[190px]">
                            <p className="text-slate-800 truncate text-[13px]">{primaryAdmin.name}</p>
                            <p className="text-xs text-slate-500 truncate">{primaryAdmin.email}</p>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDate(hospital.registrationDate)}
                      </td>
                      <td className="py-3 px-3">
                        <StatusIndicator status={hospital.status} compact />
                      </td>
                      <td className="py-3 px-5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="primary"
                            icon={<ExternalLink className="w-3.5 h-3.5" />}
                            onClick={() => launchHospital(hospital.id)}
                          >
                            Launch Hospital Workspace
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={downloadingHospitalId === hospital.id}
                            icon={
                              downloadingHospitalId === hospital.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Package className="w-3.5 h-3.5 text-[#E52421]" />
                              )
                            }
                            onClick={() => void handleDownloadHospitalBundle(hospital)}
                            title={`Download complete standalone ${hospital.name} platform package (.zip) with installer and pre-seeded database`}
                          >
                            {downloadingHospitalId === hospital.id ? 'Bundling...' : 'Download Hospital'}
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<Link2 className="w-3.5 h-3.5" />}
                            onClick={() => void handleCopyPortalLink(hospital)}
                            title={`Copy ${buildCleanHospitalPortalUrl(hospital.tenantCode)}`}
                          >
                            Copy Portal Link
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<Eye className="w-3.5 h-3.5" />}
                            onClick={() => previewHospitalPortal(hospital.id)}
                            title="Preview standalone hospital portal in this tab"
                          >
                            Preview Hospital Portal
                          </Button>
                          <a
                            href={buildHospitalPortalUrl(hospital)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open Live Hospital Link in a new tab"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-[#0F172A] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            <span>Open Live Hospital Link</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => setSelectedHospitalId(hospital.id)}
                            aria-label={`View ${hospital.name}`}
                            title="View details"
                            className="p-1.5 rounded text-slate-500 hover:text-[#0B1628] hover:bg-slate-100"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingHospital(hospital);
                              setFormOpen(true);
                            }}
                            aria-label={`Edit ${hospital.name}`}
                            title="Edit hospital"
                            className="p-1.5 rounded text-slate-500 hover:text-[#0B1628] hover:bg-slate-100"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        <div className="px-5 py-3 bg-slate-50/70 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
          <span className="tabular-nums">
            Showing {filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
            {Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} hospitals
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <span className="px-2 font-mono tabular-nums text-slate-600">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <HospitalFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingHospital(null);
        }}
        editingHospital={editingHospital}
      />
    </div>
  );
}
