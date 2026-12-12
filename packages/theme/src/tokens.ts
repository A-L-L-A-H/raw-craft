export const CRAFT_COLORS = {
  graphiteInk: '#17191E',
  deepCharcoal: '#20232A',
  bonePaper: '#F1EEE6',
  warmWhite: '#FAF8F2',
  signalOrange: '#FF6A24',
  rust: '#C94D2B',
  acidYellow: '#D9F04A',
  steelGrey: '#81858D',
  statusPass: '#16A34A',
  statusWarn: '#D97706',
  statusFail: '#DC2626',
} as const;

export const CRAFT_IDENTITY = {
  name: 'CRAFT',
  tagline: 'MAKE WORK MOVE.',
  vision: 'One workspace. Humans and agents. One delivery system.',
  manifesto: 'RIOT IN THE VISUALS. ORDER IN THE SYSTEM. FREEDOM IN THE WORKFLOW.',
} as const;

export const CRAFT_SEMANTIC_TOKENS = {
  dark: {
    canvas: CRAFT_COLORS.graphiteInk,
    surface: CRAFT_COLORS.deepCharcoal,
    surfaceAlt: '#262A33',
    text: CRAFT_COLORS.warmWhite,
    muted: '#A3A8B2',
    border: '#343A48',
    accent: CRAFT_COLORS.signalOrange,
    highlight: CRAFT_COLORS.acidYellow,
  },
  light: {
    canvas: CRAFT_COLORS.bonePaper,
    surface: CRAFT_COLORS.warmWhite,
    surfaceAlt: '#E9E4D8',
    text: CRAFT_COLORS.graphiteInk,
    muted: '#585D66',
    border: CRAFT_COLORS.graphiteInk,
    accent: CRAFT_COLORS.signalOrange,
    highlight: CRAFT_COLORS.acidYellow,
  },
} as const;
