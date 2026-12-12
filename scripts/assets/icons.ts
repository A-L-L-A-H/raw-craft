import type { SvgAssetSpec } from './branding';

interface DestinationIconDef {
  slug: string;
  number: string;
  name: string;
  osLabel: string;
  /** Clean geometric 24x24 paths using stroke="currentColor" */
  glyphPaths: string;
}

const DESTINATION_DEFS: DestinationIconDef[] = [
  {
    slug: 'headquarters',
    number: '01',
    name: 'The Headquarters',
    osLabel: 'Company OS',
    glyphPaths: `<path d="M3 20H21"/><path d="M5 20V13C5 9.2 8.1 6.5 12 6.5C15.9 6.5 19 9.2 19 13V20"/><path d="M9.5 20V15.5C9.5 14.1 10.6 13 12 13C13.4 13 14.5 14.1 14.5 15.5V20"/><path d="M12 6.5V3.5"/><path d="M9.5 4.2L14.5 3.2"/><path d="M6.2 11.2H17.8"/>`,
  },
  {
    slug: 'mission-yard',
    number: '02',
    name: 'The Mission Yard',
    osLabel: 'Work OS',
    glyphPaths: `<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/><path d="M12 2.5V6M12 18V21.5M2.5 12H6M18 12H21.5"/>`,
  },
  {
    slug: 'garage',
    number: '03',
    name: 'The Garage',
    osLabel: 'Engineering OS',
    glyphPaths: `<path d="M3 9.5L12 4L21 9.5"/><path d="M4.5 9.5V20H19.5V9.5"/><path d="M7.5 16.5H16.5V13.5L15 11.5H9L7.5 13.5V16.5Z"/><circle cx="9.5" cy="17.5" r="1.3"/><circle cx="14.5" cy="17.5" r="1.3"/>`,
  },
  {
    slug: 'crew-district',
    number: '04',
    name: 'The Crew District',
    osLabel: 'Agent OS',
    glyphPaths: `<rect x="4" y="6" width="16" height="11" rx="2"/><path d="M12 6V3.5"/><circle cx="12" cy="3" r="0.9" fill="currentColor" stroke="none"/><path d="M8.5 11.2H9.8M14.2 11.2H15.5"/><path d="M9.2 14.2C10.5 15.1 13.5 15.1 14.8 14.2"/><path d="M8 20L9.5 17M16 20L14.5 17"/>`,
  },
  {
    slug: 'workshop',
    number: '05',
    name: 'The Workshop',
    osLabel: 'Coding Studio',
    glyphPaths: `<rect x="3" y="5" width="18" height="13" rx="2"/><path d="M9 9.5L6.5 11.5L9 13.5"/><path d="M15 9.5L17.5 11.5L15 13.5"/><path d="M13 8.8L11 14.2"/><path d="M8 20.5H16"/>`,
  },
  {
    slug: 'circuit-lab',
    number: '06',
    name: 'The Circuit Lab',
    osLabel: 'Automation OS',
    glyphPaths: `<path d="M9.5 3.5H14.5"/><path d="M10.5 3.5V8.5L5.2 17.8C4.6 18.8 5.3 20 6.5 20H17.5C18.7 20 19.4 18.8 18.8 17.8L13.5 8.5V3.5"/><path d="M7.5 14.5H16.5"/><circle cx="10.5" cy="17" r="0.9" fill="currentColor" stroke="none"/><circle cx="14" cy="16.5" r="0.9" fill="currentColor" stroke="none"/>`,
  },
  {
    slug: 'signal-tower',
    number: '07',
    name: 'The Signal Tower',
    osLabel: 'AI Hub',
    glyphPaths: `<path d="M8 20L12 7L16 20"/><path d="M9.5 15.5H14.5"/><circle cx="12" cy="6.5" r="1.4" fill="currentColor" stroke="none"/><path d="M6.5 9.5C5 8 5 5 6.5 3.5"/><path d="M17.5 9.5C19 8 19 5 17.5 3.5"/><path d="M4 11.5C1.8 8.8 1.8 4.2 4 1.8"/><path d="M20 11.5C22.2 8.8 22.2 4.2 20 1.8"/>`,
  },
  {
    slug: 'archive',
    number: '08',
    name: 'The Archive',
    osLabel: 'Knowledge OS',
    glyphPaths: `<path d="M3.5 6.5C3.5 5.4 4.4 4.5 5.5 4.5H10C11.1 4.5 12 5.4 12 6.5V19.5C12 18.4 11.1 17.5 10 17.5H5.5C4.4 17.5 3.5 18.4 3.5 19.5V6.5Z"/><path d="M20.5 6.5C20.5 5.4 19.6 4.5 18.5 4.5H14C12.9 4.5 12 5.4 12 6.5V19.5C12 18.4 12.9 17.5 14 17.5H18.5C19.6 17.5 20.5 18.4 20.5 19.5V6.5Z"/><path d="M6.5 9H9.2M14.8 9H17.5M6.5 12.5H9.2M14.8 12.5H17.5"/>`,
  },
  {
    slug: 'portal-gate',
    number: '09',
    name: 'The Portal Gate',
    osLabel: 'Integration OS',
    glyphPaths: `<path d="M4.5 20V11.5C4.5 7.4 7.9 4 12 4C16.1 4 19.5 7.4 19.5 11.5V20"/><circle cx="12" cy="12" r="4.5"/><path d="M12 9.5C13.4 9.5 14.3 10.6 14 12C13.7 13.1 12.6 13.8 11.5 13.5C10.6 13.2 10.3 12.2 10.8 11.4"/><path d="M8.5 20H15.5"/>`,
  },
  // Continent II — The Business (Worlds 10–18)
  {
    slug: 'exchange',
    number: '10',
    name: 'The Exchange',
    osLabel: 'CRM & Sales OS',
    glyphPaths: `<path d="M4 18.5H20"/><path d="M5.5 15L9.5 10.5L13 13L18.5 6.5"/><path d="M14.5 6.5H18.5V10.5"/><circle cx="9.5" cy="10.5" r="1.1" fill="currentColor" stroke="none"/>`,
  },
  {
    slug: 'treasury',
    number: '11',
    name: 'The Treasury',
    osLabel: 'Finance OS',
    glyphPaths: `<rect x="4" y="4" width="16" height="16" rx="2.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 7.5V16.5M7.5 12H16.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>`,
  },
  {
    slug: 'people-commons',
    number: '12',
    name: 'The People Commons',
    osLabel: 'HR & Workforce OS',
    glyphPaths: `<circle cx="9" cy="8" r="2.8"/><circle cx="16.2" cy="9" r="2.2"/><path d="M3.8 19C4.2 15.8 6.4 14 9 14C11.6 14 13.8 15.8 14.2 19"/><path d="M14.5 14.6C16.8 14.6 19.2 16 19.8 19"/>`,
  },
  {
    slug: 'market-square',
    number: '13',
    name: 'The Market Square',
    osLabel: 'Marketing & Growth OS',
    glyphPaths: `<path d="M4 11.5L17.5 6V17.5L4 12.5V11.5Z"/><path d="M7.5 14L9 19H12L10.8 14.8"/><path d="M20 9.5C21 10.8 21 13.2 20 14.5"/>`,
  },
  {
    slug: 'commerce-harbor',
    number: '14',
    name: 'The Commerce Harbor',
    osLabel: 'Commerce OS',
    glyphPaths: `<path d="M3.5 9.5H20.5L19 5H5L3.5 9.5Z"/><path d="M5 9.5V16.5H19V9.5"/><path d="M10 16.5V12.5H14V16.5"/><path d="M3 19.5C5.5 18.2 7.5 20.5 10 19.5C12.5 18.2 14.5 20.5 17 19.5C18.8 18.6 20 19.2 21 19.6"/>`,
  },
  {
    slug: 'service-quarter',
    number: '15',
    name: 'The Service Quarter',
    osLabel: 'Customer Service OS',
    glyphPaths: `<path d="M4.5 13V11.5C4.5 7.4 7.9 4 12 4C16.1 4 19.5 7.4 19.5 11.5V13"/><rect x="3.5" y="12.5" width="3.5" height="5" rx="1.2"/><rect x="17" y="12.5" width="3.5" height="5" rx="1.2"/><path d="M18 17.5C17.5 19.2 15.5 20 12.5 20"/>`,
  },
  {
    slug: 'supply-yard',
    number: '16',
    name: 'The Supply Yard',
    osLabel: 'Supply Chain OS',
    glyphPaths: `<path d="M4 6H20"/><path d="M6 6V19M18 6V19"/><path d="M12 6V10"/><rect x="8" y="11.5" width="8" height="6.5" rx="1"/><path d="M10.5 11.5V18M13.5 11.5V18"/>`,
  },
  {
    slug: 'product-foundry',
    number: '17',
    name: 'The Product Foundry',
    osLabel: 'Product OS',
    glyphPaths: `<polygon points="12,3.5 20,8 12,12.5 4,8"/><path d="M4 8V16L12 20.5L20 16V8"/><path d="M12 12.5V20.5"/>`,
  },
  {
    slug: 'town-square',
    number: '18',
    name: 'The Town Square',
    osLabel: 'Communication OS',
    glyphPaths: `<path d="M4.5 6.5H16.5C17.6 6.5 18.5 7.4 18.5 8.5V14.5C18.5 15.6 17.6 16.5 16.5 16.5H9.5L5.5 19.5V16.5H4.5C3.4 16.5 2.5 15.6 2.5 14.5V8.5C2.5 7.4 3.4 6.5 4.5 6.5Z"/><path d="M7.5 10.5H13.5M7.5 13.2H11.5"/>`,
  },
  // Continent III — The Frontier (Worlds 19–27)
  {
    slug: 'observatory',
    number: '19',
    name: 'The Observatory',
    osLabel: 'Data & Intelligence OS',
    glyphPaths: `<path d="M5 19.5H19"/><path d="M6.5 19.5V14C6.5 10.7 9 8 12 8C15 8 17.5 10.7 17.5 14V19.5"/><path d="M14 9.5L19.5 4.5"/><path d="M6.5 14.5H17.5"/>`,
  },
  {
    slug: 'guardian-citadel',
    number: '20',
    name: 'The Guardian Citadel',
    osLabel: 'Security & Governance OS',
    glyphPaths: `<path d="M12 3.5L19 6.5V12C19 16.2 16 19.2 12 20.5C8 19.2 5 16.2 5 12V6.5L12 3.5Z"/><path d="M9 12L11 14L15.2 9.8"/>`,
  },
  {
    slug: 'cloudworks',
    number: '21',
    name: 'The Cloudworks',
    osLabel: 'Cloud & Infrastructure OS',
    glyphPaths: `<rect x="4" y="4.5" width="16" height="4.5" rx="1.2"/><rect x="4" y="10" width="16" height="4.5" rx="1.2"/><rect x="4" y="15.5" width="16" height="4.5" rx="1.2"/><circle cx="7" cy="6.8" r="0.8" fill="currentColor" stroke="none"/><circle cx="7" cy="12.2" r="0.8" fill="currentColor" stroke="none"/><circle cx="7" cy="17.8" r="0.8" fill="currentColor" stroke="none"/>`,
  },
  {
    slug: 'operations-plant',
    number: '22',
    name: 'The Operations Plant',
    osLabel: 'Physical Operations OS',
    glyphPaths: `<path d="M3.5 19.5V11L9 13.5V10L14.5 13.5V7.5H20.5V19.5H3.5Z"/><path d="M16.5 4.5H19.5V7.5H16.5Z"/><path d="M8 16.5H10.5M13.5 16.5H16"/>`,
  },
  {
    slug: 'legal-hall',
    number: '23',
    name: 'The Legal Hall',
    osLabel: 'Legal & Contract OS',
    glyphPaths: `<path d="M4 9L12 4.5L20 9H4Z"/><path d="M6.5 9V17.5M10 9V17.5M14 9V17.5M17.5 9V17.5"/><path d="M3.5 17.5H20.5M3 20H21"/>`,
  },
  {
    slug: 'bazaar',
    number: '24',
    name: 'The Bazaar',
    osLabel: 'Marketplace & Extensions OS',
    glyphPaths: `<rect x="4" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2"/><path d="M16.8 13.5V20M13.5 16.8H20"/>`,
  },
  {
    slug: 'academy',
    number: '25',
    name: 'The Academy',
    osLabel: 'Learning & Enablement OS',
    glyphPaths: `<polygon points="12,4.5 21,9 12,13.5 3,9"/><path d="M6.5 11V16.2C6.5 17.8 9 19 12 19C15 19 17.5 17.8 17.5 16.2V11"/><path d="M20.5 9.5V15.5"/>`,
  },
  {
    slug: 'research-lab',
    number: '26',
    name: 'The Research Lab',
    osLabel: 'Research & Development OS',
    glyphPaths: `<circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/><ellipse cx="12" cy="12" rx="8.5" ry="3.8" transform="rotate(35 12 12)"/><ellipse cx="12" cy="12" rx="8.5" ry="3.8" transform="rotate(-35 12 12)"/>`,
  },
  {
    slug: 'network',
    number: '27',
    name: 'The Network',
    osLabel: 'External Ecosystem OS',
    glyphPaths: `<circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="3.8" ry="8"/><path d="M4.2 12H19.8"/><path d="M6 7.5H18M6 16.5H18"/>`,
  },
];

interface CoreIconDef {
  category:
    | 'navigation'
    | 'company'
    | 'work'
    | 'build'
    | 'agents'
    | 'automation'
    | 'ai'
    | 'knowledge'
    | 'administration'
    | 'controls';
  slug: string;
  name: string;
  paths: string;
}

const CORE_ICON_DEFS: CoreIconDef[] = [
  // Navigation (8)
  { category: 'navigation', slug: 'world', name: 'World', paths: `<circle cx="12" cy="12" r="9"/><path d="M3.5 12H20.5"/><path d="M12 3C14.8 5.5 15.8 8.6 15.8 12C15.8 15.4 14.8 18.5 12 21C9.2 18.5 8.2 15.4 8.2 12C8.2 8.6 9.2 5.5 12 3Z"/>` },
  { category: 'navigation', slug: 'atlas', name: 'Atlas', paths: `<path d="M3.5 6L9 4L15 6.5L20.5 4.5V18L15 20L9 17.5L3.5 19.5V6Z"/><path d="M9 4V17.5M15 6.5V20"/>` },
  { category: 'navigation', slug: 'back', name: 'Back', paths: `<path d="M19 12H5"/><path d="M11 6L5 12L11 18"/>` },
  { category: 'navigation', slug: 'forward', name: 'Forward', paths: `<path d="M5 12H19"/><path d="M13 6L19 12L13 18"/>` },
  { category: 'navigation', slug: 'search', name: 'Search', paths: `<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20.5 20.5"/>` },
  { category: 'navigation', slug: 'command', name: 'Command', paths: `<path d="M9 9V6.5C9 5.1 7.9 4 6.5 4C5.1 4 4 5.1 4 6.5C4 7.9 5.1 9 6.5 9H17.5C18.9 9 20 7.9 20 6.5C20 5.1 18.9 4 17.5 4C16.1 4 15 5.1 15 6.5V17.5C15 18.9 16.1 20 17.5 20C18.9 20 20 18.9 20 17.5C20 16.1 18.9 15 17.5 15H6.5C5.1 15 4 16.1 4 17.5C4 18.9 5.1 20 6.5 20C7.9 20 9 18.9 9 17.5V9Z"/>` },
  { category: 'navigation', slug: 'home', name: 'Home', paths: `<path d="M3.5 10.5L12 3.5L20.5 10.5"/><path d="M5.5 9.5V20H18.5V9.5"/><path d="M10 20V14H14V20"/>` },
  { category: 'navigation', slug: 'workspace', name: 'Workspace', paths: `<path d="M12 3.5L20.5 8L12 12.5L3.5 8L12 3.5Z"/><path d="M3.5 12.2L12 16.7L20.5 12.2"/><path d="M3.5 16.2L12 20.7L20.5 16.2"/>` },

  // Company (5)
  { category: 'company', slug: 'organization', name: 'Organization', paths: `<rect x="9" y="3.5" width="6" height="4.5" rx="1"/><rect x="3" y="16" width="5.5" height="4.5" rx="1"/><rect x="15.5" y="16" width="5.5" height="4.5" rx="1"/><path d="M12 8V12.5M5.8 16V12.5H18.2V16"/>` },
  { category: 'company', slug: 'people', name: 'People', paths: `<circle cx="9.5" cy="8" r="3.2"/><path d="M3.5 19.5C3.5 16.2 6.2 14 9.5 14C12.8 14 15.5 16.2 15.5 19.5"/><circle cx="16.5" cy="9.2" r="2.4"/><path d="M16.5 14.5C18.8 14.5 20.5 16.2 20.5 19.5"/>` },
  { category: 'company', slug: 'team', name: 'Team', paths: `<circle cx="12" cy="7.5" r="2.8"/><circle cx="6" cy="9.5" r="2.2"/><circle cx="18" cy="9.5" r="2.2"/><path d="M7.5 19.5C7.5 16.5 9.5 14.5 12 14.5C14.5 14.5 16.5 16.5 16.5 19.5"/><path d="M3 19.5C3 17.2 4.3 15.8 6.2 15.5"/><path d="M21 19.5C21 17.2 19.7 15.8 17.8 15.5"/>` },
  { category: 'company', slug: 'budget', name: 'Budget', paths: `<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M3.5 9.5H20.5"/><circle cx="12" cy="14" r="2"/><path d="M7 14H7.5M16.5 14H17"/>` },
  { category: 'company', slug: 'goals', name: 'Goals', paths: `<path d="M6 20.5V4"/><path d="M6 4.5H18.5L15.8 9L18.5 13.5H6"/>` },

  // Work (6)
  { category: 'work', slug: 'project', name: 'Project', paths: `<path d="M3.5 6.5C3.5 5.4 4.4 4.5 5.5 4.5H10L12 7H18.5C19.6 7 20.5 7.9 20.5 9V17.5C20.5 18.6 19.6 19.5 18.5 19.5H5.5C4.4 19.5 3.5 18.6 3.5 17.5V6.5Z"/>` },
  { category: 'work', slug: 'task', name: 'Task', paths: `<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8.2 12.2L10.8 14.8L16 9.2"/>` },
  { category: 'work', slug: 'issue', name: 'Issue', paths: `<circle cx="12" cy="12" r="8.5"/><path d="M12 8V12.8"/><circle cx="12" cy="16" r="1" fill="currentColor" stroke="none"/>` },
  { category: 'work', slug: 'calendar', name: 'Calendar', paths: `<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.8H20.5M8 3.2V6.8M16 3.2V6.8"/><path d="M8 14H10M14 14H16M8 17.2H10"/>` },
  { category: 'work', slug: 'roadmap', name: 'Roadmap', paths: `<path d="M4 6.5H14M8 12H20M4 17.5H16"/><circle cx="14" cy="6.5" r="1.5"/><circle cx="8" cy="12" r="1.5"/><circle cx="16" cy="17.5" r="1.5"/>` },
  { category: 'work', slug: 'cycle', name: 'Cycle', paths: `<path d="M19 10A7.5 7.5 0 0 0 6.2 6.8"/><path d="M5 14A7.5 7.5 0 0 0 17.8 17.2"/><path d="M16 10H19.5V6.5"/><path d="M8 14H4.5V17.5"/>` },

  // Build (7)
  { category: 'build', slug: 'repository', name: 'Repository', paths: `<path d="M5 4.5H18.5V19.5H6.5C5.7 19.5 5 18.8 5 18V4.5Z"/><path d="M5 16H18.5M9 4.5V16"/>` },
  { category: 'build', slug: 'branch', name: 'Branch', paths: `<circle cx="7" cy="6" r="2.2"/><circle cx="7" cy="18" r="2.2"/><circle cx="17" cy="8.5" r="2.2"/><path d="M7 8.2V15.8"/><path d="M17 10.7C17 14 13.5 14.5 7 14.5"/>` },
  { category: 'build', slug: 'pull-request', name: 'Pull Request', paths: `<circle cx="6.5" cy="6" r="2"/><circle cx="6.5" cy="18" r="2"/><circle cx="17.5" cy="18" r="2"/><path d="M6.5 8V16M17.5 16V9C17.5 7.2 16.2 6 14.5 6H12.5"/><path d="M14.2 4L12 6L14.2 8"/>` },
  { category: 'build', slug: 'terminal', name: 'Terminal', paths: `<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M7.5 9.5L10.5 12L7.5 14.5"/><path d="M12.5 14.5H16.5"/>` },
  { category: 'build', slug: 'code', name: 'Code', paths: `<path d="M8.5 7.5L4 12L8.5 16.5"/><path d="M15.5 7.5L20 12L15.5 16.5"/><path d="M13.5 5.5L10.5 18.5"/>` },
  { category: 'build', slug: 'build', name: 'Build', paths: `<path d="M14.5 5.5L18.5 9.5L9.5 18.5L5.5 14.5L14.5 5.5Z"/><path d="M5.5 14.5L4 20L9.5 18.5"/><path d="M12 8L16 12"/>` },
  { category: 'build', slug: 'release', name: 'Release', paths: `<path d="M12 3.5C15.8 5.2 17.5 9 17.5 13L12 16.5L6.5 13C6.5 9 8.2 5.2 12 3.5Z"/><circle cx="12" cy="10" r="1.5"/><path d="M6.5 13L4 16L7.5 16.5M17.5 13L20 16L16.5 16.5M12 16.5V20.5"/>` },

  // Agents (6)
  { category: 'agents', slug: 'agent', name: 'Agent', paths: `<rect x="5" y="7" width="14" height="11" rx="2"/><path d="M12 7V4"/><circle cx="12" cy="3.5" r="0.9" fill="currentColor" stroke="none"/><circle cx="9.2" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="14.8" cy="12" r="1" fill="currentColor" stroke="none"/><path d="M9.5 15H14.5"/>` },
  { category: 'agents', slug: 'crew', name: 'Crew', paths: `<rect x="3.5" y="7.5" width="9" height="8" rx="1.5"/><rect x="11.5" y="10.5" width="9" height="8" rx="1.5"/><path d="M8 7.5V5M16 10.5V8"/>` },
  { category: 'agents', slug: 'assignment', name: 'Assignment', paths: `<rect x="5" y="4.5" width="14" height="16" rx="1.5"/><path d="M9 4.5V3.5H15V4.5"/><path d="M8.5 10.5H15.5M8.5 14.5H13"/>` },
  { category: 'agents', slug: 'run', name: 'Run', paths: `<circle cx="12" cy="12" r="8.5"/><path d="M10 8.5L16 12L10 15.5V8.5Z"/>` },
  { category: 'agents', slug: 'approval', name: 'Approval', paths: `<path d="M12 3.5L19 6.5V12C19 16.2 16 19.2 12 20.5C8 19.2 5 16.2 5 12V6.5L12 3.5Z"/><path d="M8.8 12.2L11 14.4L15.4 9.8"/>` },
  { category: 'agents', slug: 'schedule', name: 'Schedule', paths: `<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12.2L15.2 14"/>` },

  // Automation (5)
  { category: 'automation', slug: 'workflow', name: 'Workflow', paths: `<rect x="3.5" y="4" width="6" height="5" rx="1"/><rect x="14.5" y="4" width="6" height="5" rx="1"/><rect x="9" y="15" width="6" height="5" rx="1"/><path d="M9.5 6.5H14.5M12 9V15"/>` },
  { category: 'automation', slug: 'trigger', name: 'Trigger', paths: `<path d="M13.5 3L5.5 13H12L10.5 21L18.5 11H12L13.5 3Z"/>` },
  { category: 'automation', slug: 'action', name: 'Action', paths: `<path d="M4.5 12H16.5"/><path d="M12.5 7.5L17 12L12.5 16.5"/><path d="M19.5 6.5V17.5"/>` },
  { category: 'automation', slug: 'connection', name: 'Connection', paths: `<path d="M9.5 14.5L14.5 9.5"/><path d="M11 7.5L13 5.5C14.7 3.8 17.3 3.8 19 5.5C20.7 7.2 20.7 9.8 19 11.5L17 13.5"/><path d="M13 16.5L11 18.5C9.3 20.2 6.7 20.2 5 18.5C3.3 16.8 3.3 14.2 5 12.5L7 10.5"/>` },
  { category: 'automation', slug: 'execution', name: 'Execution', paths: `<path d="M4 12H7.5L10 6.5L14 17.5L16.5 12H20"/>` },

  // AI (5)
  { category: 'ai', slug: 'provider', name: 'Provider', paths: `<path d="M6.5 18H18C19.9 18 21 16.6 21 14.8C21 13.1 19.7 11.8 18 11.6C17.5 8.5 14.9 6.2 11.8 6.2C8.6 6.2 6 8.6 5.6 11.7C4 12.1 3 13.4 3 15C3 16.7 4.4 18 6.5 18Z"/>` },
  { category: 'ai', slug: 'model', name: 'Model', paths: `<path d="M12 3.5L19.5 7.8V16.2L12 20.5L4.5 16.2V7.8L12 3.5Z"/><path d="M12 12L19.5 7.8M12 12L4.5 7.8M12 12V20.5"/>` },
  { category: 'ai', slug: 'routing', name: 'Routing', paths: `<circle cx="5.5" cy="6.5" r="2"/><circle cx="18.5" cy="6.5" r="2"/><circle cx="18.5" cy="17.5" r="2"/><path d="M7.5 6.5H16.5"/><path d="M7.5 7.8C11.5 10 12.5 15.5 16.5 17"/>` },
  { category: 'ai', slug: 'token-usage', name: 'Token Usage', paths: `<path d="M4.5 19.5V12.5M9.5 19.5V8.5M14.5 19.5V11M19.5 19.5V5.5"/>` },
  { category: 'ai', slug: 'api', name: 'API', paths: `<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M9.5 3.5V7M14.5 3.5V7M9.5 17V20.5M14.5 17V20.5M3.5 9.5H7M3.5 14.5H7M17 9.5H20.5M17 14.5H20.5"/>` },

  // Knowledge (5)
  { category: 'knowledge', slug: 'document', name: 'Document', paths: `<path d="M6 3.5H14L18.5 8V20.5H6V3.5Z"/><path d="M14 3.5V8H18.5"/><path d="M9 12H15.5M9 15.8H14"/>` },
  { category: 'knowledge', slug: 'wiki', name: 'Wiki', paths: `<path d="M4 5.5H10.5C11.3 5.5 12 6.2 12 7V19C12 18.2 11.3 17.5 10.5 17.5H4V5.5Z"/><path d="M20 5.5H13.5C12.7 5.5 12 6.2 12 7V19C12 18.2 12.7 17.5 13.5 17.5H20V5.5Z"/>` },
  { category: 'knowledge', slug: 'archive', name: 'Archive', paths: `<rect x="3.5" y="4.5" width="17" height="4.5" rx="1"/><path d="M5 9V19.5H19V9"/><path d="M9.5 13.2H14.5"/>` },
  { category: 'knowledge', slug: 'memory', name: 'Memory', paths: `<ellipse cx="12" cy="6.5" rx="7.5" ry="3"/><path d="M4.5 6.5V12C4.5 13.7 7.9 15 12 15C16.1 15 19.5 13.7 19.5 12V6.5"/><path d="M4.5 12V17.5C4.5 19.2 7.9 20.5 12 20.5C16.1 20.5 19.5 19.2 19.5 17.5V12"/>` },
  { category: 'knowledge', slug: 'skills', name: 'Skills', paths: `<path d="M12 3.5L14.3 8.8L20 9.4L15.7 13.2L17 19L12 16L7 19L8.3 13.2L4 9.4L9.7 8.8L12 3.5Z"/>` },

  // Administration (5)
  { category: 'administration', slug: 'settings', name: 'Settings', paths: `<circle cx="12" cy="12" r="3.2"/><path d="M12 3.5V6M12 18V20.5M3.5 12H6M18 12H20.5M6 6L7.8 7.8M16.2 16.2L18 18M18 6L16.2 7.8M7.8 16.2L6 18"/>` },
  { category: 'administration', slug: 'security', name: 'Security', paths: `<rect x="5" y="10.5" width="14" height="9.5" rx="1.8"/><path d="M8 10.5V7.5C8 5.3 9.8 3.5 12 3.5C14.2 3.5 16 5.3 16 7.5V10.5"/><circle cx="12" cy="15.2" r="1.2" fill="currentColor" stroke="none"/>` },
  { category: 'administration', slug: 'permissions', name: 'Permissions', paths: `<circle cx="8.5" cy="12" r="4"/><path d="M12.5 12H20.5M17.5 12V15.5M20 12V14.5"/>` },
  { category: 'administration', slug: 'integration', name: 'Integration', paths: `<path d="M8.5 4.5V9.5M15.5 4.5V9.5"/><path d="M6 9.5H18V12.5C18 15.5 15.3 17.5 12 17.5C8.7 17.5 6 15.5 6 12.5V9.5Z"/><path d="M12 17.5V20.5"/>` },
  { category: 'administration', slug: 'webhook', name: 'Webhook', paths: `<circle cx="12" cy="6" r="2.2"/><circle cx="6.5" cy="17" r="2.2"/><circle cx="17.5" cy="17" r="2.2"/><path d="M10.5 7.8L7.5 14.8M13.5 7.8L16.5 14.8M8.8 17H15.2"/>` },

  // Common Controls (12)
  { category: 'controls', slug: 'plus', name: 'Plus', paths: `<path d="M12 5V19M5 12H19"/>` },
  { category: 'controls', slug: 'close', name: 'Close', paths: `<path d="M6 6L18 18M18 6L6 18"/>` },
  { category: 'controls', slug: 'edit', name: 'Edit', paths: `<path d="M15.5 4.5L19.5 8.5L9 19H5V15L15.5 4.5Z"/><path d="M13.2 6.8L17.2 10.8"/>` },
  { category: 'controls', slug: 'delete', name: 'Delete', paths: `<path d="M4.5 7H19.5"/><path d="M9 7V4.5H15V7"/><path d="M6.8 7L7.8 19.5H16.2L17.2 7"/><path d="M10.2 11V16M13.8 11V16"/>` },
  { category: 'controls', slug: 'check', name: 'Check', paths: `<path d="M4.5 12.5L9.5 17.5L19.5 6.5"/>` },
  { category: 'controls', slug: 'warning', name: 'Warning', paths: `<path d="M12 4L20.5 19H3.5L12 4Z"/><path d="M12 9.5V13.8"/><circle cx="12" cy="16.5" r="0.9" fill="currentColor" stroke="none"/>` },
  { category: 'controls', slug: 'info', name: 'Information', paths: `<circle cx="12" cy="12" r="8.5"/><path d="M12 11V16.2"/><circle cx="12" cy="7.8" r="0.9" fill="currentColor" stroke="none"/>` },
  { category: 'controls', slug: 'notification', name: 'Notification', paths: `<path d="M6.5 15.5V10.5C6.5 7.4 8.9 5 12 5C15.1 5 17.5 7.4 17.5 10.5V15.5L19.5 17.5H4.5L6.5 15.5Z"/><path d="M10 19.5C10.5 20.4 11.2 20.8 12 20.8C12.8 20.8 13.5 20.4 14 19.5"/>` },
  { category: 'controls', slug: 'filter', name: 'Filter', paths: `<path d="M4 5.5H20L14 12.5V18.5L10 16.5V12.5L4 5.5Z"/>` },
  { category: 'controls', slug: 'sort', name: 'Sort', paths: `<path d="M8 5V19M5 8L8 5L11 8"/><path d="M16 19V5M13 16L16 19L19 16"/>` },
  { category: 'controls', slug: 'more', name: 'More', paths: `<circle cx="5.5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.5" fill="currentColor" stroke="none"/>` },
  { category: 'controls', slug: 'external-link', name: 'External Link', paths: `<path d="M14 4.5H19.5V10"/><path d="M10.5 13.5L19.5 4.5"/><path d="M17.5 13.5V18.5C17.5 19.1 17.1 19.5 16.5 19.5H5.5C4.9 19.5 4.5 19.1 4.5 18.5V7.5C4.5 6.9 4.9 6.5 5.5 6.5H10.5"/>` },
];

export function buildIconAssets(): SvgAssetSpec[] {
  const assets: SvgAssetSpec[] = [];

  for (const dest of DESTINATION_DEFS) {
    const safeOsLabel = dest.osLabel.replace(/&/g, '&amp;');
    // 1. Primary Destination Icon (Signature Orange Tile + Graphite Ink Outline + Warm White Glyph)
    assets.push({
      id: `icon-dest-${dest.slug}-primary`,
      name: `${dest.number} ${dest.name} Primary Icon`,
      category: 'icons-destinations',
      srcRelPath: `src/assets/icons/destinations/${dest.slug}.svg`,
      publicSvgRelPath: `public/assets/icons/destinations/${dest.slug}.svg`,
      publicPngRelPath: `public/assets/icons/destinations/${dest.slug}.png`,
      pngWidth: 256,
      pngHeight: 256,
      viewBox: '0 0 32 32',
      intendedUse: `Primary destination badge icon for ${dest.name} (${dest.osLabel})`,
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none">
  <title>${dest.number} ${dest.name} Icon</title>
  <desc>CRAFT primary destination icon for ${dest.name} (${safeOsLabel}).</desc>
  <rect x="2" y="2" width="28" height="28" rx="6" fill="#FF6A24" stroke="#17191E" stroke-width="2.2"/>
  <g transform="translate(4, 4)" color="#17191E" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round">
    ${dest.glyphPaths}
  </g>
</svg>`,
    });

    // 2. Active-State Destination Icon (Graphite Ink Tile + Acid Yellow Highlight)
    assets.push({
      id: `icon-dest-${dest.slug}-active`,
      name: `${dest.number} ${dest.name} Active Icon`,
      category: 'icons-destinations',
      srcRelPath: `src/assets/icons/destinations/${dest.slug}-active.svg`,
      viewBox: '0 0 32 32',
      intendedUse: `Active/focused destination icon state for ${dest.name}`,
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none">
  <title>${dest.number} ${dest.name} Active Icon</title>
  <desc>High-visibility Acid Yellow active destination icon for ${dest.name}.</desc>
  <rect x="2" y="2" width="28" height="28" rx="6" fill="#17191E" stroke="#D9F04A" stroke-width="2.2"/>
  <g transform="translate(4, 4)" color="#D9F04A" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round">
    ${dest.glyphPaths}
  </g>
</svg>`,
    });

    // 3. Compact & Monochrome currentColor Icon (24x24)
    assets.push({
      id: `icon-dest-${dest.slug}-mono`,
      name: `${dest.number} ${dest.name} Monochrome Icon`,
      category: 'icons-destinations',
      srcRelPath: `src/assets/icons/destinations/${dest.slug}-mono.svg`,
      viewBox: '0 0 24 24',
      intendedUse: `Compact monochrome currentColor destination icon for ${dest.name} on light or dark backgrounds`,
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">
  <title>${dest.number} ${dest.name} Monochrome Icon</title>
  <desc>Monochrome 24x24 destination glyph for ${dest.name}.</desc>
  ${dest.glyphPaths}
</svg>`,
    });
  }

  for (const icon of CORE_ICON_DEFS) {
    assets.push({
      id: `icon-${icon.category}-${icon.slug}`,
      name: `${icon.name} Icon`,
      category: `icons-${icon.category}`,
      srcRelPath: `src/assets/icons/${icon.category}/${icon.slug}.svg`,
      publicSvgRelPath: `public/assets/icons/${icon.category}/${icon.slug}.svg`,
      viewBox: '0 0 24 24',
      intendedUse: `Core ${icon.category} interface icon (${icon.name})`,
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">
  <title>CRAFT ${icon.name} Icon</title>
  <desc>CRAFT core ${icon.category} icon for ${icon.name}.</desc>
  ${icon.paths}
</svg>`,
    });
  }

  return assets;
}

export { DESTINATION_DEFS, CORE_ICON_DEFS };
