import React, { useMemo, useState } from 'react';
import { Package, Search } from 'lucide-react';
import { useEHMP } from '../context/EHMPContext';
import { formatCurrency } from '../services/formatters';
import { ModuleCategory } from '../types/ehmp';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusIndicator } from '../components/ui/StatusIndicator';

const CATEGORIES: Array<'all' | ModuleCategory> = [
  'all',
  'Clinical Core',
  'Patient Services',
  'Diagnostics & Ancillary',
  'Operations & Finance',
  'Analytics & Access',
];

export function ModulesPage() {
  const { state, toggleGlobalModule } = useEHMP();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | ModuleCategory>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.modules.filter((m) => {
      if (category !== 'all' && m.category !== category) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q)
      );
    });
  }, [state.modules, search, category]);

  const activeCount = state.modules.filter((m) => m.globallyEnabled).length;

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`Module Catalogue · ${activeCount} of ${state.modules.length} active`}
        title="Modules"
        description="Manage global availability for the 15 clinical, diagnostic, financial, and patient-facing modules across the EHMP platform catalogue."
      />

      {/* Search & Category Filter */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto max-w-full">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors ${
                category === cat
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              {cat === 'all' ? 'All modules' : cat}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search module name or code..."
            className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
      </div>

      {/* Catalogue Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Package className="w-5 h-5" />}
            title="No modules found"
            description="Adjust your search query or choose another category."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                  <th className="py-3 px-5">Module</th>
                  <th className="py-3 px-3 hidden md:table-cell">Category</th>
                  <th className="py-3 px-3">Version</th>
                  <th className="py-3 px-3 text-right hidden sm:table-cell">Add-on Pricing</th>
                  <th className="py-3 px-3 text-right">Hospitals</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-5 text-right">Catalogue Toggle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13.5px]">
                {filtered.map((mod) => {
                  const adoption = state.hospitals.filter((h) =>
                    h.enabledModuleIds.includes(mod.id)
                  ).length;
                  return (
                    <tr key={mod.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-5 max-w-md">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-[#0F172A]">{mod.name}</span>
                          <span className="font-mono text-[11px] text-slate-400">{mod.code}</span>
                          {mod.isCore ? (
                            <span className="text-[11px] text-slate-500">· Core</span>
                          ) : null}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                          {mod.description}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-600 hidden md:table-cell whitespace-nowrap">
                        {mod.category}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        v{mod.version}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-slate-700 hidden sm:table-cell whitespace-nowrap">
                        {mod.isCore ? 'Included' : `${formatCurrency(mod.monthlyAddonPrice)}/mo`}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-[#0F172A] whitespace-nowrap">
                        {adoption} / {state.hospitals.length}
                      </td>
                      <td className="py-3.5 px-3">
                        <StatusIndicator
                          status={mod.globallyEnabled ? 'active' : 'disabled'}
                          compact
                        />
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={mod.globallyEnabled}
                          aria-label={`Toggle ${mod.name} global availability`}
                          onClick={() => toggleGlobalModule(mod.id)}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                            mod.globallyEnabled ? 'bg-[#0B1628]' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                              mod.globallyEnabled ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
