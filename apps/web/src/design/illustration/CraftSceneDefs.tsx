import { useTheme } from '@craft/theme';

/**
 * Shared CRAFT Comic-Ink, Halftone & Atmospheric Lighting SVG Kit (<defs>).
 * Every ID is prefixed by `sceneKey` so multiple scenes can never collide in DOM.
 * Supports both Dark Ink (dusk twilight) and Light Paper (editorial zine newsprint).
 */
export function CraftSceneDefs({
  sceneKey,
  forceDark = false,
}: {
  sceneKey: string;
  forceDark?: boolean;
}) {
  const { resolved } = useTheme();
  const isLight = !forceDark && resolved === 'light';
  const id = (name: string) => `${sceneKey}-${name}`;

  return (
    <defs>
      {/* Atmosphere Sky Gradients per Continent / Universe */}
      <linearGradient id={id('sky-universe')} x1="0" y1="0" x2="0" y2="1">
        {isLight ? (
          <>
            <stop offset="0%" stopColor="#DCD5C4" />
            <stop offset="32%" stopColor="#ECE6D8" />
            <stop offset="56%" stopColor="#F6E5CE" />
            <stop offset="78%" stopColor="#E9E2D2" />
            <stop offset="100%" stopColor="#D6CEBC" />
          </>
        ) : (
          <>
            <stop offset="0%" stopColor="#0D1018" />
            <stop offset="28%" stopColor="#1B1F2E" />
            <stop offset="48%" stopColor="#462B22" />
            <stop offset="68%" stopColor="#231D25" />
            <stop offset="100%" stopColor="#12141B" />
          </>
        )}
      </linearGradient>

      <linearGradient id={id('sky-core')} x1="0" y1="0" x2="0" y2="1">
        {isLight ? (
          <>
            <stop offset="0%" stopColor="#E1DAC9" />
            <stop offset="50%" stopColor="#EFE9DC" />
            <stop offset="84%" stopColor="#F4DFC8" />
            <stop offset="100%" stopColor="#DED6C4" />
          </>
        ) : (
          <>
            <stop offset="0%" stopColor="#10131A" />
            <stop offset="46%" stopColor="#1C1F2A" />
            <stop offset="82%" stopColor="#2F211C" />
            <stop offset="100%" stopColor="#181A22" />
          </>
        )}
      </linearGradient>

      <linearGradient id={id('sky-business')} x1="0" y1="0" x2="0" y2="1">
        {isLight ? (
          <>
            <stop offset="0%" stopColor="#D7DEE6" />
            <stop offset="48%" stopColor="#EDE8DA" />
            <stop offset="82%" stopColor="#F7DFC2" />
            <stop offset="100%" stopColor="#DFD7C6" />
          </>
        ) : (
          <>
            <stop offset="0%" stopColor="#131823" />
            <stop offset="46%" stopColor="#242736" />
            <stop offset="80%" stopColor="#3B251E" />
            <stop offset="100%" stopColor="#1A1D26" />
          </>
        )}
      </linearGradient>

      <linearGradient id={id('sky-frontier')} x1="0" y1="0" x2="0" y2="1">
        {isLight ? (
          <>
            <stop offset="0%" stopColor="#D6DDD8" />
            <stop offset="52%" stopColor="#E9ECE5" />
            <stop offset="100%" stopColor="#D9DDD2" />
          </>
        ) : (
          <>
            <stop offset="0%" stopColor="#0B0F17" />
            <stop offset="52%" stopColor="#161C28" />
            <stop offset="100%" stopColor="#202731" />
          </>
        )}
      </linearGradient>

      {/* Sunburst Dusk Horizon & Cloud Gradients */}
      <radialGradient id={id('dusk-sun')} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#FAF8F2" stopOpacity="0.95" />
        <stop offset="25%" stopColor="#FFD262" stopOpacity={isLight ? '0.68' : '0.72'} />
        <stop offset="60%" stopColor="#FF6A24" stopOpacity={isLight ? '0.26' : '0.32'} />
        <stop offset="100%" stopColor="#FF6A24" stopOpacity="0" />
      </radialGradient>

      <linearGradient id={id('viaduct-energy')} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#C94D2B" />
        <stop offset="50%" stopColor="#FF6A24" />
        <stop offset="100%" stopColor="#FFD262" />
      </linearGradient>

      {/* Harbor Water & Waterfall Gradients */}
      <linearGradient id={id('water-harbor')} x1="0" y1="0" x2="0" y2="1">
        {isLight ? (
          <>
            <stop offset="0%" stopColor="#9DAAB9" />
            <stop offset="52%" stopColor="#8190A3" />
            <stop offset="100%" stopColor="#657386" />
          </>
        ) : (
          <>
            <stop offset="0%" stopColor="#222C3E" />
            <stop offset="52%" stopColor="#161C28" />
            <stop offset="100%" stopColor="#0E1118" />
          </>
        )}
      </linearGradient>

      <linearGradient id={id('waterfall-mist')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#FAF8F2" stopOpacity="0.95" />
        <stop offset="62%" stopColor={isLight ? '#C4CFD9' : '#D6DCE8'} stopOpacity="0.72" />
        <stop offset="100%" stopColor="#81858D" stopOpacity="0.12" />
      </linearGradient>

      {/* Warm Atmospheric Glows */}
      <radialGradient id={id('glow-orange')} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#FF6A24" stopOpacity={isLight ? '0.32' : '0.48'} />
        <stop offset="55%" stopColor="#FF6A24" stopOpacity={isLight ? '0.12' : '0.16'} />
        <stop offset="100%" stopColor="#FF6A24" stopOpacity="0" />
      </radialGradient>

      <radialGradient id={id('glow-acid')} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#D9F04A" stopOpacity={isLight ? '0.32' : '0.42'} />
        <stop offset="55%" stopColor="#D9F04A" stopOpacity={isLight ? '0.10' : '0.12'} />
        <stop offset="100%" stopColor="#D9F04A" stopOpacity="0" />
      </radialGradient>

      <radialGradient id={id('glow-amber')} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#FFD262" stopOpacity={isLight ? '0.38' : '0.48'} />
        <stop offset="60%" stopColor="#FF9636" stopOpacity={isLight ? '0.14' : '0.16'} />
        <stop offset="100%" stopColor="#FF6A24" stopOpacity="0" />
      </radialGradient>

      {/* Punk-Zine Halftone & Crosshatch Patterns */}
      <pattern id={id('halftone-dots')} width="12" height="12" patternUnits="userSpaceOnUse">
        <circle
          cx="3"
          cy="3"
          r="1.4"
          fill={isLight ? '#17191E' : '#F1EEE6'}
          fillOpacity={isLight ? '0.07' : '0.06'}
        />
        <circle cx="9" cy="9" r="1.1" fill="#FF6A24" fillOpacity={isLight ? '0.08' : '0.05'} />
      </pattern>

      <pattern id={id('blueprint-grid')} width="28" height="28" patternUnits="userSpaceOnUse">
        <path
          d="M28 0H0V28"
          fill="none"
          stroke={isLight ? '#17191E' : '#81858D'}
          strokeOpacity={isLight ? '0.11' : '0.12'}
          strokeWidth="1"
        />
      </pattern>

      <pattern
        id={id('hazard-stripe')}
        width="16"
        height="16"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width="8" height="16" fill="#FF6A24" />
        <rect x="8" width="8" height="16" fill="#17191E" />
      </pattern>
    </defs>
  );
}
