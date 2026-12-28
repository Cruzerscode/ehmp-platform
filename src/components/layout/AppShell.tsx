import React from 'react';
import { useEHMP } from '../../context/EHMPContext';
import { ToastContainer } from '../ui/ToastContainer';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { sidebarCollapsed, state } = useEHMP();

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#0F172A]">
      <Sidebar />
      <div
        className={`flex flex-col min-h-screen transition-[padding-left] duration-200 ${
          sidebarCollapsed ? 'lg:pl-[68px]' : 'lg:pl-[248px]'
        }`}
      >
        <TopBar />
        {state.settings.maintenanceBannerEnabled && state.settings.maintenanceBannerMessage ? (
          <div className="px-4 sm:px-6 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-900">
            <span className="font-medium">Notice (Demo setting):</span>{' '}
            {state.settings.maintenanceBannerMessage}
          </div>
        ) : null}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>
        <footer className="border-t border-slate-200/80 px-4 sm:px-6 lg:px-8 py-3.5 text-xs text-slate-500 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            {state.settings.operatorOrganization} · EHMP Control Centre
          </span>
          <span>
            Demonstration prototype — all records are simulated locally in this browser.
          </span>
        </footer>
      </div>
      <ToastContainer />
    </div>
  );
}
