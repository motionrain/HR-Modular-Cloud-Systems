'use client';

import React from 'react';

interface IconProps {
  className?: string;
}

/**
 * Komplett neues HR Modular Cloud Systems Logo:
 * Geometrische modulare Kacheln (3 verbundene Studio-Bloecke + zentraler Knoten)
 * im klaren Adobe/Photoshop-Werkzeug-Stil.
 */
export function HRBrandLogo({ className = 'h-8 w-8' }: IconProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="HR Modular Cloud Systems Logo"
    >
      <defs>
        <linearGradient id="hrBrandBg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2294FF" />
          <stop offset="52%" stopColor="#0E58E8" />
          <stop offset="100%" stopColor="#082688" />
        </linearGradient>
        <radialGradient id="hrBrandGlow" cx="22%" cy="16%" r="55%">
          <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#0E58E8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hrBrandCyan" x1="35" y1="9" x2="55" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#80F4FF" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>
      </defs>
      {/* Randlose, kraeftige Vollflaechen-Kachel */}
      <rect x="0" y="0" width="64" height="64" rx="14" fill="url(#hrBrandBg)" />
      <rect x="0" y="0" width="64" height="64" rx="14" fill="url(#hrBrandGlow)" />
      {/* Leuchtende Verbindungen */}
      <rect x="27" y="16.8" width="10" height="4.8" rx="2.2" fill="#7DE0FF" />
      <rect x="16.8" y="27" width="4.8" height="10.5" rx="2.2" fill="#7DE0FF" />
      <rect x="42.4" y="27" width="4.8" height="10.5" rx="2.2" fill="#7DE0FF" />
      {/* Modul-Bloecke (gross & kontraststark) */}
      <rect x="9.3" y="9.3" width="19.8" height="19.8" rx="5.4" fill="#FFFFFF" />
      <rect x="34.9" y="9.3" width="19.8" height="19.8" rx="5.4" fill="url(#hrBrandCyan)" />
      <rect x="9.3" y="35.5" width="45.4" height="19.2" rx="6" fill="#F4F8FF" />
      {/* Core-Indikator */}
      <rect x="15" y="41.9" width="17.9" height="6.4" rx="3.2" fill="#0D38B2" />
      <circle cx="45.8" cy="45.1" r="4.3" fill="#1070F5" />
      <circle cx="45.8" cy="45.1" r="2" fill="#7DE8FF" />
    </svg>
  );
}

/* ============================================================================
   Komplettes eigenes Studio-Icon-Set (24x24, 1.65px Praezisionslinien)
   ============================================================================ */

export function IconDashboard({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <rect x="13" y="3" width="8" height="5" rx="1.5" />
      <rect x="13" y="10" width="8" height="11" rx="1.5" />
      <rect x="3" y="13" width="8" height="8" rx="1.5" />
    </svg>
  );
}

export function IconFiles({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5v-12Z" />
      <path d="M3 10.5h18" />
    </svg>
  );
}

export function IconTeam({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 19.5c0-3 2.4-5 5.5-5s5.5 2 5.5 5" />
      <circle cx="16.8" cy="9" r="2.4" />
      <path d="M16.5 14.5c2.2.3 4 1.8 4 4.5" />
    </svg>
  );
}

export function IconCalendar({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="3" y="4.5" width="18" height="16.5" rx="2" />
      <path d="M8 2.5v4M16 2.5v4M3 9.5h18" />
      <rect x="7" y="13" width="3" height="3" rx="0.5" fill="currentColor" stroke="none" />
      <rect x="14" y="13" width="3" height="3" rx="0.5" />
    </svg>
  );
}

export function IconKanban({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="3" y="3.5" width="18" height="17" rx="2" />
      <path d="M9 3.5v17M15 3.5v17" />
      <path d="M5.5 8h1.5M5.5 11.5h1.5M11.5 8h1.5M11.5 11.5h1.5M17.5 8h1.5" strokeWidth="2.2" />
    </svg>
  );
}

export function IconChat({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H9l-4.5 3.5V16H5.5A1.5 1.5 0 0 1 4 14.5v-9Z" />
      <path d="M8 9h8M8 12.2h5" />
    </svg>
  );
}

export function IconPlugins({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <path d="M17 13.5v7M13.5 17h7" />
    </svg>
  );
}

export function IconAdmin({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M12 3 4.5 6.2v5.3c0 4.6 3.1 8.4 7.5 9.5 4.4-1.1 7.5-4.9 7.5-9.5V6.2L12 3Z" />
      <path d="m9.2 12 1.9 1.9 3.8-4" />
    </svg>
  );
}

export function IconProfile({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 19.5c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5" />
    </svg>
  );
}

export function IconStorage({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="3" y="4" width="18" height="6.5" rx="1.5" />
      <rect x="3" y="13.5" width="18" height="6.5" rx="1.5" />
      <circle cx="7" cy="7.25" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="7" cy="16.75" r="0.9" fill="currentColor" stroke="none" />
      <path d="M11 7.25h6M11 16.75h6" />
    </svg>
  );
}

export function IconDocumentNew({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M6 3.5h8l4 4V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z" />
      <path d="M14 3.5v4h4M12 11v6M9 14h6" />
    </svg>
  );
}

export function IconFolderNew({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5v-12Z" />
      <path d="M12 11v5M9.5 13.5h5" />
    </svg>
  );
}

export function IconUpload({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M12 15V4.5M8 8.5l4-4 4 4" />
      <path d="M4 15.5v3a1.5 1.5 0 0 0 1.5 1.5h13a1.5 1.5 0 0 0 1.5-1.5v-3" />
    </svg>
  );
}

export function IconMail({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3.5 6.5 8.5 6 8.5-6" />
    </svg>
  );
}

export function IconShifts({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5v4.8l3.2 2" />
      <path d="M7.5 3.5 5 5.5M16.5 3.5 19 5.5" />
    </svg>
  );
}

export function IconManual({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z" />
      <path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v17h5.5A2.5 2.5 0 0 1 20 22V5.5Z" />
      <path d="M7.5 8h2M7.5 11.5h2M14.5 8h2M14.5 11.5h2" />
    </svg>
  );
}

export function IconFinance({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
      <path d="M2.5 9.5h19" />
      <path d="M6.5 14.5h4" />
      <circle cx="17" cy="14.5" r="1.5" />
    </svg>
  );
}

export function IconPony({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M6 4v8a6 6 0 0 0 12 0V4" />
      <path d="M4.5 4h3" />
      <path d="M16.5 4h3" />
      <circle cx="8" cy="14.5" r="0.8" fill="currentColor" />
      <circle cx="16" cy="14.5" r="0.8" fill="currentColor" />
      <circle cx="12" cy="17.5" r="0.8" fill="currentColor" />
    </svg>
  );
}

export function IconHorseSkills({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <polygon points="12 2.5 21 9 17.5 20 6.5 20 3 9" />
      <polygon points="12 7 16.5 10.5 14.8 16 9.2 16 7.5 10.5" fill="currentColor" fillOpacity="0.2" />
      <path d="M12 2.5V12M21 9L12 12M17.5 20L12 12M6.5 20L12 12M3 9L12 12" strokeOpacity="0.45" />
    </svg>
  );
}
