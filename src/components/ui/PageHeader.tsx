import React from 'react';

interface PageHeaderProps {
  title: string;
  description: string;
  meta?: string;
  actions?: React.ReactNode;
}

export function PageHeader({ title, description, meta, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200/90">
      <div className="min-w-0">
        {meta ? (
          <p className="text-xs font-medium text-slate-500 mb-1.5 flex items-center gap-2">
            <span>{meta}</span>
          </p>
        ) : null}
        <h1 className="text-2xl sm:text-[28px] font-bold text-[#14171D] font-display tracking-tight leading-tight [text-wrap:balance]">
          {title}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 max-w-2xl leading-relaxed">{description}</p>
      </div>
      {actions ? (
        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">{actions}</div>
      ) : null}
    </div>
  );
}
