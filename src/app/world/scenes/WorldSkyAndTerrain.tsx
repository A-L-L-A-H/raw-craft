import React from 'react';
import { WORLD_DESTINATIONS, type DestinationSlug } from '../destinations';

const COORDS: Record<DestinationSlug, { x: number; y: number }> = {
  headquarters: { x: 720, y: 255 },
  'mission-yard': { x: 972, y: 430 },
  garage: { x: 1230, y: 580 },
  'crew-district': { x: 215, y: 745 },
  workshop: { x: 360, y: 575 },
  'circuit-lab': { x: 220, y: 410 },
  'signal-tower': { x: 210, y: 225 },
  archive: { x: 1215, y: 245 },
  'portal-gate': { x: 720, y: 710 },
};

const PATH_LINKS: Array<[DestinationSlug, DestinationSlug, string]> = [
  ['signal-tower', 'headquarters', 'M 255 235 Q 485 180 620 240'],
  ['signal-tower', 'circuit-lab', 'M 210 265 C 190 320 205 355 220 390'],
  ['headquarters', 'archive', 'M 835 235 Q 1020 185 1140 240'],
  ['headquarters', 'mission-yard', 'M 790 305 Q 885 340 945 405'],
  ['headquarters', 'circuit-lab', 'M 615 305 Q 425 320 270 400'],
  ['circuit-lab', 'workshop', 'M 245 450 Q 305 495 345 550'],
  ['workshop', 'crew-district', 'M 325 620 Q 260 665 230 715'],
  ['workshop', 'portal-gate', 'M 435 615 Q 570 615 645 675'],
  ['mission-yard', 'garage', 'M 1045 465 Q 1140 500 1200 555'],
  ['mission-yard', 'portal-gate', 'M 920 485 Q 840 580 785 660'],
  ['archive', 'mission-yard', 'M 1170 295 Q 1085 360 1015 415'],
  ['archive', 'garage', 'M 1240 310 C 1275 405 1265 480 1240 545'],
  ['crew-district', 'portal-gate', 'M 310 765 Q 490 790 615 745'],
  ['garage', 'portal-gate', 'M 1150 645 Q 995 725 835 735'],
];

export function WorldSkyAndTerrain({ activeSlug }: { activeSlug: DestinationSlug | null }) {
  return (
    <g>
      <defs>
        <radialGradient id="craft-sky-grad" cx="50%" cy="22%" r="75%">
          <stop offset="0%" stopColor="#262A34" />
          <stop offset="55%" stopColor="#1B1E25" />
          <stop offset="100%" stopColor="#14161B" />
        </radialGradient>

        <radialGradient id="craft-warm-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFF2C6" stopOpacity="0.95" />
          <stop offset="48%" stopColor="#FF6A24" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#FF6A24" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="craft-portal-vortex" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FAF8F2" />
          <stop offset="32%" stopColor="#FFD27A" />
          <stop offset="68%" stopColor="#FF6A24" />
          <stop offset="100%" stopColor="#C94D2B" />
        </radialGradient>

        <radialGradient id="craft-acid-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#F5FF9E" />
          <stop offset="55%" stopColor="#D9F04A" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#7C941A" stopOpacity="0.2" />
        </radialGradient>

        <pattern id="craft-halftone" width="8" height="8" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.05" fill="#F1EEE6" fillOpacity="0.08" />
          <circle cx="6" cy="6" r="0.8" fill="#F1EEE6" fillOpacity="0.05" />
        </pattern>

        <pattern id="craft-hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <line x1="0" y1="0" x2="0" y2="10" stroke="#17191E" strokeWidth="1.5" strokeOpacity="0.35" />
        </pattern>

        <pattern id="craft-hazard" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <rect width="7" height="14" fill="#D9F04A" />
          <rect x="7" width="7" height="14" fill="#17191E" />
        </pattern>

        <linearGradient id="craft-waterfall" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FAF8F2" stopOpacity="0.9" />
          <stop offset="60%" stopColor="#D9E2E8" stopOpacity="0.68" />
          <stop offset="100%" stopColor="#81858D" stopOpacity="0.18" />
        </linearGradient>

        <linearGradient id="craft-cliff-shade" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#3B404C" />
          <stop offset="50%" stopColor="#262A33" />
          <stop offset="100%" stopColor="#17191E" />
        </linearGradient>
      </defs>

      {/* Sky Canvas */}
      <rect width="1440" height="900" fill="url(#craft-sky-grad)" />
      <rect width="1440" height="900" fill="url(#craft-halftone)" />

      {/* Zine Corner Ink Splatters (restrained, framing the illustration) */}
      <g opacity="0.88" aria-hidden="true">
        <path d="M0 0 H150 L92 38 L46 22 L0 72 Z" fill="#FF6A24" opacity="0.16" />
        <path d="M1440 0 H1290 L1355 44 L1440 85 Z" fill="#FF6A24" opacity="0.14" />
        <circle cx="1398" cy="842" r="24" fill="#FF6A24" opacity="0.24" />
        <circle cx="1364" cy="868" r="9" fill="#FF6A24" opacity="0.34" />
        <circle cx="52" cy="856" r="16" fill="#FF6A24" opacity="0.22" />
      </g>

      {/* Graphic-Novel Stylized Clouds */}
      <g fill="#2B303B" stroke="#17191E" strokeWidth="2.2" opacity="0.9">
        <path d="M-20 155 Q45 125 110 148 Q165 118 235 145 Q290 132 340 165 L340 215 L-20 215 Z" />
        <path d="M380 120 Q435 95 495 118 Q545 92 615 118 Q665 104 715 130 L715 170 L380 170 Z" opacity="0.55" />
        <path d="M970 142 Q1035 108 1108 134 Q1172 104 1245 132 Q1325 112 1460 148 L1460 205 L970 205 Z" />
      </g>

      {/* Full Moon (Top Right, echoing attached poster) */}
      <g transform="translate(1315, 118)">
        <circle cx="0" cy="0" r="56" fill="#F1EEE6" stroke="#17191E" strokeWidth="3" />
        <circle cx="-18" cy="-14" r="12" fill="#D5D0C3" opacity="0.7" />
        <circle cx="16" cy="-6" r="9" fill="#D5D0C3" opacity="0.65" />
        <circle cx="4" cy="20" r="14" fill="#D5D0C3" opacity="0.55" />
        <circle cx="-24" cy="16" r="6" fill="#C9C3B4" opacity="0.7" />
        <path d="M-46 28 Q0 14 54 24" stroke="#17191E" strokeWidth="2.5" fill="none" opacity="0.45" />
      </g>

      {/* Signal Orange Dirigible Airship (Upper Left) */}
      <g transform="translate(362, 126)">
        <g className="animate-craft-airship">
          <ellipse cx="0" cy="0" rx="58" ry="22" fill="#FF6A24" stroke="#17191E" strokeWidth="2.8" />
          <path d="M-54 0 H54" stroke="#17191E" strokeWidth="2" />
          <path d="M-42 -12 Q0 -4 42 -12" stroke="#17191E" strokeWidth="1.6" fill="none" />
          <path d="M-42 12 Q0 4 42 12" stroke="#17191E" strokeWidth="1.6" fill="none" />
          <path d="M-55 -6 L-72 -18 L-66 0 L-72 18 L-55 6 Z" fill="#C94D2B" stroke="#17191E" strokeWidth="2.4" />
          <rect x="-18" y="21" width="32" height="10" rx="2" fill="#20232A" stroke="#17191E" strokeWidth="2" />
          <rect x="-12" y="24" width="6" height="4" fill="#D9F04A" />
          <rect x="-2" y="24" width="6" height="4" fill="#D9F04A" />
          <rect x="8" y="24" width="4" height="4" fill="#F1EEE6" />
          <line x1="-10" y1="18" x2="-12" y2="21" stroke="#17191E" strokeWidth="1.8" />
          <line x1="8" y1="18" x2="10" y2="21" stroke="#17191E" strokeWidth="1.8" />
        </g>
      </g>

      {/* Distant Mountain Ridges & Industrial Silhouette Skyline */}
      <path
        d="M0 325 L120 272 L245 298 L395 230 L520 255 L640 202 L805 202 L945 256 L1085 215 L1245 245 L1440 218 L1440 900 L0 900 Z"
        fill="#222630"
        stroke="#17191E"
        strokeWidth="3"
      />

      {/* Midground Terraced Cliffs & Canyon Walls */}
      <path
        d="M0 390 L175 352 L335 378 L530 345 L625 385 L815 385 L940 348 L1120 356 L1285 330 L1440 360 L1440 900 L0 900 Z"
        fill="url(#craft-cliff-shade)"
        stroke="#17191E"
        strokeWidth="3.2"
      />
      <path
        d="M0 390 L175 352 L335 378 L530 345 L625 385 L815 385 L940 348 L1120 356 L1285 330 L1440 360 L1440 900 L0 900 Z"
        fill="url(#craft-hatch)"
      />

      {/* Deep Central Gorge & Waterfalls */}
      <g>
        {/* Canyon fissure */}
        <path
          d="M575 375 L865 375 L895 660 L545 660 Z"
          fill="#15171C"
          stroke="#17191E"
          strokeWidth="3"
        />

        {/* Upper right waterfall near Archive */}
        <path d="M1070 302 L1094 302 L1106 430 L1060 430 Z" fill="url(#craft-waterfall)" />
        <path d="M1078 308 V425 M1087 312 V425" stroke="#FAF8F2" strokeWidth="1.8" strokeDasharray="10 6" />

        {/* Central Gorge Waterfall under stone bridge */}
        <path d="M685 520 L755 520 L772 680 L668 680 Z" fill="url(#craft-waterfall)" />
        <path d="M704 526 V665 M722 532 V672 M740 526 V665" stroke="#FAF8F2" strokeWidth="2.2" strokeDasharray="14 8" />

        {/* Right Garage Cliff Waterfall */}
        <path d="M1265 655 L1365 655 L1405 895 L1225 895 Z" fill="url(#craft-waterfall)" />
        <path d="M1292 664 L1275 885 M1320 662 L1315 885 M1348 666 L1368 885" stroke="#FAF8F2" strokeWidth="2.5" strokeDasharray="16 9" />
      </g>

      {/* Grand Arched Stone Viaducts & Bridges */}
      <g fill="#454B59" stroke="#17191E" strokeWidth="2.8">
        {/* Upper Arch Bridge HQ -> Archive */}
        <path d="M980 288 H1145 V330 H1120 A28 28 0 0 0 1064 330 H1038 A26 26 0 0 0 986 330 H980 Z" />

        {/* Central Double-Tier Viaduct below Headquarters */}
        <path d="M510 382 H930 V460 H878 A44 44 0 0 0 790 460 H764 A44 44 0 0 0 676 460 H650 A44 44 0 0 0 562 460 H510 Z" />
        <line x1="510" y1="395" x2="930" y2="395" stroke="#17191E" strokeWidth="2.4" />

        {/* Lower Stone Footbridge spanning the Gorge */}
        <path d="M565 588 Q720 538 875 588 L875 612 Q720 568 565 612 Z" fill="#545B6B" />
        <path d="M578 584 Q720 538 862 584" stroke="#D9F04A" strokeWidth="2.2" fill="none" opacity="0.7" />
      </g>

      {/* Iconic Central Hanging CRAFT Crown Tapestry Banner */}
      <g transform="translate(720, 392)">
        <path
          d="M-64 0 H64 L48 162 L-8 134 L-52 174 Z"
          fill="#FF6A24"
          stroke="#17191E"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        <path d="M-56 12 H56" stroke="#17191E" strokeWidth="2.5" />
        {/* Crown on banner */}
        <path
          d="M-24 62 L-20 34 L-6 48 L2 28 L10 48 L24 34 L28 62 Z"
          fill="none"
          stroke="#FAF8F2"
          strokeWidth="3.2"
          strokeLinejoin="miter"
        />
        <text
          x="0"
          y="108"
          textAnchor="middle"
          fill="#FAF8F2"
          fontFamily="Bricolage Grotesque, sans-serif"
          fontWeight="800"
          fontSize="30"
          letterSpacing="2"
          transform="rotate(-9 0 102)"
        >
          CRAFT
        </text>
      </g>

      {/* Foreground Terraced Rock Ledges & Parapets */}
      <path
        d="M0 640 L485 680 L540 765 L540 900 L0 900 Z"
        fill="#2A2F3A"
        stroke="#17191E"
        strokeWidth="3.2"
      />
      <path
        d="M1440 620 L955 680 L900 765 L900 900 L1440 900 Z"
        fill="#2A2F3A"
        stroke="#17191E"
        strokeWidth="3.2"
      />

      {/* Connected Spatial Pathways (Illuminate dynamically on hover/focus) */}
      <g aria-hidden="true">
        {PATH_LINKS.map(([a, b, d]) => {
          const isLit = activeSlug === a || activeSlug === b;
          return (
            <g key={`${a}-${b}`}>
              <path
                d={d}
                fill="none"
                stroke="#17191E"
                strokeWidth={isLit ? 5 : 3}
                strokeDasharray={isLit ? 'none' : '7 7'}
                opacity={isLit ? 0.85 : 0.45}
              />
              <path
                d={d}
                fill="none"
                stroke={isLit ? '#D9F04A' : '#FF6A24'}
                strokeWidth={isLit ? 2.6 : 1.5}
                strokeDasharray={isLit ? '10 6' : '6 8'}
                opacity={isLit ? 0.95 : 0.32}
                className="transition-opacity duration-200"
              />
            </g>
          );
        })}

        {/* Subtle waypoint nodes */}
        {WORLD_DESTINATIONS.map((dest) => {
          const pt = COORDS[dest.slug];
          const isLit = activeSlug === dest.slug;
          return (
            <circle
              key={`node-${dest.slug}`}
              cx={pt.x}
              cy={pt.y}
              r={isLit ? 6 : 3}
              fill={isLit ? '#D9F04A' : '#FF6A24'}
              stroke="#17191E"
              strokeWidth="1.8"
              opacity={isLit ? 1 : 0.4}
            />
          );
        })}
      </g>

      {/* Tiny Environmental Storytelling Silhouettes on Bridges */}
      <g fill="#17191E" aria-hidden="true">
        {/* Bridge walkers */}
        <circle cx="672" cy="552" r="4" />
        <rect x="669" y="556" width="6" height="14" rx="2" />
        <circle cx="764" cy="554" r="4" />
        <rect x="761" y="558" width="6" height="13" rx="2" />
        {/* Black cat silhouette on right cliff railing (from attached poster!) */}
        <g transform="translate(1332, 696)">
          <ellipse cx="0" cy="6" rx="7" ry="10" />
          <circle cx="-1" cy="-6" r="5.5" />
          <path d="M-6 -10 L-4 -16 L-1 -10 M2 -10 L5 -16 L6 -10" />
          <path d="M6 12 Q16 6 12 -4" fill="none" stroke="#17191E" strokeWidth="2.8" strokeLinecap="round" />
        </g>
      </g>
    </g>
  );
}
