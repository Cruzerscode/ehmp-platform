import React, { useMemo } from 'react';
import { Search, X } from 'lucide-react';
import { PharmacyMedication } from '../../types/hospitalOps';

export const CORE_INVENTORY_CATEGORIES = [
  'All',
  'Antibiotic',
  'Analgesic',
  'Antimalarial',
  'Consumable',
  'IV Fluids',
  'Emergency Drug',
] as const;

export function matchesInventoryCategory(med: PharmacyMedication, selectedCategory: string): boolean {
  if (!selectedCategory || selectedCategory === 'All') return true;
  const target = selectedCategory.toLowerCase();
  const cat = (med.category || '').toLowerCase();
  const form = (med.dosageForm || '').toLowerCase();
  if (target === 'consumable') {
    return cat.includes('consumable') || form.includes('consumable');
  }
  if (target === 'iv fluids') {
    return cat.includes('iv fluid') || form.includes('iv fluid');
  }
  return cat === target || cat.includes(target);
}

export function filterInventoryItems(
  medications: PharmacyMedication[],
  query: string,
  selectedCategory: string
): PharmacyMedication[] {
  const q = query.trim().toLowerCase();
  return medications.filter((m) => {
    if (!matchesInventoryCategory(m, selectedCategory)) return false;
    if (!q) return true;
    return (
      m.name.toLowerCase().includes(q) ||
      m.genericName.toLowerCase().includes(q) ||
      m.sku.toLowerCase().includes(q) ||
      m.category.toLowerCase().includes(q) ||
      m.dosageForm.toLowerCase().includes(q) ||
      m.batchNumber.toLowerCase().includes(q) ||
      m.strength.toLowerCase().includes(q)
    );
  });
}

interface InventorySearchControlsProps {
  medications: PharmacyMedication[];
  query: string;
  onQueryChange: (value: string) => void;
  selectedCategory: string;
  onCategoryChange: (category: string) => void;
  filteredCount: number;
  placeholder?: string;
}

export function InventorySearchControls({
  medications,
  query,
  onQueryChange,
  selectedCategory,
  onCategoryChange,
  filteredCount,
  placeholder = 'Search by drug/item name, generic name, SKU, category, or batch...',
}: InventorySearchControlsProps) {
  const categories = useMemo(() => {
    const coreSet = new Set<string>(CORE_INVENTORY_CATEGORIES.map((c) => c.toLowerCase()));
    const extras: string[] = [];
    for (const m of medications) {
      const cat = (m.category || '').trim();
      if (!cat) continue;
      const lower = cat.toLowerCase();
      if (coreSet.has(lower)) continue;
      // Avoid duplicate pills when a core filter already covers substring variants like "Medical Consumable"
      if (lower.includes('consumable') || lower.includes('iv fluid')) continue;
      coreSet.add(lower);
      extras.push(cat);
    }
    return [...CORE_INVENTORY_CATEGORIES, ...extras.sort()];
  }, [medications]);

  return (
    <div className="p-4 border-b border-slate-200 bg-slate-50/50 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-2xl">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={placeholder}
            aria-label="Search Inventory"
            className="w-full pl-9 pr-9 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#14171D]/15 focus:border-[#14171D]"
          />
          {query ? (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              aria-label="Clear inventory search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : null}
        </div>
        <span className="text-xs font-mono text-slate-600 tabular-nums shrink-0">
          {filteredCount} of {medications.length} item(s)
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter inventory by category">
        {categories.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => onCategoryChange(cat)}
              aria-pressed={active}
              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#14171D] text-white border-[#14171D]'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-[#0F172A]'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>
    </div>
  );
}
