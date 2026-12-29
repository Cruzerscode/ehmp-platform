import React, { useState } from 'react';
import { Check, Copy, Laptop, Network, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import {
  LanSyncSnapshot,
  probeAndRefreshLanSync,
} from '../../services/lanSyncClient';
import { triggerManualSync } from '../../services/offlineSyncManager';
import { formatDateTime } from '../../services/formatters';
import { Button } from './Button';
import { Modal } from './Modal';

interface LanSyncModalProps {
  open: boolean;
  onClose: () => void;
  lan: LanSyncSnapshot;
}

async function copyUrl(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fallback for restricted iframe environments
  }
  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function LanSyncModal({ open, onClose, lan }: LanSyncModalProps) {
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const handleCopy = async (url: string) => {
    const ok = await copyUrl(url);
    if (ok) {
      setCopiedUrl(url);
      window.setTimeout(() => setCopiedUrl(null), 2200);
    }
  };

  const handleSyncNow = async () => {
    setChecking(true);
    try {
      await Promise.all([probeAndRefreshLanSync(true), triggerManualSync()]);
    } finally {
      setChecking(false);
    }
  };

  const displayUrls =
    lan.urls.length > 0 ? lan.urls : [`http://localhost:${lan.port || 3000}`];

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="Local Network Setup (Hospital LAN)"
      description="Connect multiple hospital computers over your Wi-Fi or Ethernet router with real-time shared sync and zero internet requirement."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button
            variant="primary"
            icon={<RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />}
            onClick={() => void handleSyncNow()}
            disabled={checking}
          >
            {checking ? 'Checking...' : 'Sync Now'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Status Banner */}
        <div
          className={`flex items-start gap-3 p-4 rounded-lg border ${
            lan.connected
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-slate-50 border-slate-200 text-slate-800'
          }`}
        >
          {lan.connected ? (
            <Wifi className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          ) : (
            <WifiOff className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-semibold">
              {lan.connected
                ? `LAN Host Connected (${lan.hostIps[0] ?? 'localhost'})`
                : 'No Local LAN Host Detected'}
            </p>
            <p className="text-xs leading-relaxed opacity-85">
              {lan.connected
                ? `Shared local database is active (version v${lan.version}). Updates sync automatically across connected computers every 3 seconds.`
                : 'This browser is currently using local device storage (or Supabase cloud sync if configured). Run the local host server on one hospital PC to share live records over Wi-Fi or Ethernet.'}
            </p>
            {lan.connected && lan.lastSyncedAt ? (
              <p className="text-[11px] font-mono opacity-75">
                Last checked: {formatDateTime(lan.lastSyncedAt)}
              </p>
            ) : null}
          </div>
        </div>

        {/* Copyable LAN URLs */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <Network className="w-3.5 h-3.5" />
            Address for Other Hospital Computers
          </p>
          <div className="space-y-2">
            {displayUrls.map((url) => {
              const copied = copiedUrl === url;
              return (
                <div
                  key={url}
                  className="flex items-center justify-between gap-2 p-3 rounded-md border border-slate-200 bg-slate-50"
                >
                  <code className="font-mono text-sm font-semibold text-[#0F172A] truncate select-all">
                    {url}
                  </code>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                    onClick={() => void handleCopy(url)}
                  >
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Simple 3-Step Setup */}
        <div className="space-y-2.5 pt-2 border-t border-slate-200">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <Laptop className="w-3.5 h-3.5" />
            Quick 3-Step Hospital LAN Setup
          </p>
          <ol className="space-y-2 text-xs text-slate-600 leading-relaxed list-decimal list-inside">
            <li>
              On the main Reception/Admin computer, build and start the host server with{' '}
              <code className="font-mono px-1.5 py-0.5 bg-slate-100 rounded text-[#0F172A]">
                npm run build &amp;&amp; npm start
              </code>
              .
            </li>
            <li>
              Connect Reception, Doctor, Nurse, Pharmacy, and Lab computers to the same hospital Wi-Fi or Ethernet router.
            </li>
            <li>
              Open the copied <code className="font-mono text-[#0F172A]">http://&lt;LAN-IP&gt;:3000</code> link on each workstation. All patient charts, queues, shift clock-ins, and receipts sync automatically.
            </li>
          </ol>
        </div>
      </div>
    </Modal>
  );
}
