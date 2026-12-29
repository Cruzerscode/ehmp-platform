import React from 'react';

export interface TabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
}

interface TabsProps<T extends string> {
  items: TabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
}

export function Tabs<T extends string>({ items, activeId, onChange }: TabsProps<T>) {
  return (
    <div className="border-b border-slate-200 overflow-x-auto">
      <nav className="flex items-center gap-6 min-w-max" role="tablist">
        {items.map((tab) => {
          const active = tab.id === activeId;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(tab.id)}
              className={`relative py-3 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors border-b-2 -mb-px ${
                active
                  ? 'border-[#E52421] text-[#14171D]'
                  : 'border-transparent text-slate-500 hover:text-[#14171D] hover:border-slate-300'
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === 'number' ? (
                <span
                  className={`ml-1.5 text-xs font-mono tabular-nums ${
                    active ? 'text-[#E52421]' : 'text-slate-400'
                  }`}
                >
                  {tab.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
