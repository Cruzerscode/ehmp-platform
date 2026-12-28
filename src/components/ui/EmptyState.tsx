import React from 'react';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6">
      <div className="w-11 h-11 rounded-md bg-slate-100 text-slate-500 flex items-center justify-center mb-3.5">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-[#0F172A] font-display">{title}</h3>
      <p className="mt-1 text-sm text-slate-600 max-w-md leading-relaxed">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-y divide-slate-200 animate-pulse" aria-busy="true" aria-label="Loading records">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-5 py-3.5">
          <div className="w-8 h-8 rounded bg-slate-200 shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 bg-slate-200 rounded w-1/3" />
            <div className="h-2.5 bg-slate-100 rounded w-1/5" />
          </div>
          <div className="h-3.5 bg-slate-200 rounded w-24 hidden md:block" />
          <div className="h-3.5 bg-slate-200 rounded w-20 hidden sm:block" />
          <div className="h-3.5 bg-slate-200 rounded w-16" />
        </div>
      ))}
    </div>
  );
}
