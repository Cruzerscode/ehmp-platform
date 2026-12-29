import React from 'react';
import { Building2, ShieldAlert } from 'lucide-react';
import { Multiv8XLogo } from '../ui/Multiv8XLogo';

interface HospitalPortalNotFoundProps {
  tenantCode: string;
}

export function HospitalPortalNotFound({ tenantCode }: HospitalPortalNotFoundProps) {
  return (
    <div className="min-h-screen multiv8x-obsidian-hero flex items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute inset-0 multiv8x-grid-pattern opacity-70 pointer-events-none" aria-hidden="true" />
      <div className="relative z-10 max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center space-y-5 shadow-2xl">
        <div className="flex justify-center">
          <Multiv8XLogo variant="light" size={28} />
        </div>

        <div className="w-11 h-11 rounded-lg bg-red-50 border border-red-200 text-[#E52421] flex items-center justify-center mx-auto">
          <ShieldAlert className="w-5 h-5" />
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-xl font-bold tracking-tight text-[#14171D]">
            Hospital Portal Not Found
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            No registered hospital workspace matches the portal code{' '}
            <span className="font-mono font-semibold text-[#14171D] bg-slate-100 px-1.5 py-0.5 rounded">
              {tenantCode}
            </span>
            .
          </p>
        </div>

        <div className="p-4 rounded-lg bg-[#F8FAFC] border border-slate-200 text-left flex items-start gap-3">
          <Building2 className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
          <p className="text-xs text-slate-600 leading-relaxed">
            Verify the direct portal link with your hospital IT administrator. Portal URLs follow the format{' '}
            <span className="font-mono text-[#14171D]">/hospital/TENANT-CODE</span>.
          </p>
        </div>

        <p className="text-[11px] text-slate-400">Powered by Multiv8X Technology</p>
      </div>
    </div>
  );
}
