import React, { useState } from 'react';

interface Multiv8XLogoProps {
  /** 'dark' uses the white + crimson mark for dark obsidian backgrounds. 'light' uses obsidian + crimson for white/light backgrounds. */
  variant?: 'dark' | 'light';
  /** Height in pixels for the geometric mark. Width scales cleanly at ~1.39:1 aspect ratio. */
  size?: number;
  /** Optional wordmark rendered beside the geometric icon. */
  showWordmark?: boolean;
  /** Optional subtitle below the wordmark (e.g. "Enterprise Health Infrastructure"). */
  subtitle?: string;
  className?: string;
}

/**
 * Fallback crisp inline vector matching the official Multiv8X geometric mark
 * (obsidian/white slanted left chevron leg, intersecting crimson V-ribbon, crimson upward triangle).
 */
function Multiv8XFallbackSvg({ variant, size }: { variant: 'dark' | 'light'; size: number }) {
  const legColor = variant === 'dark' ? '#F8FAFC' : '#14171D';
  const width = Math.round(size * 1.38);
  return (
    <svg
      width={width}
      height={size}
      viewBox="0 0 138 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Crimson intersecting V-shaped ribbon */}
      <path
        d="M41.5 52.5L65.2 94.2C66.6 96.7 70.2 96.7 71.6 94.2L123.5 5.4C124.8 3.1 123.1 0.3 120.4 0.3H96.2C94.9 0.3 93.7 1 93 2.1L56.5 64.5L47.5 48.8L41.5 52.5Z"
        fill="#E52421"
      />
      {/* Left slanted obsidian/white geometric chevron leg */}
      <path
        d="M17.2 0.3C14.5 0.3 12.8 3.2 14.2 5.5L26.5 26.8L2.8 67.6C1.5 69.9 3.1 72.8 5.8 72.8H29.4C30.7 72.8 31.9 72.1 32.5 71L40.8 56.6L47.2 67.8C50.4 73.3 58.3 73.3 61.4 67.7L69.5 53.5L41.3 4.8C40 2.5 37.6 1 35 1L17.2 0.3Z"
        fill={legColor}
      />
      {/* Standalone crimson upward triangle accent */}
      <path
        d="M119.5 47.2L135.4 74.6C136.7 76.9 135 79.8 132.3 79.8H100.5C97.8 79.8 96.1 76.9 97.4 74.6L113.3 47.2C114.6 44.9 118.2 44.9 119.5 47.2Z"
        fill="#E52421"
      />
    </svg>
  );
}

/**
 * Official Multiv8X Technology geometric brand mark.
 * Renders the background-removed brand PNG assets for razor-sharp visual fidelity,
 * with a matched geometric inline SVG fallback.
 */
export function Multiv8XLogo({
  variant = 'dark',
  size = 28,
  showWordmark = false,
  subtitle,
  className = '',
}: Multiv8XLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = variant === 'dark' ? '/multiv8x-logo-dark.png' : '/multiv8x-logo-light.png';
  const wordmarkColor = variant === 'dark' ? 'text-white' : 'text-[#14171D]';
  const subtitleColor = variant === 'dark' ? 'text-slate-400' : 'text-slate-500';

  return (
    <span className={`inline-flex items-center gap-2.5 min-w-0 shrink-0 ${className}`}>
      {imgFailed ? (
        <Multiv8XFallbackSvg variant={variant} size={size} />
      ) : (
        <img
          src={src}
          alt="Multiv8X Technology"
          height={size}
          style={{ height: `${size}px`, width: 'auto' }}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="block shrink-0 object-contain select-none"
        />
      )}
      {showWordmark ? (
        <span className="min-w-0 leading-none">
          <span
            className={`block font-display font-bold tracking-tight text-[15px] whitespace-nowrap ${wordmarkColor}`}
          >
            Multiv8<span className="text-[#E52421]">X</span>
          </span>
          {subtitle ? (
            <span
              className={`block text-[10.5px] font-medium mt-1 whitespace-nowrap truncate ${subtitleColor}`}
            >
              {subtitle}
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
