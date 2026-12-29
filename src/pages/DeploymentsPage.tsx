import React, { useMemo, useState } from 'react';
import { Cloud, Download, Edit3, HardDrive, Network, Search } from 'lucide-react';
import { useEHMP } from '../context/EHMPContext';
import { useHospitalOps } from '../context/HospitalOpsContext';
import { formatDate, formatRelativeTime } from '../services/formatters';
import {
  buildHospitalNodeInstallerFilename,
  downloadHospitalNodeInstaller,
} from '../services/nodeProvisioning';
import { ConnectionStatus, DeploymentHealth, DeploymentRecord, DeploymentType } from '../types/ehmp';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { FormField, inputClassName } from '../components/ui/FormField';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusIndicator } from '../components/ui/StatusIndicator';

export function DeploymentsPage() {
  const { state, updateDeployment, navigate, notify } = useEHMP();
  const { getHospitalOpsData } = useHospitalOps();
  const [typeFilter, setTypeFilter] = useState<'all' | DeploymentType>('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<DeploymentRecord | null>(null);
  const [editVersion, setEditVersion] = useState('');
  const [editHealth, setEditHealth] = useState<DeploymentHealth>('healthy');
  const [editConn, setEditConn] = useState<ConnectionStatus>('connected');
  const [editNotes, setEditNotes] = useState('');

  const counts = useMemo(
    () => ({
      cloud: state.deployments.filter((d) => d.type === 'cloud').length,
      onPrem: state.deployments.filter((d) => d.type === 'on-premise').length,
      hybrid: state.deployments.filter((d) => d.type === 'hybrid').length,
      healthy: state.deployments.filter((d) => d.health === 'healthy').length,
    }),
    [state.deployments]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.deployments.filter((d) => {
      if (typeFilter !== 'all' && d.type !== typeFilter) return false;
      if (!q) return true;
      const hospitalName = state.hospitals.find((h) => h.id === d.hospitalId)?.name.toLowerCase() ?? '';
      return (
        d.environmentName.toLowerCase().includes(q) ||
        d.regionOrSite.toLowerCase().includes(q) ||
        hospitalName.includes(q)
      );
    });
  }, [state.deployments, state.hospitals, typeFilter, search]);

  const openEdit = (dep: DeploymentRecord) => {
    setEditing(dep);
    setEditVersion(dep.appVersion);
    setEditHealth(dep.health);
    setEditConn(dep.connectionStatus);
    setEditNotes(dep.notes);
  };

  const saveEdit = () => {
    if (!editing) return;
    updateDeployment(editing.id, {
      appVersion: editVersion.trim() || editing.appVersion,
      health: editHealth,
      connectionStatus: editConn,
      notes: editNotes.trim(),
    });
    setEditing(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Infrastructure Catalogue · Multi-Tenant Topology"
        title="Deployments"
        description="Reference overview of Cloud, On-Premise, and Hybrid hospital environments, application versions, reported health, and last recorded synchronization timestamps."
      />

      {/* Topology Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {[
          {
            key: 'cloud' as const,
            label: 'Cloud Deployments',
            count: counts.cloud,
            desc: 'Platform-managed multi-tenant & dedicated cloud clusters.',
            Icon: Cloud,
          },
          {
            key: 'hybrid' as const,
            label: 'Hybrid Deployments',
            count: counts.hybrid,
            desc: 'Cloud control plane paired with local hospital edge nodes.',
            Icon: Network,
          },
          {
            key: 'on-premise' as const,
            label: 'On-Premise Deployments',
            count: counts.onPrem,
            desc: 'Customer-hosted sovereign data centres and offline bundles.',
            Icon: HardDrive,
          },
        ].map(({ key, label, count, desc, Icon }) => {
          const active = typeFilter === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTypeFilter(active ? 'all' : key)}
              className={`text-left bg-white border rounded-lg p-5 transition-colors ${
                active ? 'border-[#0B1628] ring-1 ring-[#0B1628]' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{label}</span>
                <Icon className="w-4 h-4 text-slate-400" />
              </div>
              <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">
                {count}
              </p>
              <p className="mt-1 text-xs text-slate-500 leading-relaxed">{desc}</p>
            </button>
          );
        })}
      </div>

      {/* 3-Step Hospital Node Deployment Guide */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-3">
          Fast Hospital Node Provisioning (Cloud &amp; On-Premise LAN)
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600 leading-relaxed">
          <div className="p-3.5 rounded-md border border-slate-200 bg-slate-50/70 space-y-1">
            <p className="font-semibold text-[#0F172A]">1. Cloud Access</p>
            <p>
              Share each hospital&apos;s direct{' '}
              <span className="font-mono text-[#0F172A]">/hospital/&lt;CODE&gt;</span> URL for instant browser access.
            </p>
          </div>
          <div className="p-3.5 rounded-md border border-slate-200 bg-slate-50/70 space-y-1">
            <p className="font-semibold text-[#0F172A]">2. On-Premise / Hybrid LAN Server</p>
            <p>
              Download <span className="font-mono text-[#0F172A]">Setup-Multiv8X-&lt;CODE&gt;.bat</span>, place it in the Master Software folder on the Host PC, and double-click to install.
            </p>
          </div>
          <div className="p-3.5 rounded-md border border-slate-200 bg-slate-50/70 space-y-1">
            <p className="font-semibold text-[#0F172A]">3. Initial Admin Login</p>
            <p>
              Select the Primary Administrator from the dropdown and sign in with password{' '}
              <span className="font-mono font-semibold text-[#0F172A]">admin</span>.
            </p>
          </div>
        </div>
      </div>

      {/* Deployment Inventory Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search environment, hospital, or region..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <div className="text-xs text-slate-500">
            {counts.healthy} of {state.deployments.length} environments healthy
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Cloud className="w-5 h-5" />}
            title={state.deployments.length === 0 ? 'No hospital deployments yet' : 'No matching deployments'}
            description={
              state.deployments.length === 0
                ? 'Deployment records are created automatically whenever a hospital tenant is registered.'
                : 'Adjust your search query or topology filter to view environments.'
            }
            action={
              state.deployments.length === 0 ? (
                <Button variant="primary" onClick={() => navigate('hospitals')}>
                  Register Your First Hospital
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearch('');
                    setTypeFilter('all');
                  }}
                >
                  Clear Filters
                </Button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                  <th className="py-3 px-5">Hospital &amp; Environment</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3 hidden lg:table-cell">Region / Site</th>
                  <th className="py-3 px-3">Version</th>
                  <th className="py-3 px-3">Health</th>
                  <th className="py-3 px-3 hidden md:table-cell">Connection</th>
                  <th className="py-3 px-3">Last Sync</th>
                  <th className="py-3 px-5 text-right">Installer / Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13.5px]">
                {filtered.map((dep) => {
                  const hospital = state.hospitals.find((h) => h.id === dep.hospitalId);
                  return (
                    <tr key={dep.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5">
                        <button
                          type="button"
                          onClick={() => hospital && navigate('hospitals', hospital.id)}
                          className="text-left group"
                        >
                          <p className="font-medium text-[#0F172A] group-hover:text-[#1D4ED8]">
                            {hospital?.name ?? 'Unknown'}
                          </p>
                          <p className="text-xs font-mono text-slate-500">{dep.environmentName}</p>
                        </button>
                      </td>
                      <td className="py-3 px-3 capitalize text-slate-700 whitespace-nowrap">
                        {dep.type}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 hidden lg:table-cell">
                        {dep.regionOrSite}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-[#0F172A] whitespace-nowrap">
                        {dep.appVersion}
                      </td>
                      <td className="py-3 px-3">
                        <StatusIndicator status={dep.health} compact />
                      </td>
                      <td className="py-3 px-3 hidden md:table-cell">
                        <StatusIndicator status={dep.connectionStatus} compact />
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-500 whitespace-nowrap" title={formatDate(dep.lastSyncAt, true)}>
                        {formatRelativeTime(dep.lastSyncAt)}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          {hospital ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={<Download className="w-3.5 h-3.5" />}
                              title={`Download ${buildHospitalNodeInstallerFilename(hospital)} (pre-seeded for offline first boot)`}
                              onClick={() => {
                                const filename = downloadHospitalNodeInstaller(hospital, {
                                  existingOpsData: getHospitalOpsData(hospital.id),
                                });
                                notify(
                                  'success',
                                  'Hospital Node Installer downloaded',
                                  `Saved ${filename} with pre-seeded offline data for ${hospital.name}.`
                                );
                              }}
                            >
                              Download .bat
                            </Button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => openEdit(dep)}
                            aria-label={`Edit deployment record ${dep.environmentName}`}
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
      </div>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Update Deployment Record"
        description={
          editing
            ? `Editing environment metadata for ${editing.environmentName}.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={saveEdit}>
              Save Metadata
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <FormField label="Recorded app version" htmlFor="dep-version">
            <input
              id="dep-version"
              type="text"
              value={editVersion}
              onChange={(e) => setEditVersion(e.target.value)}
              className={`${inputClassName} font-mono`}
            />
          </FormField>
          <FormField label="Health status" htmlFor="dep-health">
            <select
              id="dep-health"
              value={editHealth}
              onChange={(e) => setEditHealth(e.target.value as DeploymentHealth)}
              className={inputClassName}
            >
              <option value="healthy">Healthy</option>
              <option value="degraded">Degraded</option>
              <option value="maintenance">Maintenance</option>
              <option value="offline">Offline</option>
            </select>
          </FormField>
          <FormField label="Connection status" htmlFor="dep-conn">
            <select
              id="dep-conn"
              value={editConn}
              onChange={(e) => setEditConn(e.target.value as ConnectionStatus)}
              className={inputClassName}
            >
              <option value="connected">Connected</option>
              <option value="intermittent">Intermittent</option>
              <option value="pending_setup">Pending setup</option>
              <option value="disconnected">Disconnected</option>
            </select>
          </FormField>
          <FormField label="Operations notes" htmlFor="dep-notes">
            <textarea
              id="dep-notes"
              rows={3}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              className={inputClassName}
            />
          </FormField>
        </div>
      </Modal>
    </div>
  );
}
