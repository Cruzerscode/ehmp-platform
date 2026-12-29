import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { Modal } from './Modal';
import { Button } from './Button';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white text-[#0F172A] hover:bg-slate-50 font-medium transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-sm'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white text-[#0F172A] hover:bg-slate-50 font-medium transition-colors whitespace-nowrap shrink-0 ${
            compact ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-sm'
          }`}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Install on iOS</span>
        </button>

        <Modal
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          size="sm"
          title="Install EHMP on iPhone / iPad"
          footer={
            <Button variant="primary" onClick={() => setShowIOSGuide(false)}>
              Done
            </Button>
          }
        >
          <ol className="space-y-2 text-sm text-slate-700 list-decimal list-inside">
            <li>
              Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
            </li>
            <li>
              Scroll down and tap <strong>Add to Home Screen</strong>.
            </li>
            <li>
              Confirm by tapping <strong>Add</strong> for instant offline launch.
            </li>
          </ol>
        </Modal>
      </>
    );
  }

  return null;
}
