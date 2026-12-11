import React from 'react';
import type { DestinationSlug } from '../destinations';

interface WorldDistrictBuildingsProps {
  activeSlug: DestinationSlug | null;
  onHover: (slug: DestinationSlug | null) => void;
  onSelect: (slug: DestinationSlug) => void;
}

export function WorldDistrictBuildings({
  activeSlug,
  onHover,
  onSelect,
}: WorldDistrictBuildingsProps) {
  const bind = (slug: DestinationSlug) => ({
    onMouseEnter: () => onHover(slug),
    onMouseLeave: () => onHover(null),
    onClick: () => onSelect(slug),
    style: { cursor: 'pointer' } as React.CSSProperties,
  });

  const isLit = (slug: DestinationSlug) => activeSlug === slug;

  return (
    <g>
      {/* ================================================================= */}
      {/* 01. THE HEADQUARTERS — Center-Top Focal Industrial Citadel        */}
      {/* ================================================================= */}
      <g
        {...bind('headquarters')}
        transform={isLit('headquarters') ? 'translate(720, 232) scale(1.03)' : 'translate(720, 236)'}
        className="transition-transform duration-200"
      >
        {isLit('headquarters') && (
          <ellipse cx="0" cy="18" rx="188" ry="106" fill="url(#craft-warm-glow)" opacity="0.55" />
        )}

        {/* Citadel Foundation Terrace */}
        <path
          d="M-175 110 L-152 46 H152 L175 110 Z"
          fill="#3E4452"
          stroke="#17191E"
          strokeWidth="3.2"
        />
        {/* Upper Copper-Orange Domed Rotunda */}
        <path
          d="M-128 46 V8 C-128 -44 -70 -78 0 -78 C70 -78 128 -44 128 8 V46 Z"
          fill="#2D323D"
          stroke="#17191E"
          strokeWidth="3.2"
        />
        <path
          d="M-116 -12 C-94 -54 -48 -78 0 -78 C48 -78 94 -54 116 -12 Z"
          fill="#FF6A24"
          stroke="#17191E"
          strokeWidth="3"
        />
        {/* Dome vertical ribs */}
        <path d="M-74 -54 Q-55 -30 -58 -12 M0 -78 V-12 M74 -54 Q55 -30 58 -12" stroke="#17191E" strokeWidth="2.4" fill="none" />

        {/* Roof Satellite Dish & Antenna */}
        <g transform="translate(32, -88)">
          <line x1="0" y1="14" x2="0" y2="-4" stroke="#17191E" strokeWidth="3.2" />
          <path d="M-24 -8 Q0 14 24 -8 Z" fill="#F1EEE6" stroke="#17191E" strokeWidth="2.6" />
          <line x1="0" y1="-4" x2="10" y2="-18" stroke="#17191E" strokeWidth="2.2" />
          <circle cx="11" cy="-19" r="3" fill="#D9F04A" stroke="#17191E" strokeWidth="1.5" />
        </g>

        {/* Clerestory Glowing Windows Band */}
        {[-92, -62, -32, -2, 28, 58, 88].map((wx) => (
          <rect
            key={wx}
            x={wx - 10}
            y="-4"
            width="20"
            height="28"
            rx="3"
            fill={isLit('headquarters') ? '#D9F04A' : '#FFB35C'}
            stroke="#17191E"
            strokeWidth="2.2"
          />
        ))}

        {/* Grand Central Glowing Arched Hall */}
        <path
          d="M-68 108 V68 C-68 38 -36 28 0 28 C36 28 68 38 68 68 V108 Z"
          fill={isLit('headquarters') ? '#FFF1A8' : '#FFA447'}
          stroke="#17191E"
          strokeWidth="3.2"
        />
        {/* Window mullions & tiny crew silhouettes inside */}
        <path d="M-32 34 V108 M0 28 V108 M32 34 V108 M-66 68 H66" stroke="#17191E" strokeWidth="2.4" />
        <g fill="#17191E">
          <circle cx="-46" cy="92" r="4" /><rect x="-49" y="96" width="6" height="12" />
          <circle cx="-15" cy="90" r="4.2" /><rect x="-18" y="94" width="6" height="14" />
          <circle cx="18" cy="91" r="4" /><rect x="15" y="95" width="6" height="13" />
          <circle cx="44" cy="93" r="3.8" /><rect x="41" y="97" width="6" height="11" />
        </g>

        {/* Tall Right Signal Orange Crown Banner */}
        <g transform="translate(152, -74)">
          <line x1="-18" y1="-10" x2="-18" y2="122" stroke="#17191E" strokeWidth="3" />
          <path d="M-16 0 L42 6 L34 94 L8 78 L-16 96 Z" fill="#FF6A24" stroke="#17191E" strokeWidth="2.8" />
          <path
            d="M-4 54 L-1 34 L8 44 L14 28 L20 44 L29 34 L31 54 Z"
            fill="#FAF8F2"
            stroke="#17191E"
            strokeWidth="2"
          />
        </g>

        {/* Left Mini Crown Banner */}
        <g transform="translate(-156, 12)">
          <path d="M-14 0 H14 L12 46 L0 38 L-12 46 Z" fill="#FF6A24" stroke="#17191E" strokeWidth="2.4" />
          <path d="M-7 24 L-5 14 L0 20 L5 14 L7 24 Z" fill="#FAF8F2" />
        </g>
      </g>

      {/* ================================================================= */}
      {/* 07. THE SIGNAL TOWER — Upper-Left Broadcast Spire                 */}
      {/* ================================================================= */}
      <g
        {...bind('signal-tower')}
        transform={isLit('signal-tower') ? 'translate(198, 224) scale(1.03)' : 'translate(198, 228)'}
        className="transition-transform duration-200"
      >
        {/* Concentric Acid-Yellow Broadcast Rings */}
        <g transform="translate(12, -88)">
          <g className="animate-craft-signal">
            <ellipse cx="0" cy="0" rx="88" ry="26" fill="none" stroke="#D9F04A" strokeWidth={isLit('signal-tower') ? 3.2 : 2.2} opacity="0.9" />
            <ellipse cx="0" cy="0" rx="58" ry="17" fill="none" stroke="#D9F04A" strokeWidth="2" opacity="0.85" />
            <ellipse cx="0" cy="0" rx="30" ry="9" fill="none" stroke="#D9F04A" strokeWidth="2" />
          </g>
        </g>

        {/* Hand-inked Acid-Yellow Lightning Bolts */}
        <path d="M98 -44 L82 -26 L94 -24 L76 -2 L90 -4 L70 18" fill="none" stroke="#D9F04A" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M-72 -58 L-58 -40 L-68 -38 L-52 -20" fill="none" stroke="#D9F04A" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />

        {/* Lattice Tower Steel Structure */}
        <path d="M-42 96 L-8 -94 H32 L66 96 Z" fill="#2A2F3A" stroke="#17191E" strokeWidth="3" />
        <path d="M-28 45 H52 M-18 -2 H42 M-12 -46 H36" stroke="#FF6A24" strokeWidth="4" />
        <path d="M-32 82 L44 45 M56 82 L-22 45 M-22 45 L38 -2 M48 45 L-14 -2" stroke="#17191E" strokeWidth="2.5" />

        {/* Tower Beacon Spire & Insulator Rings */}
        <line x1="12" y1="-94" x2="12" y2="-136" stroke="#F1EEE6" strokeWidth="3.5" />
        <circle cx="12" cy="-118" r="7" fill="#FF6A24" stroke="#17191E" strokeWidth="2.4" />
        <circle cx="12" cy="-138" r="5" fill="#D9F04A" stroke="#17191E" strokeWidth="2" />

        {/* Base Control Shack */}
        <rect x="-56" y="42" width="136" height="58" fill="#3B414E" stroke="#17191E" strokeWidth="3" />
        <rect x="-42" y="54" width="28" height="22" fill={isLit('signal-tower') ? '#D9F04A' : '#FF6A24'} stroke="#17191E" strokeWidth="2.2" />
        <rect x="2" y="54" width="38" height="22" fill="#FAF8F2" stroke="#17191E" strokeWidth="2.2" />
        <rect x="52" y="54" width="16" height="22" fill="#D9F04A" stroke="#17191E" strokeWidth="2.2" />
      </g>

      {/* ================================================================= */}
      {/* 08. THE ARCHIVE — Upper-Right Underground Library Dome            */}
      {/* ================================================================= */}
      <g
        {...bind('archive')}
        transform={isLit('archive') ? 'translate(1218, 250) scale(1.03)' : 'translate(1218, 254)'}
        className="transition-transform duration-200"
      >
        {isLit('archive') && (
          <ellipse cx="0" cy="14" rx="158" ry="102" fill="url(#craft-warm-glow)" opacity="0.48" />
        )}

        {/* Vaulted Stone & Iron Library Structure */}
        <path d="M-126 110 V-10 C-126 -62 -68 -94 0 -94 C68 -94 126 -62 126 -10 V110 Z" fill="#343A46" stroke="#17191E" strokeWidth="3.2" />
        {/* Roof Iron Finials & Arch Ribs */}
        <path d="M-92 -42 C-66 -78 -32 -94 0 -94 C32 -94 66 -78 92 -42 Z" fill="#464E5E" stroke="#17191E" strokeWidth="2.8" />
        <line x1="0" y1="-94" x2="0" y2="-118" stroke="#F1EEE6" strokeWidth="3" />
        <circle cx="0" cy="-120" r="4.5" fill="#FF6A24" stroke="#17191E" strokeWidth="1.8" />

        {/* Upper Arched Library Gallery Window */}
        <path
          d="M-74 14 V-20 C-74 -52 -40 -68 0 -68 C40 -68 74 -52 74 -20 V14 Z"
          fill={isLit('archive') ? '#FFF1A8' : '#FFB257'}
          stroke="#17191E"
          strokeWidth="3"
        />
        <path d="M-36 -60 V14 M0 -68 V14 M36 -60 V14 M-72 -24 H72" stroke="#17191E" strokeWidth="2.4" />

        {/* Lower Illuminated Bookshelf Stacks */}
        <rect x="-102" y="28" width="204" height="72" fill="#20232A" stroke="#17191E" strokeWidth="2.8" />
        <path d="M-86 96 V58 C-86 38 -52 30 0 30 C52 30 86 38 86 58 V96 Z" fill={isLit('archive') ? '#FFE993' : '#F49D37'} stroke="#17191E" strokeWidth="2.8" />
        {/* Bookshelf rows inside */}
        <line x1="-80" y1="54" x2="80" y2="54" stroke="#17191E" strokeWidth="2.4" />
        <line x1="-84" y1="74" x2="84" y2="74" stroke="#17191E" strokeWidth="2.4" />
        {[-64, -48, -32, -12, 8, 28, 46, 62].map((bx) => (
          <rect key={bx} x={bx} y="58" width="8" height="14" fill="#17191E" opacity="0.72" />
        ))}

        {/* Hanging Orange Book Pennant Banner */}
        <g transform="translate(106, -34)">
          <path d="M-18 0 H20 L18 58 L0 48 L-18 58 Z" fill="#FF6A24" stroke="#17191E" strokeWidth="2.6" />
          <path d="M-9 18 H9 V34 H-9 Z M0 18 V34" fill="#FAF8F2" stroke="#17191E" strokeWidth="1.8" />
        </g>
      </g>

      {/* ================================================================= */}
      {/* 06. THE CIRCUIT LAB — Mid-Left Bubbling Acid-Yellow Reactor Vat   */}
      {/* ================================================================= */}
      <g
        {...bind('circuit-lab')}
        transform={isLit('circuit-lab') ? 'translate(216, 424) scale(1.03)' : 'translate(216, 428)'}
        className="transition-transform duration-200"
      >
        {isLit('circuit-lab') && (
          <ellipse cx="0" cy="-6" rx="132" ry="86" fill="url(#craft-acid-glow)" opacity="0.4" />
        )}

        {/* Heavy Riveted Conduit Pipes */}
        <path d="M62 -20 H116 V42" fill="none" stroke="#17191E" strokeWidth="24" strokeLinejoin="round" />
        <path d="M62 -20 H116 V42" fill="none" stroke="#D9F04A" strokeWidth="16" strokeLinejoin="round" />
        <path d="M-126 12 H-82" fill="none" stroke="#17191E" strokeWidth="20" />
        <path d="M-126 12 H-82" fill="none" stroke="#81858D" strokeWidth="12" />

        {/* Geodesic Glass Acid Reactor Dome */}
        <path
          d="M-84 36 V-12 C-84 -62 -44 -92 0 -92 C44 -92 84 -62 84 -12 V36 Z"
          fill="url(#craft-acid-glow)"
          stroke="#17191E"
          strokeWidth="3.2"
        />
        {/* Dome metal ribs & bubbles inside */}
        <path d="M-42 -82 Q-28 -25 -32 36 M42 -82 Q28 -25 32 36 M-82 -18 H82" stroke="#17191E" strokeWidth="2.4" fill="none" />
        <circle cx="-18" cy="-32" r="9" fill="#FAF8F2" opacity="0.72" stroke="#17191E" strokeWidth="1.8" />
        <circle cx="16" cy="-12" r="6" fill="#FAF8F2" opacity="0.75" stroke="#17191E" strokeWidth="1.6" />
        <circle cx="4" cy="-52" r="5" fill="#FAF8F2" opacity="0.7" />

        {/* Metallic Reactor Cap */}
        <rect x="-46" y="-110" width="92" height="22" rx="4" fill="#5D6472" stroke="#17191E" strokeWidth="3" />
        <rect x="-24" y="-124" width="48" height="16" rx="3" fill="#81858D" stroke="#17191E" strokeWidth="2.6" />

        {/* Industrial Hazard Base Platform */}
        <rect x="-112" y="34" width="224" height="34" fill="#2A2F3A" stroke="#17191E" strokeWidth="3" />
        <rect x="-104" y="42" width="208" height="16" fill="url(#craft-hazard)" stroke="#17191E" strokeWidth="2" />
      </g>

      {/* ================================================================= */}
      {/* 02. THE MISSION YARD — Center-Right Canopy & Tactical Board       */}
      {/* ================================================================= */}
      <g
        {...bind('mission-yard')}
        transform={isLit('mission-yard') ? 'translate(972, 434) scale(1.03)' : 'translate(972, 438)'}
        className="transition-transform duration-200"
      >
        {/* Stone Mission Terrace */}
        <path d="M-148 76 L-134 22 H148 L136 76 Z" fill="#414755" stroke="#17191E" strokeWidth="3" />

        {/* Sweeping Signal Orange Canvas Canopy Tent */}
        <path
          d="M-148 -36 Q-28 -52 12 -96 Q58 -52 156 -32 L134 -8 Q45 -24 -132 -12 Z"
          fill="#FF6A24"
          stroke="#17191E"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        <line x1="12" y1="-96" x2="12" y2="-112" stroke="#17191E" strokeWidth="3.2" />
        <line x1="-122" y1="-12" x2="-122" y2="34" stroke="#17191E" strokeWidth="3" />
        <line x1="124" y1="-10" x2="124" y2="34" stroke="#17191E" strokeWidth="3" />

        {/* Tactical Roadmap Whiteboard with Red Target Crosshair */}
        <rect
          x="-64"
          y="-22"
          width="154"
          height="74"
          fill={isLit('mission-yard') ? '#FAF8F2' : '#F1EEE6'}
          stroke="#17191E"
          strokeWidth="3"
        />
        {/* Sprint lanes & roadmap target */}
        <path d="M-48 -2 H12 M-48 14 H6 M-48 30 H18 M-48 42 H-2" stroke="#17191E" strokeWidth="2.8" strokeLinecap="round" />
        <rect x="-48" y="-12" width="22" height="6" fill="#FF6A24" />
        <rect x="-18" y="6" width="24" height="6" fill="#D9F04A" stroke="#17191E" strokeWidth="1.2" />
        <g transform="translate(52, 16)">
          <circle cx="0" cy="0" r="22" fill="none" stroke="#C94D2B" strokeWidth="2.6" />
          <circle cx="0" cy="0" r="12" fill="none" stroke="#C94D2B" strokeWidth="2" />
          <circle cx="0" cy="0" r="3.5" fill="#C94D2B" />
          <line x1="-26" y1="0" x2="26" y2="0" stroke="#C94D2B" strokeWidth="1.8" />
          <line x1="0" y1="-26" x2="0" y2="26" stroke="#C94D2B" strokeWidth="1.8" />
        </g>

        {/* Crew Planning Silhouettes on Deck */}
        <g fill="#17191E">
          <circle cx="-94" cy="24" r="5" /><rect x="-98" y="29" width="8" height="22" rx="2" />
          <circle cx="-26" cy="30" r="5" /><rect x="-30" y="35" width="8" height="22" rx="2" />
          <circle cx="14" cy="28" r="5" /><rect x="10" y="33" width="8" height="24" rx="2" />
          <circle cx="104" cy="26" r="5" /><rect x="100" y="31" width="8" height="22" rx="2" />
        </g>
      </g>

      {/* ================================================================= */}
      {/* 05. THE WORKSHOP — Lower-Mid-Left Coding Loft with </> Screen     */}
      {/* ================================================================= */}
      <g
        {...bind('workshop')}
        transform={isLit('workshop') ? 'translate(352, 578) scale(1.03)' : 'translate(352, 582)'}
        className="transition-transform duration-200"
      >
        {isLit('workshop') && (
          <ellipse cx="0" cy="6" rx="154" ry="86" fill="url(#craft-warm-glow)" opacity="0.45" />
        )}

        {/* Cantilevered Loft Structure */}
        <rect x="-132" y="-42" width="264" height="110" fill="#282C36" stroke="#17191E" strokeWidth="3.2" />
        {/* Ribbed Signal Orange Overhang Awning */}
        <path d="M-150 -40 L-112 -74 H126 L154 -36 L-150 -24 Z" fill="#FF6A24" stroke="#17191E" strokeWidth="3.2" strokeLinejoin="round" />
        <path d="M-96 -74 L-114 -26 M-42 -74 L-52 -28 M16 -74 L14 -30 M74 -74 L82 -32" stroke="#17191E" strokeWidth="2.2" />

        {/* Warm Interior Coding Bay */}
        <rect x="-112" y="-22" width="224" height="78" fill="#37333B" stroke="#17191E" strokeWidth="2.8" />
        {/* Big glowing </> Studio Monitor */}
        <rect x="-14" y="-8" width="96" height="52" rx="3" fill="#17191E" stroke="#F1EEE6" strokeWidth="2.4" />
        <path d="M20 10 L8 18 L20 26 M50 10 L62 18 L50 26 M40 6 L30 30" stroke={isLit('workshop') ? '#D9F04A' : '#FF6A24'} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        {/* Secondary Terminal Monitor */}
        <rect x="-92" y="-4" width="60" height="42" rx="2" fill="#17191E" stroke="#81858D" strokeWidth="2" />
        <path d="M-82 8 H-46 M-82 18 H-58 M-82 28 H-42" stroke="#D9F04A" strokeWidth="2.2" strokeLinecap="round" />

        {/* Coder Silhouette at Desk */}
        <g fill="#17191E">
          <circle cx="-42" cy="18" r="10" />
          <path d="M-60 56 C-60 36 -52 30 -42 30 C-30 30 -24 38 -22 56 Z" />
        </g>

        {/* Hanging Lamp */}
        <line x1="34" y1="-22" x2="34" y2="-10" stroke="#17191E" strokeWidth="2.2" />
        <polygon points="24,-10 44,-10 48,-2 20,-2" fill="#D9F04A" stroke="#17191E" strokeWidth="2" />
      </g>

      {/* ================================================================= */}
      {/* 03. THE GARAGE — Mid-Right Engineering Bay with Orange 4x4 Rig    */}
      {/* ================================================================= */}
      <g
        {...bind('garage')}
        transform={isLit('garage') ? 'translate(1224, 594) scale(1.03)' : 'translate(1224, 598)'}
        className="transition-transform duration-200"
      >
        {isLit('garage') && (
          <ellipse cx="0" cy="4" rx="156" ry="88" fill="url(#craft-warm-glow)" opacity="0.48" />
        )}

        {/* Industrial Garage Bay Shell */}
        <rect x="-132" y="-46" width="268" height="114" fill="#333844" stroke="#17191E" strokeWidth="3.2" />
        {/* Slanted Signal Orange Roof Overhang */}
        <path d="M-150 -44 L142 -78 L156 -40 L-138 -20 Z" fill="#FF6A24" stroke="#17191E" strokeWidth="3.2" strokeLinejoin="round" />

        {/* Open Illuminated Bay Interior */}
        <rect x="-106" y="-20" width="222" height="82" fill={isLit('garage') ? '#FFF0B8' : '#E8A85A'} stroke="#17191E" strokeWidth="3" />
        {/* Tool Wall & Overhead Gantry */}
        <line x1="-106" y1="6" x2="116" y2="6" stroke="#17191E" strokeWidth="2.2" opacity="0.55" />
        <rect x="-88" y="-8" width="44" height="36" fill="#2A2F3A" stroke="#17191E" strokeWidth="2" />
        <path d="M-80 2 H-52 M-80 12 H-60" stroke="#F1EEE6" strokeWidth="2" />

        {/* Iconic Boxy Orange Off-Road Build Rig (from attached poster!) */}
        <g transform="translate(22, 18)">
          {/* Windshield & Cabin */}
          <path d="M-38 -18 L-26 -38 H34 L46 -18 Z" fill="#F1EEE6" stroke="#17191E" strokeWidth="2.8" />
          <rect x="-20" y="-32" width="24" height="12" fill="#20232A" />
          <rect x="10" y="-32" width="20" height="12" fill="#20232A" />
          {/* Body */}
          <rect x="-56" y="-18" width="116" height="32" rx="4" fill="#FF6A24" stroke="#17191E" strokeWidth="3" />
          {/* Headlights */}
          <rect x="-52" y="-8" width="10" height="10" fill="#D9F04A" stroke="#17191E" strokeWidth="2" />
          <rect x="-36" y="-8" width="16" height="10" fill="#17191E" />
          {/* Wheels */}
          <circle cx="-30" cy="18" r="15" fill="#17191E" stroke="#F1EEE6" strokeWidth="2.5" />
          <circle cx="-30" cy="18" r="6" fill="#81858D" />
          <circle cx="34" cy="18" r="15" fill="#17191E" stroke="#F1EEE6" strokeWidth="2.5" />
          <circle cx="34" cy="18" r="6" fill="#81858D" />
        </g>
      </g>

      {/* ================================================================= */}
      {/* 04. THE CREW DISTRICT — Lower-Left Agent Quarter + CRT Bot + Cat  */}
      {/* ================================================================= */}
      <g
        {...bind('crew-district')}
        transform={isLit('crew-district') ? 'translate(210, 720) scale(1.03)' : 'translate(210, 724)'}
        className="transition-transform duration-200"
      >
        {/* Multi-story Punk Zine Neighborhood Buildings */}
        <rect x="-152" y="-66" width="106" height="148" fill="#3B323A" stroke="#17191E" strokeWidth="3" />
        <rect x="-56" y="-88" width="122" height="170" fill="#C94D2B" stroke="#17191E" strokeWidth="3" />
        <rect x="54" y="-54" width="104" height="136" fill="#2B303C" stroke="#17191E" strokeWidth="3" />

        {/* Glowing Punk Windows & Laundry/Banner Line */}
        <rect x="-134" y="-42" width="32" height="24" fill="#D9F04A" stroke="#17191E" strokeWidth="2.2" />
        <rect x="-94" y="-42" width="28" height="24" fill="#F1EEE6" stroke="#17191E" strokeWidth="2.2" />
        <rect x="-36" y="-62" width="36" height="26" fill={isLit('crew-district') ? '#D9F04A' : '#FFB35C'} stroke="#17191E" strokeWidth="2.2" />
        <rect x="12" y="-62" width="34" height="26" fill="#FAF8F2" stroke="#17191E" strokeWidth="2.2" />
        <rect x="-36" y="-22" width="82" height="22" fill="#17191E" />
        <rect x="74" y="-32" width="32" height="26" fill="#D9F04A" stroke="#17191E" strokeWidth="2.2" />
        <rect x="114" y="-32" width="26" height="26" fill="#FF6A24" stroke="#17191E" strokeWidth="2.2" />

        {/* Friendly CRT-Screen Head Agent Bot (iconic poster detail!) */}
        <g transform="translate(-88, 28)">
          <rect x="-24" y="-26" width="48" height="36" rx="6" fill="#20232A" stroke="#17191E" strokeWidth="2.8" />
          <rect x="-17" y="-19" width="34" height="22" rx="3" fill="#17191E" stroke="#FF6A24" strokeWidth="1.8" />
          <circle cx="-7" cy="-8" r="2.4" fill="#D9F04A" />
          <circle cx="7" cy="-8" r="2.4" fill="#D9F04A" />
          <path d="M-6 -2 Q0 4 6 -2" fill="none" stroke="#D9F04A" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="-18" y="10" width="36" height="36" rx="4" fill="#FF6A24" stroke="#17191E" strokeWidth="2.8" />
          <path d="M-8 28 L-5 20 L0 25 L5 20 L8 28 Z" fill="#17191E" />
        </g>

        {/* Calico Roof Cat + Crew Character with CRAFT Crown Cap */}
        <g transform="translate(8, 34)">
          {/* Calico Cat on wall */}
          <ellipse cx="-24" cy="-6" rx="13" ry="11" fill="#FAF8F2" stroke="#17191E" strokeWidth="2.4" />
          <circle cx="-26" cy="-19" r="9" fill="#FAF8F2" stroke="#17191E" strokeWidth="2.4" />
          <path d="M-34 -24 L-32 -33 L-26 -26 M-22 -26 L-18 -33 L-17 -23" fill="#FF6A24" stroke="#17191E" strokeWidth="2" />
          <circle cx="-29" cy="-19" r="1.6" fill="#17191E" />
          <circle cx="-22" cy="-19" r="1.6" fill="#17191E" />
        </g>

        <g transform="translate(86, 36)">
          {/* Stylized Punk Crew Member with Headphones & Crown Tee */}
          <circle cx="0" cy="-22" r="15" fill="#F1EEE6" stroke="#17191E" strokeWidth="2.8" />
          <path d="M-16 -24 Q0 -44 18 -24 Z" fill="#81858D" stroke="#17191E" strokeWidth="2.6" />
          <circle cx="-15" cy="-20" r="5" fill="#FF6A24" stroke="#17191E" strokeWidth="2.2" />
          <path d="M-24 44 L-18 -4 H18 L24 44 Z" fill="#20232A" stroke="#17191E" strokeWidth="2.8" />
          <path d="M-10 22 L-7 12 L0 18 L7 12 L10 22 Z" fill="#FF6A24" />
        </g>
      </g>

      {/* ================================================================= */}
      {/* 09. THE PORTAL GATE — Monumental Center-Foreground Stone Archway  */}
      {/* ================================================================= */}
      <g
        {...bind('portal-gate')}
        transform={isLit('portal-gate') ? 'translate(720, 742) scale(1.03)' : 'translate(720, 746)'}
        className="transition-transform duration-200"
      >
        {isLit('portal-gate') && (
          <circle cx="0" cy="-18" r="158" fill="url(#craft-warm-glow)" opacity="0.58" />
        )}

        {/* Massive Stone Portal Ring */}
        <path
          d="M-158 118 V-14 C-158 -106 -88 -164 0 -164 C88 -164 158 -106 158 -14 V118 H94 V-12 C94 -66 54 -102 0 -102 C-54 -102 -94 -66 -94 -12 V118 Z"
          fill="#525866"
          stroke="#17191E"
          strokeWidth="3.5"
        />
        {/* Radial Carved Stone Arch Segments */}
        {[-65, -40, -15, 15, 40, 65].map((deg) => (
          <line
            key={deg}
            x1="0"
            y1="-102"
            x2="0"
            y2="-164"
            stroke="#17191E"
            strokeWidth="3"
            transform={`rotate(${deg} 0 -12)`}
          />
        ))}
        {/* Glowing Recessed Arch Lights */}
        {[-52, -26, 0, 26, 52].map((deg) => (
          <rect
            key={`glow-${deg}`}
            x="-7"
            y="-124"
            width="14"
            height="14"
            fill={isLit('portal-gate') ? '#D9F04A' : '#FF6A24'}
            stroke="#17191E"
            strokeWidth="2"
            transform={`rotate(${deg} 0 -12)`}
          />
        ))}

        {/* Swirling Glowing Orange Portal Vortex */}
        <clipPath id="craft-portal-clip">
          <path d="M-94 118 V-12 C-94 -66 -54 -102 0 -102 C54 -102 94 -66 94 -12 V118 Z" />
        </clipPath>
        <g clipPath="url(#craft-portal-clip)">
          <rect x="-100" y="-110" width="200" height="230" fill="url(#craft-portal-vortex)" />
          <g transform="translate(0, -4)">
            <g className="animate-craft-portal">
              <path
                d="M0 -68 C42 -68 72 -36 66 8 C60 44 26 66 -12 58 C-46 52 -64 20 -54 -12 C-44 -40 -14 -48 12 -38 C32 -30 38 -6 26 12 C16 26 -4 26 -14 14"
                fill="none"
                stroke="#FAF8F2"
                strokeWidth="5.5"
                strokeLinecap="round"
                opacity="0.88"
              />
              <path
                d="M0 78 C-48 74 -82 36 -74 -14 C-66 -56 -24 -84 22 -74"
                fill="none"
                stroke="#D9F04A"
                strokeWidth="3.5"
                strokeLinecap="round"
                opacity="0.7"
              />
            </g>
          </g>
        </g>

        {/* Left Banner (CRAFT Crown) & Right Banner (Infinity Integration) */}
        <g transform="translate(-128, -28)">
          <path d="M-24 0 H24 V82 L0 68 L-24 82 Z" fill="#FF6A24" stroke="#17191E" strokeWidth="2.8" />
          <path d="M-12 44 L-9 24 L0 34 L9 24 L12 44 Z" fill="none" stroke="#FAF8F2" strokeWidth="2.8" />
        </g>
        <g transform="translate(128, -28)">
          <path d="M-24 0 H24 V82 L0 68 L-24 82 Z" fill="#FF6A24" stroke="#17191E" strokeWidth="2.8" />
          <path
            d="M-13 34 C-13 27 -5 27 0 34 C5 41 13 41 13 34 C13 27 5 27 0 34 C-5 41 -13 41 -13 34 Z"
            fill="none"
            stroke="#FAF8F2"
            strokeWidth="2.8"
          />
        </g>

        {/* Ascending Stone Steps & Three Travelers Silhouettes */}
        <g fill="#687082" stroke="#17191E" strokeWidth="2.6">
          <rect x="-78" y="64" width="156" height="14" />
          <rect x="-90" y="78" width="180" height="15" />
          <rect x="-104" y="93" width="208" height="16" />
          <rect x="-118" y="109" width="236" height="18" />
        </g>

        {/* Three Travelers Entering the Portal */}
        <g fill="#17191E">
          {/* Center cloaked traveler with orange CRAFT crown on back */}
          <circle cx="0" cy="2" r="7.5" />
          <path d="M-14 54 L-9 10 H9 L14 54 Z" />
          <path d="M-6 28 L-4 20 L0 24 L4 20 L6 28 Z" fill="#FF6A24" />
          {/* Left traveler */}
          <circle cx="-38" cy="14" r="6" />
          <path d="M-47 56 L-44 21 H-32 L-29 56 Z" />
          {/* Right traveler */}
          <circle cx="38" cy="14" r="6" />
          <path d="M29 56 L32 21 H44 L47 56 Z" />
        </g>

        {/* Acid-Yellow Stone Lantern Posts */}
        <g transform="translate(-110, 62)">
          <rect x="-10" y="18" width="20" height="44" fill="#3D4350" stroke="#17191E" strokeWidth="2.6" />
          <rect x="-8" y="0" width="16" height="18" fill="#D9F04A" stroke="#17191E" strokeWidth="2.4" />
          <polygon points="-12,0 12,0 0,-10" fill="#17191E" />
        </g>
        <g transform="translate(110, 62)">
          <rect x="-10" y="18" width="20" height="44" fill="#3D4350" stroke="#17191E" strokeWidth="2.6" />
          <rect x="-8" y="0" width="16" height="18" fill="#D9F04A" stroke="#17191E" strokeWidth="2.4" />
          <polygon points="-12,0 12,0 0,-10" fill="#17191E" />
        </g>
      </g>
    </g>
  );
}
