import React from 'react';

export const RAINBOW_COLOR = 'rainbow';

export const RAINBOW_GRADIENT =
  'linear-gradient(135deg, #ef4444 0%, #f97316 18%, #facc15 36%, #22c55e 55%, #3b82f6 76%, #9333ea 100%)';

export function isRainbowColor(color?: string): boolean {
  if (!color) return false;
  const c = color.trim().toLowerCase();
  return c === 'rainbow' || c.startsWith('linear-gradient');
}

export function isLightColor(hex?: string): boolean {
  if (!hex || isRainbowColor(hex)) return false;
  const clean = hex.trim().replace('#', '');
  if (clean.length !== 6 && clean.length !== 3) return false;
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62;
}

export function getVendorSwatchStyle(color?: string): React.CSSProperties {
  if (!color) return { backgroundColor: '#6b7280' };
  if (isRainbowColor(color)) {
    return { background: RAINBOW_GRADIENT };
  }
  const clean = color.trim().toLowerCase();
  if (clean === '#ffffff' || clean === '#fff' || clean === 'white') {
    return {
      backgroundColor: '#ffffff',
      boxShadow: 'inset 0 0 0 1.5px rgba(24, 24, 27, 0.35)',
    };
  }
  return { backgroundColor: color };
}

export function getVendorColorHexInput(color?: string): string {
  if (!color || isRainbowColor(color)) return '#ec4899';
  return /^#[0-9a-fA-F]{6}$/.test(color.trim()) ? color.trim() : '#2563eb';
}

export function getVendorBoxPresentation(
  color: string,
  isSelected: boolean,
  theme: 'light' | 'dark' = 'light',
  accent: 'emerald' | 'amber' = 'emerald'
): {
  style: React.CSSProperties;
  className: string;
  checkBgClass: string;
} {
  const rainbow = isRainbowColor(color);
  const light = isLightColor(color);
  const clean = color.trim().toLowerCase();
  const isWhite = clean === '#ffffff' || clean === '#fff' || clean === 'white';
  const isBlack = clean === '#09090b' || clean === '#000000' || clean === '#000' || clean === '#111827';

  const style: React.CSSProperties = rainbow
    ? {
        background: RAINBOW_GRADIENT,
        color: '#ffffff',
        textShadow: '0 1px 3px rgba(0, 0, 0, 0.85)',
      }
    : {
        backgroundColor: color,
        color: light ? '#09090b' : '#ffffff',
        textShadow: light ? 'none' : '0 1px 2px rgba(0, 0, 0, 0.28)',
      };

  let unselectedBorder = 'border-white/25';
  if (isWhite) {
    unselectedBorder = theme === 'dark' ? 'border-zinc-300' : 'border-zinc-300';
  } else if (isBlack) {
    unselectedBorder = theme === 'dark' ? 'border-zinc-500' : 'border-zinc-950';
  } else if (rainbow) {
    unselectedBorder = 'border-white/60';
  } else if (light) {
    unselectedBorder = 'border-black/20';
  }

  let stateClasses = '';
  if (isSelected) {
    if (theme === 'dark') {
      stateClasses =
        accent === 'amber'
          ? 'ring-3 ring-amber-400 ring-offset-2 ring-offset-zinc-900 border-white scale-[1.03] shadow-lg z-10'
          : 'ring-3 ring-emerald-400 ring-offset-2 ring-offset-zinc-900 border-white scale-[1.03] shadow-lg z-10';
    } else {
      stateClasses =
        'ring-3 ring-zinc-950 ring-offset-2 ring-offset-white border-zinc-950 scale-[1.03] shadow-md z-10';
    }
  } else {
    stateClasses = `${unselectedBorder} opacity-95 hover:opacity-100 hover:scale-[1.015] hover:shadow-sm`;
  }

  const checkBgClass = light
    ? 'bg-zinc-950 text-white'
    : 'bg-white text-zinc-950 shadow-xs';

  return {
    style,
    className: stateClasses,
    checkBgClass,
  };
}
