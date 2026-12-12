import React from 'react';
import type { WorldDioramaBlueprint } from './worldDioramaRegistry';

interface WorldArchetypeWingsProps {
  blueprint: WorldDioramaBlueprint;
  isLight: boolean;
}

/**
 * Renders bespoke architectural flanking wings (West & East structures + connecting deck)
 * for all 25 non-pilot CRAFT Worlds, giving every World a unique L2 diorama silhouette
 * in the Riot Grunge x Graphic Novel ink style.
 */
export function WorldArchetypeWings({ blueprint, isLight }: WorldArchetypeWingsProps) {
  const {
    archetype,
    roofColor,
    windowGlowPrimary,
    windowGlowSecondary,
    conduitAccent,
    leftWingLabel,
    rightWingLabel,
  } = blueprint;

  const ink = '#17191E';
  const bodyFill = isLight ? '#E7E2D5' : '#262A35';
  const bodyShade = isLight ? '#D4CEBE' : '#1E212B';
  const trimStroke = isLight ? '#17191E' : '#17191E';
  const plaqueBg = isLight ? '#FAF8F2' : '#17191E';
  const plaqueText = isLight ? '#17191E' : '#FAF8F2';

  const renderWingPair = () => {
    switch (archetype) {
      case 'engineering-hangar':
      case 'operations-bay':
      case 'freight-depots':
        /* Arched industrial hangars with corrugated roll-up bay doors & overhead gantry beams */
        return (
          <g>
            {/* West Hangar Bay */}
            <path d="M168 232 Q314 166 460 232 V372 H168 Z" fill={bodyFill} stroke={trimStroke} strokeWidth="6" />
            <path d="M164 232 Q314 162 464 232" fill="none" stroke={roofColor} strokeWidth="12" />
            <rect x="206" y="264" width="102" height="106" fill={bodyShade} stroke={trimStroke} strokeWidth="4" />
            {[284, 304, 324, 344].map((ry) => (
              <line key={ry} x1="208" y1={ry} x2="306" y2={ry} stroke={ink} strokeWidth="2.5" opacity="0.55" />
            ))}
            <rect x="330" y="246" width="96" height="44" fill={windowGlowPrimary} stroke={trimStroke} strokeWidth="3.5" />
            <rect x="330" y="308" width="96" height="26" fill={conduitAccent} stroke={trimStroke} strokeWidth="3" />

            {/* East Release / Dispatch Hangar */}
            <path d="M1140 232 Q1286 166 1432 232 V372 H1140 Z" fill={bodyFill} stroke={trimStroke} strokeWidth="6" />
            <path d="M1136 232 Q1286 162 1436 232" fill="none" stroke={roofColor} strokeWidth="12" />
            <rect x="1174" y="246" width="96" height="44" fill={windowGlowSecondary} stroke={trimStroke} strokeWidth="3.5" />
            <rect x="1292" y="264" width="102" height="106" fill={bodyShade} stroke={trimStroke} strokeWidth="4" />
            {[284, 304, 324, 344].map((ry) => (
              <line key={ry} x1="1294" y1={ry} x2="1392" y2={ry} stroke={ink} strokeWidth="2.5" opacity="0.55" />
            ))}
            {/* Overhead Crane Spar */}
            <path d="M1210 194 L1264 128 H1374 L1328 194" fill="none" stroke={conduitAccent} strokeWidth="7" />
          </g>
        );

      case 'relay-antennas':
      case 'orbital-dishes':
      case 'observatory-arrays':
        /* Telemetry towers, parabolic signal dishes & beacon masts */
        return (
          <g>
            {/* West Relay Array & Mast */}
            <rect x="190" y="218" width="256" height="154" rx="4" fill={bodyFill} stroke={trimStroke} strokeWidth="6" />
            <rect x="182" y="204" width="272" height="20" fill={roofColor} stroke={trimStroke} strokeWidth="4.5" />
            <line x1="256" y1="204" x2="256" y2="96" stroke={ink} strokeWidth="7" />
            <line x1="230" y1="138" x2="282" y2="138" stroke={ink} strokeWidth="4" />
            <circle cx="256" cy="92" r="10" fill={conduitAccent} stroke={ink} strokeWidth="3.5" />
            {/* Parabolic Dish */}
            <path d="M332 162 Q382 114 420 166 Z" fill={isLight ? '#FAF8F2' : '#3C4354'} stroke={ink} strokeWidth="5" />
            <line x1="376" y1="146" x2="396" y2="112" stroke={conduitAccent} strokeWidth="4" />
            <circle cx="396" cy="110" r="6" fill={windowGlowPrimary} stroke={ink} strokeWidth="2.5" />
            {[214, 286, 358].map((wx, idx) => (
              <rect
                key={wx}
                x={wx}
                y="246"
                width="54"
                height="48"
                fill={idx % 2 === 0 ? windowGlowPrimary : windowGlowSecondary}
                stroke={ink}
                strokeWidth="3.5"
              />
            ))}

            {/* East Telemetry Cupola / Dish Wing */}
            <rect x="1154" y="218" width="256" height="154" rx="4" fill={bodyFill} stroke={trimStroke} strokeWidth="6" />
            <path d="M1196 218 A86 78 0 0 1 1368 218 Z" fill={roofColor} stroke={trimStroke} strokeWidth="5.5" />
            <line x1="1282" y1="140" x2="1340" y2="98" stroke={conduitAccent} strokeWidth="8" />
            <circle cx="1344" cy="95" r="9" fill={windowGlowPrimary} stroke={ink} strokeWidth="3" />
            {[1182, 1254, 1326].map((wx, idx) => (
              <rect
                key={wx}
                x={wx}
                y="246"
                width="54"
                height="48"
                fill={idx === 1 ? windowGlowSecondary : windowGlowPrimary}
                stroke={ink}
                strokeWidth="3.5"
              />
            ))}
          </g>
        );

      case 'agent-barracks':
      case 'server-monoliths':
      case 'reactor-conduits':
        /* Brutalist high-tech monoliths with glowing vertical LED rack strips & overhead energy conduits */
        return (
          <g>
            {/* West Monolith Pod */}
            <rect x="184" y="182" width="122" height="190" rx="4" fill={bodyFill} stroke={ink} strokeWidth="6" />
            <rect x="320" y="214" width="136" height="158" rx="4" fill={bodyShade} stroke={ink} strokeWidth="6" />
            <rect x="178" y="170" width="134" height="18" fill={roofColor} stroke={ink} strokeWidth="4" />
            {[204, 232, 260, 288].map((sy, i) => (
              <g key={sy}>
                <rect x="206" y={sy} width="78" height="14" fill={i % 2 === 0 ? windowGlowPrimary : conduitAccent} stroke={ink} strokeWidth="2.5" />
                <rect x="342" y={sy + 26} width="92" height="12" fill={i % 2 === 1 ? windowGlowSecondary : windowGlowPrimary} stroke={ink} strokeWidth="2.5" />
              </g>
            ))}

            {/* East Monolith Pod */}
            <rect x="1144" y="214" width="136" height="158" rx="4" fill={bodyShade} stroke={ink} strokeWidth="6" />
            <rect x="1294" y="182" width="122" height="190" rx="4" fill={bodyFill} stroke={ink} strokeWidth="6" />
            <rect x="1288" y="170" width="134" height="18" fill={roofColor} stroke={ink} strokeWidth="4" />
            {[204, 232, 260, 288].map((sy, i) => (
              <g key={sy}>
                <rect x="1316" y={sy} width="78" height="14" fill={i % 2 === 1 ? windowGlowPrimary : conduitAccent} stroke={ink} strokeWidth="2.5" />
                <rect x="1166" y={sy + 26} width="92" height="12" fill={i % 2 === 0 ? windowGlowSecondary : windowGlowPrimary} stroke={ink} strokeWidth="2.5" />
              </g>
            ))}
          </g>
        );

      case 'vault-bastions':
      case 'fortress-bastions':
      case 'neoclassical-wings':
      case 'archive-rotunda':
        /* Colonnaded stone bastions & pediments with armored lintels */
        return (
          <g>
            {/* West Colonnaded Wing */}
            <rect x="182" y="214" width="272" height="158" fill={bodyFill} stroke={ink} strokeWidth="6" />
            <polygon points="168,216 318,164 468,216" fill={roofColor} stroke={ink} strokeWidth="5.5" />
            {[210, 266, 322, 378, 424].map((cx) => (
              <rect key={cx} x={cx} y="226" width="18" height="132" fill={isLight ? '#FAF8F2' : '#3A4050'} stroke={ink} strokeWidth="3.5" />
            ))}
            <rect x="234" y="246" width="166" height="44" fill={windowGlowPrimary} stroke={ink} strokeWidth="3.5" opacity="0.92" />

            {/* East Colonnaded Wing */}
            <rect x="1146" y="214" width="272" height="158" fill={bodyFill} stroke={ink} strokeWidth="6" />
            <polygon points="1132,216 1282,164 1432,216" fill={roofColor} stroke={ink} strokeWidth="5.5" />
            {[1174, 1230, 1286, 1342, 1388].map((cx) => (
              <rect key={cx} x={cx} y="226" width="18" height="132" fill={isLight ? '#FAF8F2' : '#3A4050'} stroke={ink} strokeWidth="3.5" />
            ))}
            <rect x="1198" y="246" width="166" height="44" fill={windowGlowSecondary} stroke={ink} strokeWidth="3.5" opacity="0.92" />
          </g>
        );

      case 'industrial-stacks':
      case 'foundry-kilns':
        /* Twin forge kilns & industrial smokestacks with sawtooth roofs */
        return (
          <g>
            {/* West Forge Stacks & Sawtooth Wing */}
            <rect x="206" y="114" width="32" height="120" fill={bodyShade} stroke={ink} strokeWidth="5" />
            <rect x="252" y="132" width="28" height="102" fill={roofColor} stroke={ink} strokeWidth="5" />
            <path d="M174 226 L246 184 V226 L318 184 V226 L390 184 V226 H460 V372 H174 Z" fill={bodyFill} stroke={ink} strokeWidth="6" />
            <rect x="204" y="252" width="96" height="52" fill={windowGlowPrimary} stroke={ink} strokeWidth="3.5" />
            <rect x="326" y="252" width="102" height="52" fill={windowGlowSecondary} stroke={ink} strokeWidth="3.5" />

            {/* East Kiln Wing */}
            <rect x="1352" y="114" width="32" height="120" fill={bodyShade} stroke={ink} strokeWidth="5" />
            <rect x="1310" y="132" width="28" height="102" fill={roofColor} stroke={ink} strokeWidth="5" />
            <path d="M1140 226 L1212 184 V226 L1284 184 V226 L1356 184 V226 H1426 V372 H1140 Z" fill={bodyFill} stroke={ink} strokeWidth="6" />
            <rect x="1170" y="252" width="102" height="52" fill={windowGlowSecondary} stroke={ink} strokeWidth="3.5" />
            <rect x="1296" y="252" width="96" height="52" fill={windowGlowPrimary} stroke={ink} strokeWidth="3.5" />
          </g>
        );

      case 'bazaar-awnings':
      case 'billboard-gantries':
      case 'trading-wings':
      case 'civic-arcade':
      case 'support-desks':
        /* Vibrant market/civic arcades with striped awnings or rooftop zine billboard gantries */
        return (
          <g>
            {/* West Arcade Wing */}
            <rect x="176" y="206" width="280" height="164" rx="4" fill={bodyFill} stroke={ink} strokeWidth="6" />
            {/* Rooftop Gantry Billboard */}
            <rect x="208" y="142" width="216" height="44" fill={roofColor} stroke={ink} strokeWidth="5" />
            <line x1="238" y1="186" x2="238" y2="206" stroke={ink} strokeWidth="6" />
            <line x1="394" y1="186" x2="394" y2="206" stroke={ink} strokeWidth="6" />
            <path d="M192 262 H440 L432 292 H200 Z" fill={conduitAccent} stroke={ink} strokeWidth="4" />
            {[222, 268, 314, 360, 404].map((sx) => (
              <path key={sx} d={`M${sx} 262 L${sx - 3} 292`} stroke="#FAF8F2" strokeWidth="9" />
            ))}
            <rect x="204" y="220" width="104" height="34" fill={windowGlowPrimary} stroke={ink} strokeWidth="3" />
            <rect x="324" y="220" width="104" height="34" fill={windowGlowSecondary} stroke={ink} strokeWidth="3" />

            {/* East Arcade Wing */}
            <rect x="1144" y="206" width="280" height="164" rx="4" fill={bodyFill} stroke={ink} strokeWidth="6" />
            <rect x="1176" y="142" width="216" height="44" fill={roofColor} stroke={ink} strokeWidth="5" />
            <line x1="1206" y1="186" x2="1206" y2="206" stroke={ink} strokeWidth="6" />
            <line x1="1362" y1="186" x2="1362" y2="206" stroke={ink} strokeWidth="6" />
            <path d="M1160 262 H1408 L1400 292 H1168 Z" fill={conduitAccent} stroke={ink} strokeWidth="4" />
            {[1190, 1236, 1282, 1328, 1372].map((sx) => (
              <path key={sx} d={`M${sx} 262 L${sx - 3} 292`} stroke="#FAF8F2" strokeWidth="9" />
            ))}
            <rect x="1172" y="220" width="104" height="34" fill={windowGlowSecondary} stroke={ink} strokeWidth="3" />
            <rect x="1292" y="220" width="104" height="34" fill={windowGlowPrimary} stroke={ink} strokeWidth="3" />
          </g>
        );

      case 'geodesic-labs':
      case 'portal-pylons':
        /* Geodesic research domes & glowing transit portal pylons */
        return (
          <g>
            {/* West Geodesic / Pylon Wing */}
            <path d="M188 370 A134 148 0 0 1 456 370 Z" fill={bodyFill} stroke={ink} strokeWidth="6" />
            <path d="M236 370 A86 146 0 0 1 408 370" fill="none" stroke={conduitAccent} strokeWidth="3.5" />
            <path d="M204 298 H440 M234 252 H410" stroke={ink} strokeWidth="3" opacity="0.65" />
            <circle cx="322" cy="296" r="34" fill={windowGlowPrimary} stroke={ink} strokeWidth="4" />

            {/* East Geodesic / Pylon Wing */}
            <path d="M1144 370 A134 148 0 0 1 1412 370 Z" fill={bodyFill} stroke={ink} strokeWidth="6" />
            <path d="M1192 370 A86 146 0 0 1 1364 370" fill="none" stroke={conduitAccent} strokeWidth="3.5" />
            <path d="M1160 298 H1396 M1190 252 H1366" stroke={ink} strokeWidth="3" opacity="0.65" />
            <circle cx="1278" cy="296" r="34" fill={windowGlowSecondary} stroke={ink} strokeWidth="4" />
          </g>
        );

      case 'studio-lofts':
      case 'campus-pavilions':
      case 'academy-cloisters':
      default:
        /* Pitched-roof studio lofts & sunlit cloister pavilions */
        return (
          <g>
            {/* West Loft Pavilion */}
            <rect x="186" y="216" width="268" height="156" rx="5" fill={bodyFill} stroke={ink} strokeWidth="6" />
            <path d="M172 220 L214 176 H426 L468 220 Z" fill={roofColor} stroke={ink} strokeWidth="5.5" />
            {[212, 290, 368].map((wx, idx) => (
              <rect
                key={wx}
                x={wx}
                y="242"
                width="60"
                height="56"
                fill={idx === 1 ? windowGlowSecondary : windowGlowPrimary}
                stroke={ink}
                strokeWidth="3.5"
              />
            ))}
            <rect x="212" y="316" width="216" height="20" fill={ink} />
            <rect x="224" y="322" width="84" height="8" fill={conduitAccent} />

            {/* East Loft Pavilion */}
            <rect x="1146" y="216" width="268" height="156" rx="5" fill={bodyFill} stroke={ink} strokeWidth="6" />
            <path d="M1132 220 L1174 176 H1386 L1428 220 Z" fill={roofColor} stroke={ink} strokeWidth="5.5" />
            {[1172, 1250, 1328].map((wx, idx) => (
              <rect
                key={wx}
                x={wx}
                y="242"
                width="60"
                height="56"
                fill={idx === 0 ? windowGlowSecondary : windowGlowPrimary}
                stroke={ink}
                strokeWidth="3.5"
              />
            ))}
            <rect x="1172" y="316" width="216" height="20" fill={ink} />
            <rect x="1294" y="322" width="84" height="8" fill={conduitAccent} />
          </g>
        );
    }
  };

  return (
    <g data-archetype={archetype}>
      {/* Connecting Structural Viaducts from Flanking Wings to Central Hero Building */}
      <rect x="454" y="294" width="184" height="44" fill={bodyShade} stroke={ink} strokeWidth="5" />
      <rect x="962" y="294" width="184" height="44" fill={bodyShade} stroke={ink} strokeWidth="5" />
      <line x1="464" y1="312" x2="626" y2="312" stroke={conduitAccent} strokeWidth="3.5" strokeDasharray="10 8" />
      <line x1="974" y1="312" x2="1136" y2="312" stroke={conduitAccent} strokeWidth="3.5" strokeDasharray="10 8" />

      {renderWingPair()}

      {/* Diegetic Wing Architecture Plaques */}
      <g>
        <rect x="234" y="344" width="172" height="24" rx="2" fill={plaqueBg} stroke={ink} strokeWidth="3" />
        <text
          x="320"
          y="360"
          textAnchor="middle"
          fill={plaqueText}
          fontFamily="JetBrains Mono, monospace"
          fontSize="10.5"
          fontWeight="800"
          letterSpacing="1.1"
        >
          {leftWingLabel.toUpperCase()}
        </text>
        <rect x="1194" y="344" width="172" height="24" rx="2" fill={plaqueBg} stroke={ink} strokeWidth="3" />
        <text
          x="1280"
          y="360"
          textAnchor="middle"
          fill={plaqueText}
          fontFamily="JetBrains Mono, monospace"
          fontSize="10.5"
          fontWeight="800"
          letterSpacing="1.1"
        >
          {rightWingLabel.toUpperCase()}
        </text>
      </g>
    </g>
  );
}
