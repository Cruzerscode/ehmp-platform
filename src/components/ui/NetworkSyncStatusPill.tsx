import React, { useEffect, useState } from 'react';
import { CloudOff, RefreshCw, Wifi } from 'lucide-react';
import {
  getSyncSnapshot,
  subscribeSyncStatus,
  SyncStatusSnapshot,
  triggerManualSync,
} from '../../services/offlineSyncManager';

export function NetworkSyncStatusPill() {
  const [snap, setSnap] = useState<SyncStatusSnapshot>(() => getSyncSnapshot());

  useEffect(() => {
    return subscribeSyncStatus(setSnap);
  }, []);

  if (snap.status === 'offline') {
    return (
      <div
        role="status"
        aria-live="polite"
        title={
          snap.pendingCount > 0
            ? `${snap.pendingCount} pending change(s) saved locally and queued for sync.`
            : 'All changes are safely saved locally on this device.'
        }
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium bg-amber-50 border border-amber-200 text-amber-900 whitespace-nowrap shrink-0"
      >
        <CloudOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
        <span className="hidden sm:inline">Offline Mode (Saving Locally)</span>
        <span className="sm:hidden">Offline</span>
        {snap.pendingCount > 0 ? (
          <span className="font-mono font-semibold text-amber-800">({snap.pendingCount})</span>
        ) : null}
      </div>
    );
  }

  if (snap.status === 'syncing') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium bg-blue-50 border border-blue-200 text-blue-900 whitespace-nowrap shrink-0"
      >
        <RefreshCw className="w-3.5 h-3.5 text-blue-600 animate-spin shrink-0" />
        <span className="hidden sm:inline">Syncing Pending Changes...</span>
        <span className="sm:hidden">Syncing...</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void triggerManualSync()}
      title={
        snap.supabaseConfigured
          ? snap.pendingCount > 0
            ? `${snap.pendingCount} queued change(s). Click to sync now.`
            : 'Connected & synced with cloud database.'
          : 'Online — local persistence active. Configure VITE_SUPABASE_URL to enable cloud sync.'
      }
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium bg-emerald-50 border border-emerald-200 text-emerald-900 hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0"
    >
      <Wifi className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
      <span className="hidden md:inline">Online (Synced)</span>
      <span className="md:hidden">Online</span>
      {snap.pendingCount > 0 ? (
        <span className="font-mono font-semibold text-emerald-800">({snap.pendingCount})</span>
      ) : null}
    </button>
  );
}
