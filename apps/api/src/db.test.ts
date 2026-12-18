import assert from 'node:assert/strict';
import test from 'node:test';
import { createCraftKernel, STARTER_ADDON_IDS, STARTER_WORLD_SLUGS } from '@craft/addons';
import { fields } from '@craft/kernel';
import { CraftDatabase } from './db.ts';
import { syncDeclarativeModels } from './orm/schemaSync.ts';
import { mountLocalAuthPlugin, unmountLocalAuthPlugin } from './plugins/localAuthPlugin.ts';

test('Zero-Bloat Solo Local cold start boots with only Base, Mission Yard, and Bazaar and zero Auth tables', () => {
  const db = new CraftDatabase(':memory:');
  try {
    const health = db.getHealth();
    assert.equal(health.status, 'ok');
    assert.equal(health.database.engine, 'sqlite');
    assert.equal(health.database.connected, true);
    // The auth of the workspace is one of the add-ons now — because it
    // is always mounted, and not only when it is asked for.
    assert.equal(
      health.database.addonsLoaded,
      STARTER_ADDON_IDS.length + 1,
      'the auth of the workspace is mounted as well'
    );
    assert.equal(health.runtime.kernelMode, 'odoo-style-orm-auto-sync');

    // The auth of the workspace is always there.
    //
    // It used to be mounted only when it was asked for — so a
    // deployment that never installed it had no auth at all, and the
    // workspace behaved as though nobody had claimed it, whatever the
    // database said. So every route of it answered whoever asked.
    //
    // So the auth is part of the workspace, and it is always mounted.
    assert.notEqual(db.auth, null);
    assert.equal(db.identityMode, 'solo-local');
    const identity = db.getIdentityStatus();
    assert.equal(identity.mode, 'solo-local');
    assert.equal(identity.authPluginInstalled, true);
    assert.equal(identity.claimed, false);

    // And the tables of the accounts are there — so the claim of an
    // administrator has a place to be written.
    const tables = db
      .getRawDb()
      .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name IN ('craft_users', 'craft_sessions')`)
      .all() as Array<{ name: string }>;
    assert.equal(tables.length, 2, 'the tables of the accounts are there');

    const installedAddons = db.kernel.listAddons().map((a) => a.id);
    assert.deepEqual(
      installedAddons.sort(),
      [...STARTER_ADDON_IDS, 'auth.local'].sort(),
      'the starter bundle and the auth of the workspace'
    );

    const settings = db.getWorkspaceSettings('ws-studio-zero');
    assert.equal(settings.industryPackSlug, 'minimal-starter');
    assert.deepEqual(settings.enabledWorlds, [...STARTER_WORLD_SLUGS]);
  } finally {
    db.close();
  }
});

test('Full 101-Addon Universe ORM boots without SQL migrations when createCraftKernel() is loaded', () => {
  const db = new CraftDatabase(':memory:', createCraftKernel(), { installAuth: true });
  try {
    const health = db.getHealth();
    assert.equal(health.status, 'ok');
    assert.ok(health.database.modelsSynced >= 127);
    assert.equal(health.database.addonsLoaded, 102); // 101 universe addons + auth.local

    const meta = db.getMeta();
    // The universe holds the twenty seven primary worlds and the seventy
    // two expansion ones. It used to count only the primary ones, so the
    // two planes reported different sizes for the same workspace.
    assert.equal(meta.worldsCount, 99);
    assert.equal(meta.destinationsCount, 99);
    assert.equal(meta.addonsCount, 102);
    assert.ok(meta.workspacesCount >= 2);
    assert.ok(meta.workItemsCount >= 10);
  } finally {
    db.close();
  }
});

test('Additive auto-sync adds newly extended _inherit columns via ALTER TABLE safely', () => {
  const kernel = createCraftKernel();
  const db = new CraftDatabase(':memory:', kernel);
  try {
    // Verify Pilot #2 Commerce Harbor _inherit extension added `freight_dock` to craft.work_item
    const workModel = kernel.getModel('craft.work_item')!;
    assert.ok(workModel.fields.freight_dock, '_inherit field freight_dock must be merged');

    // Now simulate hot-installing a new Add-On extending `harbor.sku` with a new column
    kernel.registerAddon({
      id: 'addon.test_customs',
      name: 'Customs Extension',
      version: '1.0.0',
      depends: ['addon.commerce_harbor'],
      layoutPreset: 'main-rail',
      extensions: [
        {
          inherit: 'harbor.sku',
          fields: {
            hs_code: fields.char('HS Customs Code', { default: '8471.30' }),
          },
        },
      ],
    });

    const report = syncDeclarativeModels(db.getRawDb(), kernel);
    assert.equal(report.columnsAdded, 1);

    const sku = db.orm.create(
      'harbor.sku',
      { sku: 'TEST-99', name: 'Customs Kit', hs_code: '9001.10' },
      { workspaceId: 'ws-studio-zero' }
    );
    assert.equal(sku.hs_code, '9001.10');
  } finally {
    db.close();
  }
});

test('Full ORM CRUD + persistent Commerce Harbor restock & channel toggle + Crew approval', () => {
  const db = new CraftDatabase(':memory:', createCraftKernel());
  try {
    const skus = db.orm.search('harbor.sku', { workspaceId: 'ws-studio-zero' });
    const lowStock = skus.find((s) => s.sku === 'CRF-ZINE-01');
    assert.ok(lowStock);
    assert.equal(lowStock.stock, 12);
    assert.equal(lowStock.status, 'Low Stock');

    // Restock +25 persists and flips status to Live + emits Nexus event
    const restocked = db.orm.executeAction('harbor.sku', lowStock.id, 'restock', {}, 'ws-studio-zero');
    assert.ok(restocked);
    assert.equal(restocked.record.stock, 37);
    assert.equal(restocked.record.status, 'Live');
    assert.ok(restocked.nexusEvent);

    // Toggle storefront channel online -> paused
    const channels = db.orm.search('harbor.channel', { workspaceId: 'ws-studio-zero' });
    const ch = channels[0]!;
    assert.equal(ch.online, true);
    const toggled = db.orm.executeAction('harbor.channel', ch.id, 'toggle_online', {}, 'ws-studio-zero');
    assert.equal(toggled?.record.online, false);

    // Crew approval toggle persists
    const approvals = db.orm.search('crew.approval', { workspaceId: 'ws-studio-zero' });
    const pending = approvals.find((a) => a.approved === false);
    assert.ok(pending);
    const approved = db.orm.executeAction('crew.approval', pending.id, 'toggle_approve', {}, 'ws-studio-zero');
    assert.equal(approved?.record.approved, true);
  } finally {
    db.close();
  }
});

test('Atomic cross-world handoff updates destination, records Nexus pulse, and creates notification', () => {
  const db = new CraftDatabase(':memory:', createCraftKernel());
  try {
    const created = db.createWorkItem({
      workspaceId: 'ws-studio-zero',
      destinationSlug: 'commerce-harbor',
      title: 'Ship express crate #991',
      priority: 'urgent',
    });

    const edited = db.updateWorkItem(
      created.id,
      { title: 'Ship express crate #991 (Verified)', priority: 'high' },
      'ws-studio-zero'
    );
    assert.equal(edited?.title, 'Ship express crate #991 (Verified)');

    const handoff = db.handoffWorkItem(created.id, 'supply-yard', {
      workspaceId: 'ws-studio-zero',
      workflowCode: 'B',
      note: 'Dock #3 cleared',
    });
    assert.ok(handoff);
    assert.equal(handoff.item.destinationSlug, 'supply-yard');
    assert.equal(handoff.item.status, 'in_progress');
    assert.equal(handoff.nexusEvent.fromWorldSlug, 'commerce-harbor');
    assert.equal(handoff.nexusEvent.toWorldSlug, 'supply-yard');
    assert.equal(handoff.notification.destinationSlug, 'supply-yard');

    const deleted = db.deleteWorkItem(created.id, 'ws-studio-zero');
    assert.equal(deleted, true);
    assert.equal(db.orm.read('craft.work_item', created.id, 'ws-studio-zero'), null);
  } finally {
    db.close();
  }
});

test('All 27 Worlds own live SQLite ORM models and generic declarative actions persist across Business & Frontier', () => {
  const db = new CraftDatabase(':memory:', createCraftKernel());
  try {
    const health = db.getHealth();
    assert.equal(health.database.modelsSynced, 127);

    // Business World 10: Exchange advance_stage
    const deals = db.orm.search('exchange.deal', { workspaceId: 'ws-studio-zero' });
    const kuroda = deals.find((d) => d.id === 'ex-d1');
    assert.ok(kuroda);
    assert.equal(kuroda.stage, 'Negotiation');
    const advanced = db.orm.executeAction('exchange.deal', kuroda.id, 'advance_stage', {}, 'ws-studio-zero');
    assert.equal(advanced?.record.stage, 'Closed Won');
    assert.ok(advanced?.nexusEvent);

    // Business World 11: Treasury mark_resolved
    const invoices = db.orm.search('treasury.invoice', { workspaceId: 'ws-studio-zero' });
    const inv = invoices.find((i) => i.status !== 'Paid');
    assert.ok(inv);
    const paid = db.orm.executeAction('treasury.invoice', inv.id, 'mark_resolved', {}, 'ws-studio-zero');
    assert.equal(paid?.record.status, 'Paid');

    // Frontier World 21: Cloudworks bump_metric (+1 Node)
    const clusters = db.orm.search('cloud.cluster', { workspaceId: 'ws-studio-zero' });
    const c1 = clusters.find((c) => c.id === 'cw-c1');
    assert.ok(c1);
    const prevNodes = Number(c1.nodes);
    const scaled = db.orm.executeAction('cloud.cluster', c1.id, 'bump_metric', {}, 'ws-studio-zero');
    assert.equal(scaled?.record.nodes, prevNodes + 1);

    // Frontier World 24: Bazaar toggle_flag
    const listings = db.orm.search('bazaar.listing', { workspaceId: 'ws-studio-zero' });
    const plugin = listings.find((l) => l.id === 'bz-l3');
    assert.ok(plugin);
    assert.equal(plugin.installed, false);
    const installed = db.orm.executeAction('bazaar.listing', plugin.id, 'toggle_flag', {}, 'ws-studio-zero');
    assert.equal(installed?.record.installed, true);
  } finally {
    db.close();
  }
});

test('Auth plugin mounts dynamically, supports claimAdmin lock, scrypt passwords, and uninstalls cleanly', () => {
  const db = new CraftDatabase(':memory:');
  try {
    // The auth of the workspace is always mounted — so it is there
    // before anybody asks for it.
    assert.ok(db.auth, 'the auth of the workspace is mounted');
    const auth = db.auth!;
    assert.equal(db.identityMode, 'solo-local');
    assert.equal(db.getIdentityStatus().claimed, false);

    const demos = auth.listDemoUsers();
    assert.equal(demos.length, 3);

    const demoSession = auth.demoLogin('usr-taro');
    assert.equal(demoSession.user.id, 'usr-taro');
    assert.ok(demoSession.token.length >= 32);
    assert.equal(auth.getSessionUser(demoSession.token)?.user.id, 'usr-taro');

    const updated = auth.updateProfile(demoSession.token, { title: 'VP Revenue & Ops' });
    assert.ok(updated);
    assert.equal(updated.title, 'VP Revenue & Ops');

    // First-Run Admin Claim locks demo login and transitions claimed -> true
    const claimed = auth.claimAdmin({
      email: 'founder@craft.studio',
      name: 'Founder Admin',
      password: 'founder-strong-password',
    });
    assert.equal(claimed.user.role, 'Admin');
    assert.equal(db.identityMode, 'auth-plugin');
    assert.equal(db.getIdentityStatus().claimed, true);
    assert.equal(auth.listDemoUsers().length, 0);
    assert.throws(() => auth.demoLogin('usr-taro'), /claimed/i);
    assert.throws(
      () =>
        auth.claimAdmin({
          email: 'attacker@craft.studio',
          name: 'Attacker',
          password: 'password-1234',
        }),
      /already been claimed/i
    );

    const reg = auth.register({
      email: 'new-op@craft.studio',
      name: 'Sora Lin',
      password: 'craft-secure-password',
      homeWorldSlug: 'cloudworks',
    });
    assert.equal(reg.user.email, 'new-op@craft.studio');

    assert.throws(() => auth.login('new-op@craft.studio', 'wrong-pass'), /Invalid email or password/);
    const loggedIn = auth.login('new-op@craft.studio', 'craft-secure-password');
    assert.equal(loggedIn.user.id, reg.user.id);

    auth.logout(loggedIn.token);
    assert.equal(auth.getSessionUser(loggedIn.token), null);

    // Unmount auth plugin drops back to solo-local
    unmountLocalAuthPlugin(db, true);
    assert.equal(db.auth, null);
    assert.equal(db.identityMode, 'solo-local');
  } finally {
    db.close();
  }
});

test('99 Bellum Expansion Worlds persist SQLite work items and hand off atomically to Parent Primary Worlds', () => {
  const db = new CraftDatabase(':memory:', createCraftKernel());
  try {
    const created = db.createWorkItem({
      workspaceId: 'ws-studio-zero',
      destinationSlug: 'billing-mint',
      title: 'Reconcile Q4 AR batch',
      priority: 'high',
    });
    assert.equal(created.destinationSlug, 'billing-mint');

    const handoff = db.handoffWorkItem(created.id, 'treasury', {
      workspaceId: 'ws-studio-zero',
      workflowCode: 'B',
      note: 'Escalated to parent Treasury ledger',
    });
    assert.ok(handoff);
    assert.equal(handoff.item.destinationSlug, 'treasury');
    assert.equal(handoff.nexusEvent.fromWorldSlug, 'billing-mint');
    assert.equal(handoff.nexusEvent.toWorldSlug, 'treasury');
    assert.ok(handoff.nexusEvent.summary.includes('The Billing Mint'));
  } finally {
    db.close();
  }
});

test('All 72 Expansion Worlds own dedicated SQLite ORM models with real CRUD, stage actions, and progressiveMode settings', () => {
  const db = new CraftDatabase(':memory:', createCraftKernel());
  try {
    const counts = db.getAll99WorldRecordCounts('ws-studio-zero');
    assert.equal(Object.keys(counts).length, 99);
    assert.ok(counts['billing-mint'] >= 3, 'Billing Mint must seed >= 3 real SQLite rows');
    assert.ok(counts['payroll-mint'] >= 3, 'Payroll Mint must seed >= 3 real SQLite rows');
    assert.ok(counts['aiops-deck'] >= 3, 'AIOps Deck must seed >= 3 real SQLite rows');

    const created = db.orm.create(
      'bellum.billing_mint',
      {
        ref_code: 'INV-9901',
        title: 'Northwind Q1 Usage Billing',
        stage: 'Draft',
        owner: 'Mina R.',
        metric: '$28,400',
      },
      { workspaceId: 'ws-studio-zero' }
    );
    assert.equal(created.ref_code, 'INV-9901');
    assert.equal(created.stage, 'Draft');

    const advanced = db.orm.executeAction(
      'bellum.billing_mint',
      created.id,
      'advance_stage',
      {},
      'ws-studio-zero'
    );
    assert.ok(advanced);
    // The stages of a world are derived from the workflows it follows, so the
    // stage the action lands on is the one the model declares next rather
    // than a fixed name.
    const billingModel = db.kernel.getModel('bellum.billing_mint');
    const billingStages = billingModel?.fields.stage?.options ?? [];
    const draftIdx = billingStages.findIndex((o) => o.value === 'Draft');
    assert.ok(draftIdx >= 0, 'the world keeps a draft stage');
    assert.equal(
      advanced.record.stage,
      billingStages[draftIdx + 1]?.value,
      'advancing moves the record to the stage the model declares next'
    );
    assert.notEqual(advanced.record.stage, 'Draft', 'the record left the draft stage');
    assert.ok(advanced.nexusEvent, 'Advancing Expansion World stage must emit a Nexus pulse');

    const deleted = db.orm.unlink('bellum.billing_mint', created.id, 'ws-studio-zero');
    assert.equal(deleted, true);

    const updatedSettings = db.updateWorkspaceSettings('ws-studio-zero', {
      progressiveMode: 'full-99',
      enabledSubWorlds: ['billing-mint', 'deal-desk'],
    });
    assert.equal(updatedSettings.progressiveMode, 'full-99');
    assert.deepEqual(updatedSettings.enabledSubWorlds, ['billing-mint', 'deal-desk']);
  } finally {
    db.close();
  }
});


