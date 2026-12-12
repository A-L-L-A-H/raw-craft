import { UNIVERSE_WORLDS } from '../../app/world/universeRegistry.ts';
import { fields, type AddonDefinition } from '../types.ts';

/**
 * Pilot #2: 14 Commerce Harbor Add-On
 * Demonstrates full plug-and-play capabilities:
 * - Own persistent SQLite models (`harbor.sku`, `harbor.channel`)
 * - Odoo-style `_inherit` extension adding freight dispatch metadata to `craft.work_item`
 * - 3 Wing-linked declarative views (`catalog`, `storefronts`, `fulfillment`)
 */
export const COMMERCE_HARBOR_ADDON: AddonDefinition = {
  id: 'addon.commerce_harbor',
  name: 'Commerce Harbor Operations',
  version: '2.5.0',
  worldSlug: 'commerce-harbor',
  continent: 'the-business',
  depends: ['craft.base', 'addon.mission_yard'],
  layoutPreset: 'main-rail',
  showWorldQueue: true,
  models: [
    {
      name: 'harbor.sku',
      tableName: 'harbor_skus',
      label: 'Product SKU',
      pluralLabel: 'Product Catalog & SKUs',
      workspaceScoped: true,
      recName: 'name',
      fields: {
        sku: fields.char('SKU Code', { required: true }),
        name: fields.char('Product Name', { required: true }),
        channel: fields.char('Channel', { default: 'Direct Web' }),
        price: fields.currency('Price', { default: '$99' }),
        stock: fields.integer('Stock', { default: 50 }),
        status: fields.selection('Status', [
          { value: 'Live', label: 'Live' },
          { value: 'Low Stock', label: 'Low Stock' },
          { value: 'Draft', label: 'Draft' },
        ]),
      },
      actions: [{ name: 'restock', label: '+25 Restock', variant: 'acid', emitsNexusEvent: true }],
    },
    {
      name: 'harbor.channel',
      tableName: 'harbor_channels',
      label: 'Storefront Channel',
      pluralLabel: 'Storefronts & POS',
      workspaceScoped: true,
      recName: 'name',
      fields: {
        name: fields.char('Channel Name', { required: true }),
        kind: fields.selection('Type', [
          { value: 'Web Storefront', label: 'Web Storefront' },
          { value: 'POS Terminal', label: 'POS Terminal' },
          { value: 'B2B Portal', label: 'B2B Portal' },
        ]),
        orders_today: fields.integer('Orders Today', { default: 0 }),
        revenue: fields.currency('Daily Revenue', { default: '$0' }),
        online: fields.boolean('Online', { default: true }),
      },
      actions: [{ name: 'toggle_online', label: 'Pause / Resume', variant: 'ink', emitsNexusEvent: true }],
    },
  ],
  extensions: [
    {
      inherit: 'craft.work_item',
      fields: {
        freight_dock: fields.char('Freight Dock', { default: '' }),
      },
      actions: [{ name: 'dispatch_freight', label: 'Dispatch → Supply Yard', variant: 'primary', emitsNexusEvent: true }],
    },
  ],
  views: [
    {
      id: 'harbor-catalog',
      wingId: 'catalog',
      title: 'Catalog & SKUs',
      subtitle: 'Live SQLite inventory with persistent +25 restock actions',
      type: 'list',
      model: 'harbor.sku',
      columns: ['sku', 'name', 'channel', 'price', 'stock', 'status'],
      rowActions: ['restock'],
      allowCreate: true,
      allowEdit: true,
      allowDelete: true,
    },
    {
      id: 'harbor-storefronts',
      wingId: 'storefronts',
      title: 'Storefronts & POS',
      subtitle: 'Toggle live storefront channels with instant SQLite persistence',
      type: 'cards',
      model: 'harbor.channel',
      columns: ['name', 'kind', 'orders_today', 'revenue', 'online'],
      rowActions: ['toggle_online'],
      allowCreate: true,
    },
  ],
  seeds: [
    {
      model: 'harbor.sku',
      workspaceId: 'ws-studio-zero',
      records: [
        { id: 'sku-01', sku: 'CRF-PRO-YR', name: 'CRAFT Pro Workspace Annual', channel: 'Direct Web', price: '$290', stock: 999, status: 'Live' },
        { id: 'sku-02', sku: 'CRF-ZINE-01', name: 'CRAFT Atlas Collector Zine Vol.1', channel: 'Waterfront POS', price: '$48', stock: 12, status: 'Low Stock' },
        { id: 'sku-03', sku: 'CRF-KIT-HW', name: 'Signal Tower Desk Hardware Kit', channel: 'B2B Partner', price: '$420', stock: 34, status: 'Live' },
        { id: 'sku-04', sku: 'CRF-ENT-SEAT', name: 'Enterprise 27-World License Pack', channel: 'B2B Partner', price: '$1,450', stock: 150, status: 'Live' },
      ],
    },
    {
      model: 'harbor.channel',
      workspaceId: 'ws-studio-zero',
      records: [
        { id: 'ch-01', name: 'craft.os Flagship Store', kind: 'Web Storefront', orders_today: 46, revenue: '$14,820', online: true },
        { id: 'ch-02', name: 'Dockside Studio POS #01', kind: 'POS Terminal', orders_today: 18, revenue: '$2,140', online: true },
        { id: 'ch-03', name: 'Wholesale Partner Portal', kind: 'B2B Portal', orders_today: 7, revenue: '$9,600', online: true },
      ],
    },
    {
      model: 'harbor.sku',
      workspaceId: 'ws-foundry-nine',
      records: [
        { id: 'sku-f1', sku: 'F9-BENCH-01', name: 'Foundry Hardware Starter Bundle', channel: 'Direct Web', price: '$380', stock: 14, status: 'Low Stock' },
        { id: 'sku-f2', sku: 'F9-CLI-PRO', name: 'Foundry CLI Team License', channel: 'Direct Web', price: '$199', stock: 400, status: 'Live' },
      ],
    },
    {
      model: 'harbor.channel',
      workspaceId: 'ws-foundry-nine',
      records: [
        { id: 'ch-f1', name: 'Foundry Nine Direct Shop', kind: 'Web Storefront', orders_today: 22, revenue: '$6,410', online: true },
      ],
    },
  ],
};

/**
 * Plug-and-play generator for all remaining Business (10–13, 15–18)
 * and Frontier (19–27) Worlds so every single World is a first-class Add-On.
 */
export function buildStandardWorldAddons(): AddonDefinition[] {
  const specializedSlugs = new Set<string>([
    'headquarters',
    'mission-yard',
    'garage',
    'crew-district',
    'workshop',
    'circuit-lab',
    'signal-tower',
    'archive',
    'portal-gate',
    'commerce-harbor',
  ]);

  return UNIVERSE_WORLDS.filter((w) => !specializedSlugs.has(w.slug)).map((world) => ({
    id: `addon.${world.slug.replace(/-/g, '_')}`,
    name: `${world.name} Module`,
    version: '2.5.0',
    worldSlug: world.slug,
    continent: world.continent,
    depends: ['craft.base', 'addon.mission_yard'],
    layoutPreset: 'main-rail',
    showWorldQueue: true,
    views: [
      {
        id: `${world.slug}-atlas`,
        title: `${world.name} Domain Charter`,
        subtitle: world.description,
        type: 'widget',
        widgetKey: 'world-domain-atlas',
      },
    ],
  }));
}
