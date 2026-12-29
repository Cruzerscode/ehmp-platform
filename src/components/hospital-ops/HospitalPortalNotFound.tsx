import React from 'react';
import { Building2, ShieldAlert } from 'lucide-react';

interface HospitalPortalNotFoundProps {
  tenantCode: string;
}

export function HospitalPortalNotFound({ tenantCode }: HospitalPortalNotFoundProps) {
  return (
    <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-8 text-center space-y-5">
        <div className="w-12 h-12 rounded-md bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-xl font-semibold text-[#0F172A]">
            Hospital Portal Not Found
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            No registered hospital workspace matches the portal code{' '}
            <span className="font-mono font-medium text-[#0F172A] bg-slate-100 px-1.5 py-0.5 rounded">
              {tenantCode}
            </span>
            .
          </p>
        </div>

        <div className="p-4 rounded-md bg-slate-50 border border-slate-200 text-left flex items-start gap-3">
          <Building2 className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
          <p className="text-xs text-slate-600 leading-relaxed">
            Please verify the direct portal link with your hospital IT administrator. Portal URLs are issued for each active hospital tenant in the format{' '}
            <span className="font-mono text-[#0F172A]">/hospital/TENANT-CODE</span>.
          </p>
        </div>
      </div>
    </div>
  );
}
