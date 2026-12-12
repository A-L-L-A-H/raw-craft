/**
 * Shared CRAFT Comic-Ink, Halftone & Atmospheric Lighting SVG Kit (<defs>).
 * Every ID is prefixed by `sceneKey` so multiple scenes can never collide in DOM.
 */
export function CraftSceneDefs({ sceneKey }: { sceneKey: string }) {
  const id = (name: string) => `${sceneKey}-${name}`;

  return (
    <defs>
      {/* Atmosphere Sky Gradients per Continent / Universe */}
      <linearGradient id={id('sky-universe')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#0E1015" />
        <stop offset="48%" stopColor="#17191E" />
        <stop offset="100%" stopColor="#211C22" />
      </linearGradient>

      <linearGradient id={id('sky-core')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#12141A" />
        <stop offset="55%" stopColor="#1A1D24" />
        <stop offset="100%" stopColor="#261D1C" />
      </linearGradient>

      <linearGradient id={id('sky-business')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#141821" />
        <stop offset="52%" stopColor="#212531" />
        <stop offset="100%" stopColor="#2C211D" />
      </linearGradient>

      <linearGradient id={id('sky-frontier')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#0C0F16" />
        <stop offset="55%" stopColor="#151923" />
        <stop offset="100%" stopColor="#1F242C" />
      </linearGradient>

      {/* Harbor Water & Waterfall Gradients */}
      <linearGradient id={id('water-harbor')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#1E2534" />
        <stop offset="55%" stopColor="#151923" />
        <stop offset="100%" stopColor="#0E1016" />
      </linearGradient>

      <linearGradient id={id('waterfall-mist')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#FAF8F2" stopOpacity="0.92" />
        <stop offset="65%" stopColor="#D6DCE8" stopOpacity="0.65" />
        <stop offset="100%" stopColor="#81858D" stopOpacity="0.1" />
      </linearGradient>

      {/* Warm Atmospheric Glows */}
      <radialGradient id={id('glow-orange')} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#FF6A24" stopOpacity="0.48" />
        <stop offset="55%" stopColor="#FF6A24" stopOpacity="0.16" />
        <stop offset="100%" stopColor="#FF6A24" stopOpacity="0" />
      </radialGradient>

      <radialGradient id={id('glow-acid')} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#D9F04A" stopOpacity="0.42" />
        <stop offset="55%" stopColor="#D9F04A" stopOpacity="0.12" />
        <stop offset="100%" stopColor="#D9F04A" stopOpacity="0" />
      </radialGradient>

      <radialGradient id={id('glow-amber')} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#FFD262" stopOpacity="0.45" />
        <stop offset="60%" stopColor="#FF9636" stopOpacity="0.14" />
        <stop offset="100%" stopColor="#FF6A24" stopOpacity="0" />
      </radialGradient>

      {/* Punk-Zine Halftone & Crosshatch Patterns */}
      <pattern id={id('halftone-dots')} width="12" height="12" patternUnits="userSpaceOnUse">
        <circle cx="3" cy="3" r="1.4" fill="#F1EEE6" fillOpacity="0.06" />
        <circle cx="9" cy="9" r="1.1" fill="#FF6A24" fillOpacity="0.05" />
      </pattern>

      <pattern id={id('blueprint-grid')} width="28" height="28" patternUnits="userSpaceOnUse">
        <path d="M28 0H0V28" fill="none" stroke="#81858D" strokeOpacity="0.12" strokeWidth="1" />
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
