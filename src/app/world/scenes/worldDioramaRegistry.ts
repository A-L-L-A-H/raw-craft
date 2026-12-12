import type { WorldSlug } from '../universeRegistry.ts';

export type WingArchetype =
  | 'citadel-wings'
  | 'harbor-gantry'
  | 'operations-bay'
  | 'engineering-hangar'
  | 'agent-barracks'
  | 'studio-lofts'
  | 'reactor-conduits'
  | 'relay-antennas'
  | 'archive-rotunda'
  | 'portal-pylons'
  | 'trading-wings'
  | 'vault-bastions'
  | 'campus-pavilions'
  | 'billboard-gantries'
  | 'support-desks'
  | 'freight-depots'
  | 'foundry-kilns'
  | 'civic-arcade'
  | 'observatory-arrays'
  | 'fortress-bastions'
  | 'server-monoliths'
  | 'industrial-stacks'
  | 'neoclassical-wings'
  | 'bazaar-awnings'
  | 'academy-cloisters'
  | 'geodesic-labs'
  | 'orbital-dishes';

export interface EnvironmentalPropPlacement {
  href: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WorldDioramaBlueprint {
  slug: WorldSlug;
  archetype: WingArchetype;
  leftWingLabel: string;
  rightWingLabel: string;
  roofColor: string;
  windowGlowPrimary: string;
  windowGlowSecondary: string;
  conduitAccent: string;
  characterHref: string;
  props: readonly EnvironmentalPropPlacement[];
}

export const WORLD_DIORAMA_BLUEPRINTS: Record<WorldSlug, WorldDioramaBlueprint> = {
  /* === CONTINENT I: THE CORE (01–09) === */
  headquarters: {
    slug: 'headquarters',
    archetype: 'citadel-wings',
    leftWingLabel: 'Budget Vault',
    rightWingLabel: 'Policy Annex',
    roofColor: '#C94D2B',
    windowGlowPrimary: '#FFD056',
    windowGlowSecondary: '#FF9636',
    conduitAccent: '#FF6A24',
    characterHref: '/assets/illustrations/characters/rocksoul.svg',
    props: [
      { href: '/assets/illustrations/environmental/crown-banner.svg', x: 526, y: 218, width: 70, height: 122 },
      { href: '/assets/illustrations/environmental/crown-banner.svg', x: 1004, y: 218, width: 70, height: 122 },
      { href: '/assets/illustrations/environmental/street-lamp.svg', x: 626, y: 302, width: 54, height: 96 },
      { href: '/assets/illustrations/environmental/street-lamp.svg', x: 920, y: 302, width: 54, height: 96 },
    ],
  },
  'mission-yard': {
    slug: 'mission-yard',
    archetype: 'operations-bay',
    leftWingLabel: 'Sprint Dispatch',
    rightWingLabel: 'Milestone Deck',
    roofColor: '#FF6A24',
    windowGlowPrimary: '#D9F04A',
    windowGlowSecondary: '#FFD056',
    conduitAccent: '#FF6A24',
    characterHref: '/assets/illustrations/characters/rocksoul.svg',
    props: [
      { href: '/assets/illustrations/environmental/signal-light.svg', x: 524, y: 266, width: 50, height: 94 },
      { href: '/assets/illustrations/environmental/crate-stack.svg', x: 1018, y: 312, width: 88, height: 68 },
    ],
  },
  garage: {
    slug: 'garage',
    archetype: 'engineering-hangar',
    leftWingLabel: 'Repo Bay',
    rightWingLabel: 'CI Release Dock',
    roofColor: '#C94D2B',
    windowGlowPrimary: '#FF9636',
    windowGlowSecondary: '#D9F04A',
    conduitAccent: '#FF6A24',
    characterHref: '/assets/illustrations/characters/craft-cat.svg',
    props: [
      { href: '/assets/illustrations/environmental/gear-machine.svg', x: 506, y: 298, width: 76, height: 76 },
      { href: '/assets/illustrations/environmental/crate-stack.svg', x: 1014, y: 310, width: 88, height: 66 },
    ],
  },
  'crew-district': {
    slug: 'crew-district',
    archetype: 'agent-barracks',
    leftWingLabel: 'Agent Roster',
    rightWingLabel: 'Approval Gate',
    roofColor: '#FF6A24',
    windowGlowPrimary: '#D9F04A',
    windowGlowSecondary: '#FFD056',
    conduitAccent: '#D9F04A',
    characterHref: '/assets/illustrations/characters/craft-bot.svg',
    props: [
      { href: '/assets/illustrations/environmental/signal-light.svg', x: 516, y: 262, width: 52, height: 96 },
      { href: '/assets/illustrations/environmental/street-lamp.svg', x: 1028, y: 274, width: 52, height: 94 },
    ],
  },
  workshop: {
    slug: 'workshop',
    archetype: 'studio-lofts',
    leftWingLabel: 'Code Bench',
    rightWingLabel: 'Design Foundry',
    roofColor: '#FF6A24',
    windowGlowPrimary: '#FFD056',
    windowGlowSecondary: '#FF9636',
    conduitAccent: '#FF6A24',
    characterHref: '/assets/illustrations/characters/craft-cat.svg',
    props: [
      { href: '/assets/illustrations/environmental/street-lamp.svg', x: 518, y: 278, width: 54, height: 96 },
      { href: '/assets/illustrations/environmental/gear-machine.svg', x: 1024, y: 300, width: 72, height: 72 },
    ],
  },
  'circuit-lab': {
    slug: 'circuit-lab',
    archetype: 'reactor-conduits',
    leftWingLabel: 'Trigger Grid',
    rightWingLabel: 'Relay Conduit',
    roofColor: '#2E3442',
    windowGlowPrimary: '#D9F04A',
    windowGlowSecondary: '#FFD056',
    conduitAccent: '#D9F04A',
    characterHref: '/assets/illustrations/characters/craft-bot.svg',
    props: [
      { href: '/assets/illustrations/environmental/gear-machine.svg', x: 508, y: 294, width: 76, height: 76 },
      { href: '/assets/illustrations/environmental/signal-light.svg', x: 1028, y: 268, width: 52, height: 96 },
    ],
  },
  'signal-tower': {
    slug: 'signal-tower',
    archetype: 'relay-antennas',
    leftWingLabel: 'Prompt Console',
    rightWingLabel: 'Model Array',
    roofColor: '#C94D2B',
    windowGlowPrimary: '#D9F04A',
    windowGlowSecondary: '#FF6A24',
    conduitAccent: '#D9F04A',
    characterHref: '/assets/illustrations/characters/craft-bot.svg',
    props: [
      { href: '/assets/illustrations/environmental/signal-light.svg', x: 520, y: 256, width: 52, height: 98 },
      { href: '/assets/illustrations/environmental/signal-light.svg', x: 1028, y: 256, width: 52, height: 98 },
    ],
  },
  archive: {
    slug: 'archive',
    archetype: 'archive-rotunda',
    leftWingLabel: 'Blueprint Vault',
    rightWingLabel: 'Reading Hall',
    roofColor: '#C94D2B',
    windowGlowPrimary: '#FFD056',
    windowGlowSecondary: '#FAF8F2',
    conduitAccent: '#FF6A24',
    characterHref: '/assets/illustrations/characters/muthenroshi.svg',
    props: [
      { href: '/assets/illustrations/environmental/crown-banner.svg', x: 528, y: 226, width: 66, height: 114 },
      { href: '/assets/illustrations/environmental/street-lamp.svg', x: 1022, y: 278, width: 52, height: 94 },
    ],
  },
  'portal-gate': {
    slug: 'portal-gate',
    archetype: 'portal-pylons',
    leftWingLabel: 'Webhook Pylon',
    rightWingLabel: 'Kernel Bridge',
    roofColor: '#FF6A24',
    windowGlowPrimary: '#FF9636',
    windowGlowSecondary: '#D9F04A',
    conduitAccent: '#FF6A24',
    characterHref: '/assets/illustrations/characters/muthenroshi.svg',
    props: [
      { href: '/assets/illustrations/environmental/signal-light.svg', x: 514, y: 266, width: 52, height: 96 },
      { href: '/assets/illustrations/environmental/crown-banner.svg', x: 1020, y: 230, width: 66, height: 112 },
    ],
  },

  /* === CONTINENT II: THE BUSINESS (10–18) === */
  exchange: {
    slug: 'exchange',
    archetype: 'trading-wings',
    leftWingLabel: 'Deal Desk',
    rightWingLabel: 'Account Floor',
    roofColor: '#C94D2B',
    windowGlowPrimary: '#FFD056',
    windowGlowSecondary: '#D9F04A',
    conduitAccent: '#FF6A24',
    characterHref: '/assets/illustrations/characters/rocks-mascot.svg',
    props: [
      { href: '/assets/illustrations/environmental/street-lamp.svg', x: 512, y: 256, width: 54, height: 98 },
      { href: '/assets/illustrations/environmental/crown-banner.svg', x: 1018, y: 214, width: 66, height: 112 },
    ],
  },
  treasury: {
    slug: 'treasury',
    archetype: 'vault-bastions',
    leftWingLabel: 'Ledger Vault',
    rightWingLabel: 'Invoice Desk',
    roofColor: '#363C4A',
    windowGlowPrimary: '#FFD056',
    windowGlowSecondary: '#FAF8F2',
    conduitAccent: '#FFD056',
    characterHref: '/assets/illustrations/characters/rocks-mascot.svg',
    props: [
      { href: '/assets/illustrations/environmental/crown-banner.svg', x: 524, y: 214, width: 66, height: 112 },
      { href: '/assets/illustrations/environmental/street-lamp.svg', x: 1026, y: 258, width: 54, height: 96 },
    ],
  },
  'people-commons': {
    slug: 'people-commons',
    archetype: 'campus-pavilions',
    leftWingLabel: 'Hiring Courtyard',
    rightWingLabel: 'Directory Hall',
    roofColor: '#C94D2B',
    windowGlowPrimary: '#FFD056',
    windowGlowSecondary: '#FF9636',
    conduitAccent: '#FF6A24',
    characterHref: '/assets/illustrations/characters/muthenroshi.svg',
    props: [
      { href: '/assets/illustrations/environmental/street-lamp.svg', x: 516, y: 254, width: 54, height: 98 },
      { href: '/assets/illustrations/environmental/street-lamp.svg', x: 1028, y: 254, width: 54, height: 98 },
    ],
  },
  'market-square': {
    slug: 'market-square',
    archetype: 'billboard-gantries',
    leftWingLabel: 'Campaign Stage',
    rightWingLabel: 'Growth Studio',
    roofColor: '#FF6A24',
    windowGlowPrimary: '#D9F04A',
    windowGlowSecondary: '#FFD056',
    conduitAccent: '#D9F04A',
    characterHref: '/assets/illustrations/characters/craft-cat.svg',
    props: [
      { href: '/assets/illustrations/environmental/signal-light.svg', x: 512, y: 252, width: 50, height: 94 },
      { href: '/assets/illustrations/environmental/crate-stack.svg', x: 1018, y: 292, width: 88, height: 66 },
    ],
  },
  'commerce-harbor': {
    slug: 'commerce-harbor',
    archetype: 'harbor-gantry',
    leftWingLabel: 'Storefront Arcade',
    rightWingLabel: 'Gantry Quay',
    roofColor: '#C94D2B',
    windowGlowPrimary: '#FFD056',
    windowGlowSecondary: '#FF9636',
    conduitAccent: '#FF6A24',
    characterHref: '/assets/illustrations/characters/rocks-mascot.svg',
    props: [
      { href: '/assets/illustrations/environmental/street-lamp.svg', x: 504, y: 250, width: 58, height: 104 },
      { href: '/assets/illustrations/environmental/crate-stack.svg', x: 488, y: 294, width: 96, height: 72 },
      { href: '/assets/illustrations/environmental/crate-stack.svg', x: 1352, y: 292, width: 96, height: 72 },
    ],
  },
  'service-quarter': {
    slug: 'service-quarter',
    archetype: 'support-desks',
    leftWingLabel: 'Ticket Triage',
    rightWingLabel: 'SLA Counter',
    roofColor: '#FF6A24',
    windowGlowPrimary: '#FFD056',
    windowGlowSecondary: '#D9F04A',
    conduitAccent: '#FF6A24',
    characterHref: '/assets/illustrations/characters/muthenroshi.svg',
    props: [
      { href: '/assets/illustrations/environmental/street-lamp.svg', x: 516, y: 254, width: 54, height: 98 },
      { href: '/assets/illustrations/environmental/signal-light.svg', x: 1030, y: 252, width: 52, height: 96 },
    ],
  },
  'supply-yard': {
    slug: 'supply-yard',
    archetype: 'freight-depots',
    leftWingLabel: 'Warehouse Dock',
    rightWingLabel: 'Rail Dispatch',
    roofColor: '#C94D2B',
    windowGlowPrimary: '#FF9636',
    windowGlowSecondary: '#D9F04A',
    conduitAccent: '#FF6A24',
    characterHref: '/assets/illustrations/characters/rocks-mascot.svg',
    props: [
      { href: '/assets/illustrations/environmental/crate-stack.svg', x: 498, y: 288, width: 96, height: 72 },
      { href: '/assets/illustrations/environmental/crate-stack.svg', x: 1010, y: 288, width: 96, height: 72 },
    ],
  },
  'product-foundry': {
    slug: 'product-foundry',
    archetype: 'foundry-kilns',
    leftWingLabel: 'Roadmap Lab',
    rightWingLabel: 'Spec Forge',
    roofColor: '#FF6A24',
    windowGlowPrimary: '#FFD056',
    windowGlowSecondary: '#FF6A24',
    conduitAccent: '#FF6A24',
    characterHref: '/assets/illustrations/characters/craft-cat.svg',
    props: [
      { href: '/assets/illustrations/environmental/gear-machine.svg', x: 508, y: 284, width: 74, height: 74 },
      { href: '/assets/illustrations/environmental/street-lamp.svg', x: 1026, y: 256, width: 54, height: 98 },
    ],
  },
  'town-square': {
    slug: 'town-square',
    archetype: 'civic-arcade',
    leftWingLabel: 'Broadcast Hall',
    rightWingLabel: 'Channel Pavilion',
    roofColor: '#C94D2B',
    windowGlowPrimary: '#FFD056',
    windowGlowSecondary: '#FAF8F2',
    conduitAccent: '#D9F04A',
    characterHref: '/assets/illustrations/characters/rocksoul.svg',
    props: [
      { href: '/assets/illustrations/environmental/crown-banner.svg', x: 522, y: 214, width: 66, height: 112 },
      { href: '/assets/illustrations/environmental/crown-banner.svg', x: 1014, y: 214, width: 66, height: 112 },
    ],
  },

  /* === CONTINENT III: THE FRONTIER (19–27) === */
  observatory: {
    slug: 'observatory',
    archetype: 'observatory-arrays',
    leftWingLabel: 'Telemetry Wing',
    rightWingLabel: 'Forecast Cupola',
    roofColor: '#2B3242',
    windowGlowPrimary: '#D9F04A',
    windowGlowSecondary: '#FFD056',
    conduitAccent: '#D9F04A',
    characterHref: '/assets/illustrations/characters/muthenroshi.svg',
    props: [
      { href: '/assets/illustrations/environmental/signal-light.svg', x: 514, y: 274, width: 52, height: 96 },
      { href: '/assets/illustrations/environmental/signal-light.svg', x: 1030, y: 274, width: 52, height: 96 },
    ],
  },
  'guardian-citadel': {
    slug: 'guardian-citadel',
    archetype: 'fortress-bastions',
    leftWingLabel: 'Policy Rampart',
    rightWingLabel: 'Audit Keep',
    roofColor: '#C94D2B',
    windowGlowPrimary: '#D9F04A',
    windowGlowSecondary: '#FF6A24',
    conduitAccent: '#D9F04A',
    characterHref: '/assets/illustrations/characters/muthenroshi.svg',
    props: [
      { href: '/assets/illustrations/environmental/crown-banner.svg', x: 520, y: 230, width: 66, height: 114 },
      { href: '/assets/illustrations/environmental/crown-banner.svg', x: 1016, y: 230, width: 66, height: 114 },
    ],
  },
  cloudworks: {
    slug: 'cloudworks',
    archetype: 'server-monoliths',
    leftWingLabel: 'Compute Rack',
    rightWingLabel: 'Edge Cluster',
    roofColor: '#29303E',
    windowGlowPrimary: '#D9F04A',
    windowGlowSecondary: '#FF6A24',
    conduitAccent: '#D9F04A',
    characterHref: '/assets/illustrations/characters/craft-bot.svg',
    props: [
      { href: '/assets/illustrations/environmental/signal-light.svg', x: 516, y: 276, width: 52, height: 96 },
      { href: '/assets/illustrations/environmental/gear-machine.svg', x: 1020, y: 304, width: 72, height: 72 },
    ],
  },
  'operations-plant': {
    slug: 'operations-plant',
    archetype: 'industrial-stacks',
    leftWingLabel: 'Assembly Line',
    rightWingLabel: 'Fleet Control',
    roofColor: '#C94D2B',
    windowGlowPrimary: '#FF9636',
    windowGlowSecondary: '#D9F04A',
    conduitAccent: '#FF6A24',
    characterHref: '/assets/illustrations/characters/craft-bot.svg',
    props: [
      { href: '/assets/illustrations/environmental/gear-machine.svg', x: 504, y: 300, width: 78, height: 78 },
      { href: '/assets/illustrations/environmental/crate-stack.svg', x: 1016, y: 312, width: 88, height: 68 },
    ],
  },
  'legal-hall': {
    slug: 'legal-hall',
    archetype: 'neoclassical-wings',
    leftWingLabel: 'Contract Wing',
    rightWingLabel: 'Compliance Court',
    roofColor: '#3A4050',
    windowGlowPrimary: '#FAF8F2',
    windowGlowSecondary: '#FFD056',
    conduitAccent: '#D9F04A',
    characterHref: '/assets/illustrations/characters/muthenroshi.svg',
    props: [
      { href: '/assets/illustrations/environmental/street-lamp.svg', x: 518, y: 280, width: 54, height: 96 },
      { href: '/assets/illustrations/environmental/street-lamp.svg', x: 1026, y: 280, width: 54, height: 96 },
    ],
  },
  bazaar: {
    slug: 'bazaar',
    archetype: 'bazaar-awnings',
    leftWingLabel: 'Add-On Stalls',
    rightWingLabel: 'Partner Packs',
    roofColor: '#FF6A24',
    windowGlowPrimary: '#FFD056',
    windowGlowSecondary: '#D9F04A',
    conduitAccent: '#FF6A24',
    characterHref: '/assets/illustrations/characters/rocks-mascot.svg',
    props: [
      { href: '/assets/illustrations/environmental/crate-stack.svg', x: 504, y: 310, width: 88, height: 68 },
      { href: '/assets/illustrations/environmental/street-lamp.svg', x: 1028, y: 278, width: 54, height: 96 },
    ],
  },
  academy: {
    slug: 'academy',
    archetype: 'academy-cloisters',
    leftWingLabel: 'Course Library',
    rightWingLabel: 'Certification Hall',
    roofColor: '#C94D2B',
    windowGlowPrimary: '#FFD056',
    windowGlowSecondary: '#FAF8F2',
    conduitAccent: '#D9F04A',
    characterHref: '/assets/illustrations/characters/muthenroshi.svg',
    props: [
      { href: '/assets/illustrations/environmental/crown-banner.svg', x: 522, y: 230, width: 64, height: 112 },
      { href: '/assets/illustrations/environmental/street-lamp.svg', x: 1024, y: 280, width: 54, height: 96 },
    ],
  },
  'research-lab': {
    slug: 'research-lab',
    archetype: 'geodesic-labs',
    leftWingLabel: 'Hypothesis Lab',
    rightWingLabel: 'Prototype Dome',
    roofColor: '#2B3242',
    windowGlowPrimary: '#D9F04A',
    windowGlowSecondary: '#FAF8F2',
    conduitAccent: '#D9F04A',
    characterHref: '/assets/illustrations/characters/craft-bot.svg',
    props: [
      { href: '/assets/illustrations/environmental/gear-machine.svg', x: 508, y: 300, width: 74, height: 74 },
      { href: '/assets/illustrations/environmental/signal-light.svg', x: 1028, y: 274, width: 52, height: 96 },
    ],
  },
  network: {
    slug: 'network',
    archetype: 'orbital-dishes',
    leftWingLabel: 'Partner Relay',
    rightWingLabel: 'Outer Beacon',
    roofColor: '#FF6A24',
    windowGlowPrimary: '#D9F04A',
    windowGlowSecondary: '#FF9636',
    conduitAccent: '#FF6A24',
    characterHref: '/assets/illustrations/characters/rocksoul.svg',
    props: [
      { href: '/assets/illustrations/environmental/signal-light.svg', x: 516, y: 272, width: 52, height: 96 },
      { href: '/assets/illustrations/environmental/signal-light.svg', x: 1030, y: 272, width: 52, height: 96 },
    ],
  },
};

export function getWorldDioramaBlueprint(slug: WorldSlug): WorldDioramaBlueprint {
  return WORLD_DIORAMA_BLUEPRINTS[slug];
}
