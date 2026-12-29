import React, { useEffect, useState } from 'react';
import { CloudOff, Network, RefreshCw, Wifi } from 'lucide-react';
import {
  getSyncSnapshot,
  subscribeSyncStatus,
  SyncStatusSnapshot,
} from '../../services/offlineSyncManager';
import {
  getLanSyncSnapshot,
  LanSyncSnapshot,
  subscribeLanSyncStatus,
} from '../../services/lanSyncClient';
import { LanSyncModal } from './LanSyncModal';

export function NetworkSyncStatusPill() {
  const [snap, setSnap] = useState<SyncStatusSnapshot>(() => getSyncSnapshot());
  const [lan, setLan] = useState<LanSyncSnapshot>(() => getLanSyncSnapshot());
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    const unsubCloud = subscribeSyncStatus(setSnap);
    const unsubLan = subscribeLanSyncStatus(setLan);
    return () => {
      unsubCloud();
      unsubLan();
    };
  }, []);

  const primaryIp = lan.hostIps[0] || 'localhost';

  if (lan.connected) {
    return (
      <>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          title={`LAN Host Connected (${primaryIp}). Click to view hospital network setup and copy link for other computers.`}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium bg-emerald-50 border border-emerald-200 text-emerald-900 hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0"
        >
          {lan.syncing ? (
            <RefreshCw className="w-3.5 h-3.5 text-emerald-700 animate-spin shrink-0" />
          ) : (
            <Network className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          )}
          <span className="hidden md:inline">
            LAN Host Connected ({primaryIp})
          </span>
          <span className="md:hidden">LAN ({primaryIp})</span>
        </button>
        <LanSyncModal open={modalOpen} onClose={() => setModalOpen(false)} lan={lan} />
      </>
    );
  }

  if (snap.status === 'offline') {
    return (
      <>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          title={
            snap.pendingCount > 0
              ? `${snap.pendingCount} pending change(s) saved locally. Click for Local Network Setup.`
              : 'All changes saved locally on this device. Click for Local Network Setup.'
          }
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium bg-amber-50 border border-amber-200 text-amber-900 hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0"
        >
          <CloudOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span className="hidden sm:inline">Offline Mode (Saving Locally)</span>
          <span className="sm:hidden">Offline</span>
          {snap.pendingCount > 0 ? (
            <span className="font-mono font-semibold text-amber-800">({snap.pendingCount})</span>
          ) : null}
        </button>
        <LanSyncModal open={modalOpen} onClose={() => setModalOpen(false)} lan={lan} />
      </>
    );
  }

  if (snap.status === 'syncing') {
    return (
      <>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium bg-blue-50 border border-blue-200 text-blue-900 hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5 text-blue-600 animate-spin shrink-0" />
          <span className="hidden sm:inline">Syncing Pending Changes...</span>
          <span className="sm:hidden">Syncing...</span>
        </button>
        <LanSyncModal open={modalOpen} onClose={() => setModalOpen(false)} lan={lan} />
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        title={
          snap.supabaseConfigured
            ? snap.pendingCount > 0
              ? `${snap.pendingCount} queued change(s). Click for sync & Local Network Setup.`
              : 'Connected & synced with cloud database. Click for Local Network Setup.'
            : 'Online — local persistence active. Click for Local Network Setup.'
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
      <LanSyncModal open={modalOpen} onClose={() => setModalOpen(false)} lan={lan} />
    </>
  );
}
