import React from 'react';
import type { DestinationSlug } from '../../app/world/destinations';

export function CraftCrownMark({
  className = 'w-6 h-5',
  fill = '#FF6A24',
  stroke = '#17191E',
}: {
  className?: string;
  fill?: string;
  stroke?: string;
}) {
  return (
    <svg
      viewBox="0 0 36 26"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M3 22L5.5 6.5L13.5 14L18 3.5L22.5 14L30.5 6.5L33 22H3Z"
        fill={fill}
        stroke={stroke}
        strokeWidth="2.4"
        strokeLinejoin="miter"
      />
      <path d="M7 22H29" stroke={stroke} strokeWidth="2.2" />
    </svg>
  );
}

export function AgentAvatarGlyph({
  variant,
  className = 'w-9 h-9',
}: {
  variant: 'crt-bot' | 'owl-router' | 'wrench-rig' | 'ink-cat';
  className?: string;
}) {
  if (variant === 'crt-bot') {
    return (
      <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
        <rect x="4" y="6" width="32" height="26" rx="4" fill="#20232A" stroke="#17191E" strokeWidth="2.2" />
        <rect x="8.5" y="10.5" width="23" height="15" rx="2" fill="#17191E" stroke="#FF6A24" strokeWidth="1.5" />
        <path d="M13 17.5C14.2 15.8 15.8 15.8 17 17.5" stroke="#D9F04A" strokeWidth="2" strokeLinecap="round" />
        <path d="M23 17.5C24.2 15.8 25.8 15.8 27 17.5" stroke="#D9F04A" strokeWidth="2" strokeLinecap="round" />
        <path d="M16 21.5C18.5 23 21.5 23 24 21.5" stroke="#D9F04A" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M20 6V2.5M16 32L14 37M24 32L26 37" stroke="#17191E" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="20" cy="2.5" r="2" fill="#FF6A24" />
      </svg>
    );
  }
  if (variant === 'owl-router') {
    return (
      <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
        <path d="M8 14L13 6L20 11L27 6L32 14V31C32 34 29 36 20 36C11 36 8 34 8 31V14Z" fill="#F1EEE6" stroke="#17191E" strokeWidth="2.2" />
        <circle cx="15" cy="19" r="4.5" fill="#17191E" />
        <circle cx="25" cy="19" r="4.5" fill="#17191E" />
        <circle cx="15.5" cy="18.5" r="1.8" fill="#D9F04A" />
        <circle cx="25.5" cy="18.5" r="1.8" fill="#D9F04A" />
        <path d="M18 24L20 27.5L22 24H18Z" fill="#FF6A24" stroke="#17191E" strokeWidth="1.4" />
      </svg>
    );
  }
  if (variant === 'wrench-rig') {
    return (
      <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
        <rect x="6" y="8" width="28" height="24" rx="3" fill="#FF6A24" stroke="#17191E" strokeWidth="2.2" />
        <rect x="10" y="13" width="20" height="8" fill="#17191E" />
        <rect x="12.5" y="15.5" width="5" height="3" fill="#D9F04A" />
        <rect x="22.5" y="15.5" width="5" height="3" fill="#D9F04A" />
        <path d="M12 27H28" stroke="#17191E" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M3 16H6M34 16H37" stroke="#17191E" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <path d="M9 15L11 5L18 11H22L29 5L31 15V29C31 33 26 36 20 36C14 36 9 33 9 29V15Z" fill="#17191E" stroke="#17191E" strokeWidth="2" />
      <circle cx="15" cy="21" r="2.2" fill="#D9F04A" />
      <circle cx="25" cy="21" r="2.2" fill="#D9F04A" />
      <path d="M18 26L20 28L22 26" stroke="#FF6A24" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M6 23H11M29 23H34" stroke="#FF6A24" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** Compact architectural ink vignette for each district header and Atlas cards */
export function DestinationVignette({
  slug,
  className = 'w-14 h-14',
}: {
  slug: DestinationSlug;
  className?: string;
}) {
  switch (slug) {
    case 'headquarters':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="4" width="56" height="56" rx="4" fill="#17191E" />
          <path d="M14 48V32C14 22 22 16 32 16C42 16 50 22 50 32V48H14Z" fill="#20232A" stroke="#F1EEE6" strokeWidth="2" />
          <path d="M18 28C21 20 26 16 32 16C38 16 43 20 46 28H18Z" fill="#FF6A24" stroke="#17191E" strokeWidth="1.8" />
          <path d="M24 48V36C24 32 27.5 29 32 29C36.5 29 40 32 40 36V48" fill="#D9F04A" fillOpacity="0.88" stroke="#17191E" strokeWidth="1.8" />
          <path d="M32 16V9M28 11L36 9" stroke="#F1EEE6" strokeWidth="2" strokeLinecap="round" />
          <path d="M8 50H56" stroke="#FF6A24" strokeWidth="2.5" />
        </svg>
      );
    case 'mission-yard':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="4" width="56" height="56" rx="4" fill="#17191E" />
          <path d="M10 24L32 14L54 24L49 28H15L10 24Z" fill="#FF6A24" stroke="#F1EEE6" strokeWidth="1.8" />
          <rect x="16" y="28" width="32" height="20" fill="#F1EEE6" stroke="#17191E" strokeWidth="2" />
          <circle cx="38" cy="38" r="6" stroke="#C94D2B" strokeWidth="1.8" />
          <path d="M38 30V46M30 38H46" stroke="#C94D2B" strokeWidth="1.5" />
          <path d="M20 34H28M20 39H26M20 44H29" stroke="#17191E" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'garage':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="4" width="56" height="56" rx="4" fill="#17191E" />
          <path d="M10 23L54 17V25H10V23Z" fill="#FF6A24" stroke="#F1EEE6" strokeWidth="1.6" />
          <rect x="13" y="25" width="38" height="25" fill="#20232A" stroke="#F1EEE6" strokeWidth="1.8" />
          <rect x="20" y="34" width="24" height="11" rx="2" fill="#FF6A24" stroke="#17191E" strokeWidth="1.8" />
          <rect x="24" y="30" width="14" height="6" fill="#D9F04A" stroke="#17191E" strokeWidth="1.6" />
          <circle cx="25" cy="46" r="3.5" fill="#F1EEE6" stroke="#17191E" strokeWidth="1.8" />
          <circle cx="39" cy="46" r="3.5" fill="#F1EEE6" stroke="#17191E" strokeWidth="1.8" />
        </svg>
      );
    case 'crew-district':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="4" width="56" height="56" rx="4" fill="#17191E" />
          <rect x="11" y="20" width="18" height="30" fill="#20232A" stroke="#F1EEE6" strokeWidth="1.8" />
          <rect x="33" y="14" width="20" height="36" fill="#C94D2B" stroke="#F1EEE6" strokeWidth="1.8" />
          <rect x="15" y="26" width="10" height="8" fill="#D9F04A" />
          <rect x="38" y="21" width="10" height="8" fill="#F1EEE6" />
          <rect x="38" y="33" width="10" height="8" fill="#D9F04A" />
          <path d="M11 20L29 14" stroke="#FF6A24" strokeWidth="2.4" />
        </svg>
      );
    case 'workshop':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="4" width="56" height="56" rx="4" fill="#17191E" />
          <path d="M10 18H54L50 25H14L10 18Z" fill="#FF6A24" stroke="#F1EEE6" strokeWidth="1.6" />
          <rect x="16" y="27" width="32" height="20" rx="2" fill="#20232A" stroke="#F1EEE6" strokeWidth="2" />
          <path d="M26 33L21 37L26 41M38 33L43 37L38 41M34 31L30 43" stroke="#D9F04A" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M22 51H42" stroke="#F1EEE6" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'circuit-lab':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="4" width="56" height="56" rx="4" fill="#17191E" />
          <path d="M18 44V34C18 26 24 20 32 20C40 20 46 26 46 34V44H18Z" fill="#D9F04A" stroke="#F1EEE6" strokeWidth="2" />
          <path d="M24 20V14H40V20" fill="#81858D" stroke="#F1EEE6" strokeWidth="1.8" />
          <rect x="14" y="44" width="36" height="7" fill="#FF6A24" stroke="#17191E" strokeWidth="1.8" />
          <circle cx="28" cy="33" r="2.5" fill="#17191E" />
          <circle cx="36" cy="36" r="3" fill="#17191E" />
          <path d="M10 38H18M46 34H54" stroke="#F1EEE6" strokeWidth="2.5" />
        </svg>
      );
    case 'signal-tower':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="4" width="56" height="56" rx="4" fill="#17191E" />
          <ellipse cx="32" cy="18" rx="18" ry="6" stroke="#D9F04A" strokeWidth="1.8" />
          <ellipse cx="32" cy="18" rx="11" ry="3.5" stroke="#D9F04A" strokeWidth="1.5" />
          <path d="M24 52L32 16L40 52M26 42H38M28 32H36" stroke="#F1EEE6" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="32" cy="15" r="3.5" fill="#FF6A24" />
        </svg>
      );
    case 'archive':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="4" width="56" height="56" rx="4" fill="#17191E" />
          <path d="M14 50V26C14 18 22 14 32 14C42 14 50 18 50 26V50H14Z" fill="#20232A" stroke="#F1EEE6" strokeWidth="2" />
          <path d="M20 34H44M20 42H44" stroke="#FF6A24" strokeWidth="2" />
          <path d="M24 27V34M30 27V34M36 27V34M40 27V34" stroke="#D9F04A" strokeWidth="2.2" />
          <path d="M24 36V42M31 36V42M39 36V42" stroke="#F1EEE6" strokeWidth="2.2" />
        </svg>
      );
    case 'portal-gate':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="4" width="56" height="56" rx="4" fill="#17191E" />
          <path d="M14 52V32C14 21 22 13 32 13C42 13 50 21 50 32V52" stroke="#F1EEE6" strokeWidth="6" />
          <circle cx="32" cy="34" r="12" fill="#FF6A24" />
          <path d="M32 25C37 25 40 29 39 34C38 38 34 40 30 39C27 38 26 35 28 32C29.5 30 32 30 33 32" stroke="#FAF8F2" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M22 52H42" stroke="#D9F04A" strokeWidth="2.4" />
        </svg>
      );
  }
}
