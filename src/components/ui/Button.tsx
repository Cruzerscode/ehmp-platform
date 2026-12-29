import React from 'react';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  icon,
  children,
  className = '',
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E52421] active:scale-[0.99]';

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary:
      'bg-[#E52421] text-white hover:bg-[#C81D1A] border border-transparent shadow-sm shadow-[#E52421]/15',
    dark: 'bg-[#14171D] text-white hover:bg-[#1E222A] border border-transparent',
    secondary:
      'bg-white text-[#14171D] border border-slate-200 hover:bg-slate-50 hover:border-slate-300',
    outline:
      'bg-transparent text-[#14171D] border border-slate-300 hover:bg-slate-100',
    ghost:
      'bg-transparent text-slate-600 hover:text-[#14171D] hover:bg-slate-100 border border-transparent',
    danger:
      'bg-[#B91C1C] text-white hover:bg-[#991B1B] border border-transparent',
  };

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'text-xs px-3 py-1.5 min-h-[32px]',
    md: 'text-sm px-4 py-2 min-h-[38px]',
    lg: 'text-sm px-5 py-2.5 min-h-[42px]',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...rest}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
      ) : icon ? (
        <span className="shrink-0">{icon}</span>
      ) : null}
      {children}
    </button>
  );
}
