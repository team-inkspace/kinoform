import React from 'react';

interface KinoformLogoProps {
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Bespoke KINOFORM aperture play-frame mark.
 * Sharp chamfered cinema frame with a sculpted negative-space K / play prism.
 */
export function KinoformLogo({ compact = false, size = 'md', className = '' }: KinoformLogoProps) {
  const iconSize = size === 'lg' ? 'h-9 w-9' : size === 'sm' ? 'h-6 w-6' : 'h-7 w-7';
  const textSize = size === 'lg' ? 'text-[22px]' : size === 'sm' ? 'text-[14px]' : 'text-[17px]';

  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 select-none ${className}`}>
      <svg
        viewBox="0 0 36 36"
        className={`${iconSize} shrink-0 drop-shadow-[0_2px_10px_rgba(229,9,20,0.28)]`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="kf-frame-grad" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF3344" />
            <stop offset="55%" stopColor="#E50914" />
            <stop offset="100%" stopColor="#8B5CF6" />
          </linearGradient>
          <linearGradient id="kf-inner-shine" x1="0" y1="0" x2="0" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Outer cinema-frame squircle */}
        <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#kf-frame-grad)" />
        {/* Subtle top gloss bevel */}
        <rect x="2.75" y="2.75" width="30.5" height="30.5" rx="8.25" stroke="url(#kf-inner-shine)" strokeWidth="1.2" />
        {/* Dark core aperture for high-contrast cinema precision */}
        <rect x="6.5" y="6.5" width="23" height="23" rx="5.5" fill="#0B0B0F" fillOpacity="0.92" />
        {/* Sculpted K-stem + kinetic play prism */}
        <rect x="11.5" y="11" width="3.2" height="14" rx="1.6" fill="#FFFFFF" />
        <path
          d="M16.4 18.0C16.4 17.55 16.65 17.13 17.04 16.9L23.5 11.4C24.22 10.78 25.3 11.3 25.3 12.24V23.76C25.3 24.7 24.22 25.22 23.5 24.6L17.04 19.1C16.65 18.87 16.4 18.45 16.4 18.0Z"
          fill="#FFFFFF"
        />
        {/* Accent shutter notch */}
        <path d="M21.2 15.9L25.3 12.24V16.8L21.2 15.9Z" fill="#A855F7" fillOpacity="0.88" />
      </svg>
      {!compact && (
        <span
          className={`font-display ${textSize} font-bold tracking-[0.06em] uppercase whitespace-nowrap text-[var(--text-primary)] leading-none`}
        >
          KINO<span className="font-normal text-[var(--text-secondary)]">FORM</span>
        </span>
      )}
    </span>
  );
}
