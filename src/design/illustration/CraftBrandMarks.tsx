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

/** Production architectural destination icon badge for all 27 CRAFT Worlds */
export function DestinationVignette({
  slug,
  className = 'w-14 h-14',
}: {
  slug: DestinationSlug | string;
  className?: string;
}) {
  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-[6px] bg-[#17191E] border-2 border-[#17191E] shadow-[2px_2px_0_#17191E] flex items-center justify-center ${className}`}
    >
      <img
        src={`/assets/icons/destinations/${slug}.svg`}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain block"
      />
    </div>
  );
}
