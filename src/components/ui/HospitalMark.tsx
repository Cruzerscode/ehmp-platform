import React from 'react';
import { getContrastText, getInitials } from '../../services/formatters';

interface HospitalMarkProps {
  name: string;
  logoDataUrl?: string | null;
  primaryColor?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export function HospitalMark({
  name,
  logoDataUrl,
  primaryColor = '#14171D',
  size = 'md',
}: HospitalMarkProps) {
  const sizes = {
    sm: 'w-8 h-8 text-[11px] rounded-md',
    md: 'w-9 h-9 text-xs rounded-lg',
    lg: 'w-12 h-12 text-sm rounded-lg',
    xl: 'w-16 h-16 text-lg rounded-xl',
  };

  if (logoDataUrl) {
    return (
      <div
        className={`${sizes[size]} bg-white border border-slate-200 flex items-center justify-center overflow-hidden shrink-0`}
      >
        <img
          src={logoDataUrl}
          alt={`${name} logo`}
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain p-0.5"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizes[size]} font-display font-semibold tracking-tight flex items-center justify-center shrink-0 select-none`}
      style={{
        backgroundColor: primaryColor,
        color: getContrastText(primaryColor),
      }}
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );
}
