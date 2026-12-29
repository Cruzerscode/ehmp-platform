import React, { useMemo, useState } from 'react';
import { Activity, Download, Search } from 'lucide-react';
import { useEHMP } from '../context/EHMPContext';
import { downloadCsv, formatDate } from '../services/formatters';
import { ActivityCategory } from '../types/ehmp';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';

const CATEGORIES: Array<'all' | ActivityCategory> = [
  'all',
  'hospital',
  'subscription',
  'branding',
  'module',
  'deployment',
  'license',
  'user',
  'settings',
];

export function ActivityLogsPage() {
  const { state, notify } = useEHMP();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | ActivityCategory>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.activityLogs.filter((entry) => {
      if (category !== 'all' && entry.category !== category) return false;
      if (!q) return true;
      return (
        entry.action.toLowerCase().includes(q) ||
        entry.targetName.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q) ||
        entry.actorName.toLowerCase().includes(q)
      );
    });
  }, [state.activityLogs, search, category]);

  const handleExport = () => {
    downloadCsv(
      'ehmp-activity-logs.csv',
      ['Timestamp', 'Actor', 'Role', 'Category', 'Severity', 'Action', 'Target', 'Details'],
      filtered.map((e) => [
        e.timestamp,
        e.actorName,
        e.actorRole,
        e.category,
        e.severity,
        e.action,
        e.targetName,
        e.details,
      ])
    );
    notify('success', 'Audit log exported', `Downloaded ${filtered.length} activity entries.`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`Audit Trail · ${state.activityLogs.length} recorded events`}
        title="Activity Logs"
        description="Chronological audit trail of actions taken across hospitals, plans, branding, modules, licences, and platform users."
        actions={
          <Button variant="secondary" icon={<Download className="w-4 h-4" />} onClick={handleExport}>
            Export CSV
          </Button>
        }
      />

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search action, actor, hospital, or details..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value as 'all' | ActivityCategory)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white capitalize"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c} className="capitalize">
                {c === 'all' ? 'All categories' : c}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Activity className="w-5 h-5" />}
            title={state.activityLogs.length === 0 ? 'No activity recorded yet' : 'No matching activity logs'}
            description={
              state.activityLogs.length === 0
                ? 'Administrative actions across hospitals, subscriptions, licences, and settings will appear here automatically.'
                : 'Try a different search query or category filter.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                  <th className="py-3 px-5">Timestamp</th>
                  <th className="py-3 px-3">Actor</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Action &amp; Details</th>
                  <th className="py-3 px-5 text-right">Severity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {filtered.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70 align-top">
                    <td className="py-3.5 px-5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDate(entry.timestamp, true)}
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <p className="font-medium text-[#0F172A]">{entry.actorName}</p>
                      <p className="text-xs text-slate-500">{entry.actorRole}</p>
                    </td>
                    <td className="py-3.5 px-3 capitalize text-slate-600 whitespace-nowrap">
                      {entry.category}
                    </td>
                    <td className="py-3.5 px-3 max-w-lg">
                      <p className="font-medium text-[#0F172A]">
                        {entry.action} — <span className="text-slate-600 font-normal">{entry.targetName}</span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{entry.details}</p>
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <span
                        className={`text-xs font-medium capitalize ${
                          entry.severity === 'critical'
                            ? 'text-red-700'
                            : entry.severity === 'warning'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {entry.severity}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
