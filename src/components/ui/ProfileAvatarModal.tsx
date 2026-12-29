import React, { useEffect, useRef, useState } from 'react';
import { Camera, RotateCcw, Trash2, Upload } from 'lucide-react';
import { ADMIN_PROFILE } from '../../data/seedData';
import { getInitials } from '../../services/formatters';
import { PlatformUser } from '../../types/ehmp';
import { Button } from './Button';
import { Modal } from './Modal';

interface ProfileAvatarModalProps {
  open: boolean;
  user: PlatformUser | null;
  onClose: () => void;
  onSave: (userId: string, avatarUrl: string | null) => void;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const TARGET_SIZE = 400;

function cropAndCompressAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file could not be decoded as an image.'));
      img.onload = () => {
        const size = Math.min(img.width, img.height);
        const sx = Math.max(0, Math.floor((img.width - size) / 2));
        const sy = Math.max(0, Math.floor((img.height - size) / 2));
        const canvas = document.createElement('canvas');
        canvas.width = TARGET_SIZE;
        canvas.height = TARGET_SIZE;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas rendering is unavailable in this browser.'));
          return;
        }
        ctx.fillStyle = '#0B0D10';
        ctx.fillRect(0, 0, TARGET_SIZE, TARGET_SIZE);
        ctx.drawImage(img, sx, sy, size, size, 0, 0, TARGET_SIZE, TARGET_SIZE);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ProfileAvatarModal({
  open,
  user,
  onClose,
  onSave,
}: ProfileAvatarModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && user) {
      setPreviewUrl(user.avatarUrl ?? null);
      setError('');
      setProcessing(false);
    }
  }, [open, user]);

  if (!user) return null;

  const isPrimarySuperAdmin = user.id === 'usr-super-admin';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please select a PNG, JPEG, or WebP image file.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('Image must be 5 MB or smaller.');
      return;
    }

    setError('');
    setProcessing(true);
    try {
      const dataUrl = await cropAndCompressAvatar(file);
      setPreviewUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setProcessing(false);
    }
  };

  const handleSave = () => {
    onSave(user.id, previewUrl);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Update Profile Picture"
      description={`Choose a square profile photo for ${user.name}.`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSave} disabled={processing}>
            Save Photo
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-col items-center gap-4">
          <div className="relative w-28 h-28 rounded-full overflow-hidden border-2 border-slate-200 bg-[#0B0D10] shadow-sm flex items-center justify-center">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <span className="font-display text-2xl font-bold text-white tracking-tight select-none">
                {getInitials(user.name)}
              </span>
            )}
          </div>

          <div className="text-center">
            <p className="text-sm font-semibold text-[#14171D]">{user.name}</p>
            <p className="text-xs text-slate-500">{user.role}</p>
          </div>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Upload profile picture"
        />

        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            type="button"
            variant="secondary"
            icon={<Upload className="w-4 h-4" />}
            disabled={processing}
            onClick={() => inputRef.current?.click()}
          >
            {processing ? 'Processing...' : 'Upload New Photo'}
          </Button>

          {isPrimarySuperAdmin && previewUrl !== ADMIN_PROFILE.avatarUrl ? (
            <Button
              type="button"
              variant="ghost"
              icon={<RotateCcw className="w-4 h-4" />}
              onClick={() => {
                setPreviewUrl(ADMIN_PROFILE.avatarUrl);
                setError('');
              }}
            >
              Restore Default
            </Button>
          ) : null}

          {previewUrl ? (
            <Button
              type="button"
              variant="ghost"
              icon={<Trash2 className="w-4 h-4 text-[#E52421]" />}
              onClick={() => {
                setPreviewUrl(null);
                setError('');
              }}
            >
              <span className="text-[#E52421]">Remove</span>
            </Button>
          ) : null}
        </div>

        <div className="rounded-lg bg-[#F8FAFC] border border-slate-200 px-3.5 py-2.5 flex items-start gap-2.5">
          <Camera className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
          <p className="text-xs text-slate-600 leading-relaxed">
            Photos are automatically center-cropped to a sharp 400×400 portrait and saved directly to your workspace profile. Accepts JPG, PNG, or WebP up to 5 MB.
          </p>
        </div>

        {error ? (
          <p className="text-xs font-medium text-[#E52421] text-center" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
