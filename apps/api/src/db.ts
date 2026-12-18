import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  BELLUM_EXPANSION_WORLDS,
  CONTINENTS,
  getExpansionWorldBySlug,
  isValid99WorldSlug,
  getIndustryPackBySlug,
  isValidWorldSlug,
  NEXUS_CAPABILITIES,
  UNIVERSE_WORLDS,
  assertSafeIdentifier,
  type AddonDefinition,
  type AddonKernelRegistry,
  type CraftWasmPluginKind,
  type HealthStatus,
  type InstalledPluginRecord,
  type InstalledPluginSource,
  type MetaInfo,
  type NexusEventRecord,
  type NotificationRecord,
  type OrmRecord,
  type WorkItemRecord,
  type WorkspaceRecord,
  type WorkspaceSettingsRecord,
} from '@craft/kernel';
import {
  createMinimalCraftKernel,
  getCatalogAddonById,
  STARTER_ADDON_IDS,
  STARTER_WORLD_SLUGS,
} from '@craft/addons';
import { SCHEMA_VERSION_CONTRACT } from '@craft/contracts';
import { CraftAuthService } from './authService.ts';
import type { IdentityMode, IdentityProvider, IdentityStatus } from './identityProvider.ts';
import { LOCAL_AUTH_ADDON_MANIFEST } from './plugins/localAuthPlugin.ts';
import { getMarketplaceArtifact } from './plugins/marketplaceCatalog.ts';
import { CraftOrmEngine } from './orm/ormEngine.ts';
import { syncDeclarativeModels, type SyncReport } from './orm/schemaSync.ts';
import { migrateSchema, type MigrationReport } from './dbMigrations.ts';

export type {
  HealthStatus,
  MetaInfo,
  NexusEventRecord,
  NotificationRecord,
  WorkItemRecord,
  WorkspaceRecord,
  WorkspaceSettingsRecord,
};

export interface CraftDatabaseOptions {
  installAuth?: boolean;
  seedDemoOperators?: boolean;
  /**
   * Additional marketplace add-on ids to seed and mount on cold start.
   *
   * The zero-bloat solo-local default installs only the starter bundle
   * (`craft.base`, `addon.mission_yard`, `addon.bazaar`). Optional server
   * companions such as `addon.signal_tower` and `addon.observatory` stay
   * opt-in; CI and contract tests can request them here so the full API
   * surface is mounted without an HTTP bootstrap round-trip.
   */
  installPlugins?: readonly string[];
}

interface RawInstalledPluginRow {
  id: string;
  name: string;
  version: string;
  kind: string;
  world_slug: string | null;
  enabled: number;
  core_protected: number;
  sha256: string;
  size_bytes: number;
  manifest_json: string | null;
  /** The bytes of a module somebody uploaded. */
  wasm_blob: Uint8Array | null;
  /** Where the plugin came from: the catalogue or an upload. */
  source: string;
  installed_at: string;
}

export class CraftDatabase {
  public readonly orm: CraftOrmEngine;
  public auth: CraftAuthService | null = null;
  private identityProvider: IdentityProvider | null = null;
  public readonly kernel: AddonKernelRegistry;
  private db: DatabaseSync;
  private dbPath: string;
  /** The address the database was opened at. */
  private openedPath: string;
  private startedAt: number;
  private syncReport: SyncReport;
  /** What the migrations did when the database was opened. */
  public readonly migrationReport: MigrationReport;
  /** Whether the database has been closed already. */
  private closed = false;

  constructor(
    dbPath?: string,
    kernel: AddonKernelRegistry = createMinimalCraftKernel(),
    options: CraftDatabaseOptions = {}
  ) {
    this.startedAt = Date.now();
    this.kernel = kernel;
    this.dbPath =
      dbPath ?? process.env.CRAFT_DB_PATH ?? path.resolve(process.cwd(), 'data', 'craft.sqlite');

    // The database in memory is named after this instance.
    //
    // The name ":memory:" is shared by every connection of the process —
    // so two workspaces that were opened in the same process saw each
    // other's records, and a gate that wrote a record could make another
    // gate fail. So each one is named, and each one is its own.
    //
    // The address is compared without its trailing colon, because
    // ":memory" without the colon is not the memory database at all — it
    // is a file named ":memory" written next to the repository. That file
    // was found in the working tree, so the address is normalised here
    // rather than left to whichever caller typed it.
    this.openedPath = this.isInMemory()
      ? `file:craft-${process.pid}-${crypto.randomBytes(6).toString('hex')}?mode=memory&cache=shared`
      : this.dbPath;

    if (!this.isInMemory()) {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    }

    this.db = new DatabaseSync(this.openedPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.db.exec('PRAGMA temp_store = MEMORY;');
    this.db.exec('PRAGMA cache_size = -16000;');
    if (!this.isInMemory()) {
      this.db.exec('PRAGMA journal_mode = WAL;');
      this.db.exec('PRAGMA synchronous = NORMAL;');
    }

    this.ensurePluginTable();

    // The shape of the database is brought to the version it should be at.
    //
    // Every change to the shape of the database is a numbered migration
    // that is recorded when it runs — so nobody has to guess whether a
    // change has already happened, and a database that is newer than this
    // build is refused rather than written to.
    this.migrationReport = migrateSchema(this.db);

    this.seedStarterPlugins();
    this.seedAdditionalPlugins(options.installPlugins ?? []);
    this.hydratePersistedPlugins(options);

    this.syncReport = syncDeclarativeModels(this.db, this.kernel);
    this.orm = new CraftOrmEngine(this.db, this.kernel);
    this.orm.seedAll();
  }

  /**
   * Whether this workspace lives in memory rather than on disk.
   *
   * The colon is optional — SQLite's own spelling is ":memory:", but
   * ":memory" is a file. Both are treated as the memory database, so a
   * caller that forgot the colon does not leave a file behind.
   */
  private isInMemory(): boolean {
    return this.dbPath.replace(/:+$/, '') === ':memory';
  }

  private ensurePluginTable(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS "craft_installed_plugins" (
        "id" TEXT PRIMARY KEY,
        "name" TEXT NOT NULL,
        "version" TEXT NOT NULL,
        "kind" TEXT NOT NULL,
        "world_slug" TEXT,
        "enabled" INTEGER NOT NULL DEFAULT 1,
        "core_protected" INTEGER NOT NULL DEFAULT 0,
        "sha256" TEXT NOT NULL,
        "size_bytes" INTEGER NOT NULL DEFAULT 0,
        "manifest_json" TEXT,
        "wasm_blob" BLOB,
        "source" TEXT NOT NULL DEFAULT 'catalog',
        "installed_at" TEXT NOT NULL
      );
    `);

    // The columns that a database of an older version does not have are
    // added by the migrations — so every change to the shape of the
    // database is numbered and recorded, and not made here.
  }

  /**
   * The digest of the module of a plugin.
   *
   * The seeded rows used to carry the word "core-builtin" in the digest
   * column, and the catalogue reported that word as if it were the digest of
   * a module. The digest is computed from the module itself, so what is
   * reported is what is installed.
   */
  private seededModuleDigest(pluginId: string): { sha256: string; sizeBytes: number } {
    const artifact = getMarketplaceArtifact(pluginId);
    if (artifact) {
      return { sha256: artifact.sha256, sizeBytes: artifact.sizeBytes };
    }
    // A plugin that is not in the catalogue has no module to hash, so it
    // carries no digest at all rather than a word that looks like one.
    return { sha256: '', sizeBytes: 0 };
  }

  private seedStarterPlugins(): void {
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO "craft_installed_plugins"
        ("id", "name", "version", "kind", "world_slug", "enabled", "core_protected", "sha256", "size_bytes", "manifest_json", "wasm_blob", "source", "installed_at")
      VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?, NULL, NULL, 'catalog', ?)
    `);

    for (const id of STARTER_ADDON_IDS) {
      const addon = this.kernel.getAddon(id) ?? getCatalogAddonById(id);
      if (!addon) continue;
      const digest = this.seededModuleDigest(addon.id);
      stmt.run(
        addon.id,
        addon.name,
        addon.version,
        addon.worldSlug ? 'world' : 'bundle',
        addon.worldSlug ?? null,
        digest.sha256,
        digest.sizeBytes,
        now
      );
    }
  }

  private seedAdditionalPlugins(pluginIds: readonly string[]): void {
    if (pluginIds.length === 0) return;

    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO "craft_installed_plugins"
        ("id", "name", "version", "kind", "world_slug", "enabled", "core_protected", "sha256", "size_bytes", "manifest_json", "wasm_blob", "source", "installed_at")
      VALUES (?, ?, ?, ?, ?, 1, 0, ?, ?, NULL, NULL, 'catalog', ?)
    `);

    for (const id of pluginIds) {
      const addon = this.kernel.getAddon(id) ?? getCatalogAddonById(id);
      if (!addon) continue;
      const digest = this.seededModuleDigest(addon.id);
      stmt.run(
        addon.id,
        addon.name,
        addon.version,
        addon.worldSlug ? 'world' : 'bundle',
        addon.worldSlug ?? null,
        digest.sha256,
        digest.sizeBytes,
        now
      );
    }
  }

  private hydratePersistedPlugins(options: CraftDatabaseOptions): void {
    const rows = this.db
      .prepare('SELECT * FROM "craft_installed_plugins" ORDER BY "installed_at" ASC')
      .all() as unknown as RawInstalledPluginRow[];

    let authRowFound = false;

    for (const row of rows) {
      if (row.enabled !== 1) continue;
      if (row.id === 'auth.local') {
        authRowFound = true;
        this.mountBuiltinAuth(options.seedDemoOperators ?? true);
        continue;
      }
      if (!this.kernel.hasAddon(row.id)) {
        const catalogAddon = getCatalogAddonById(row.id);
        let customAddon: AddonDefinition | undefined;
        if (!catalogAddon && row.manifest_json) {
          try {
            customAddon = JSON.parse(row.manifest_json) as AddonDefinition;
          } catch {
            customAddon = undefined;
          }
        }
        const addonToLoad = catalogAddon ?? customAddon;
        if (addonToLoad) {
          this.kernel.registerAddon(addonToLoad, { replace: true });
        }
      }
    }

    // The auth of the workspace is always there.
    //
    // It used to be mounted only when the registry held a row for it, or
    // when the caller of the server asked for it. So a deployment that
    // never installed it had no auth at all — and the workspace behaved
    // as though nobody had claimed it, whatever the database said.
    //
    // So every route of the workspace answered whoever asked, and the
    // administrator of a workspace that HAD been claimed was never
    // asked for a password — because the workspace believed it was still
    // the workspace of one operator on one machine.
    //
    // The auth of the workspace is not an add-on that may be left out.
    // It is part of the workspace.
    if (!authRowFound) {
      this.mountBuiltinAuth(options.seedDemoOperators ?? true);
    }
  }

  private mountBuiltinAuth(seedDemoOperators: boolean): void {
    const authService = new CraftAuthService(this.db, { seedDemoOperators });
    this.kernel.registerAddon(LOCAL_AUTH_ADDON_MANIFEST, { replace: true });
    this.attachAuthService(authService, {
      pluginId: 'auth.local',
      label: 'Local Scrypt Auth',
      isClaimed: () => authService.isClaimed(),
      getSessionUser: (token) => authService.getSessionUser(token),
      listDemoUsers: () => authService.listDemoUsers(),
    });
  }

  /**
   * The mode of the identity of the workspace.
   *
   * It is the solo local mode while nobody has claimed the workspace —
   * and not while the auth is not mounted.
   *
   * It used to be the mode of the auth — and the auth is always there
   * now, so the mode was always the mode of the auth. And a workspace
   * that HAD been claimed still said it was the workspace of one
   * operator on one machine — so every route of it answered whoever
   * asked, and the administrator of it was never asked for a password.
   *
   * So the mode says whether a password has been set. That is what it
   * was always meant to say.
   */
  public get identityMode(): IdentityMode {
    return this.getIdentityStatus().claimed ? 'auth-plugin' : 'solo-local';
  }

  public getIdentityStatus(): IdentityStatus {
    if (!this.identityProvider) {
      return {
        mode: 'solo-local',
        authPluginInstalled: false,
        activeAuthPluginId: null,
        claimed: false,
        providerLabel: 'Solo Local Mode',
      };
    }
    const claimed = this.identityProvider.isClaimed();
    return {
      // The mode says whether a password has been set — and not whether
      // the auth is mounted, because it always is.
      mode: claimed ? 'auth-plugin' : 'solo-local',
      authPluginInstalled: true,
      activeAuthPluginId: this.identityProvider.pluginId,
      claimed,
      providerLabel: this.identityProvider.label,
    };
  }

  public resolveSession(token: string | undefined) {
    return this.identityProvider?.getSessionUser(token) ?? null;
  }

  public attachAuthService(auth: CraftAuthService, provider: IdentityProvider): void {
    this.auth = auth;
    this.identityProvider = provider;
  }

  public detachAuthService(purgeData = false): void {
    this.auth = null;
    this.identityProvider = null;
    this.kernel.unregisterAddon('auth.local');
    if (purgeData) {
      this.db.exec(`
        DROP TABLE IF EXISTS "craft_sessions";
        DROP TABLE IF EXISTS "craft_users";
        DROP TABLE IF EXISTS "craft_auth_meta";
      `);
    }
  }

  public listInstalledPlugins(): InstalledPluginRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM "craft_installed_plugins" ORDER BY "core_protected" DESC, "installed_at" ASC')
      .all() as unknown as RawInstalledPluginRow[];

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      version: row.version,
      kind: row.kind as CraftWasmPluginKind,
      worldSlug: row.world_slug,
      enabled: row.enabled === 1,
      coreProtected: row.core_protected === 1,
      sha256: row.sha256,
      sizeBytes: row.size_bytes,
      installedAt: row.installed_at,
      source: (row.source === 'upload' ? 'upload' : 'catalog') as InstalledPluginSource,
    }));
  }

  public persistInstalledPlugin(
    entry: Omit<InstalledPluginRecord, 'installedAt'> & {
      addonManifest?: AddonDefinition;
      /** The bytes of the module, when it was uploaded rather than shipped. */
      wasmBytes?: Uint8Array;
      /** Where the plugin came from. */
      source?: InstalledPluginSource;
    }
  ): InstalledPluginRecord {
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO "craft_installed_plugins"
          ("id", "name", "version", "kind", "world_slug", "enabled", "core_protected", "sha256", "size_bytes", "manifest_json", "wasm_blob", "source", "installed_at")
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT("id") DO UPDATE SET
          "name" = excluded."name",
          "version" = excluded."version",
          "kind" = excluded."kind",
          "world_slug" = excluded."world_slug",
          "enabled" = excluded."enabled",
          "sha256" = excluded."sha256",
          "size_bytes" = excluded."size_bytes",
          "manifest_json" = excluded."manifest_json",
          "wasm_blob" = excluded."wasm_blob",
          "source" = excluded."source"
      `)
      .run(
        entry.id,
        entry.name,
        entry.version,
        entry.kind,
        entry.worldSlug ?? null,
        entry.enabled ? 1 : 0,
        entry.coreProtected ? 1 : 0,
        entry.sha256,
        entry.sizeBytes,
        entry.addonManifest ? JSON.stringify(entry.addonManifest) : null,
        entry.wasmBytes ? Buffer.from(entry.wasmBytes) : null,
        entry.source ?? 'catalog',
        now
      );

    return {
      ...entry,
      installedAt: now,
    };
  }

  /**
   * The bytes of an uploaded module.
   *
   * A plugin that came from the catalogue has its module compiled into the
   * server, so only an uploaded one has bytes to read back.
   */
  public readInstalledPluginModule(pluginId: string): Uint8Array | null {
    const row = this.db
      .prepare('SELECT "wasm_blob" FROM "craft_installed_plugins" WHERE "id" = ?')
      .get(pluginId) as { wasm_blob: Uint8Array | null } | undefined;
    if (!row?.wasm_blob) return null;
    return new Uint8Array(Buffer.from(row.wasm_blob));
  }

  public setInstalledPluginEnabled(pluginId: string, enabled: boolean): InstalledPluginRecord | null {
    const row = this.db
      .prepare('SELECT * FROM "craft_installed_plugins" WHERE "id" = ?')
      .get(pluginId) as RawInstalledPluginRow | undefined;
    if (!row) return null;
    if (row.core_protected === 1 && !enabled) {
      throw new Error(`Starter kernel module "${pluginId}" cannot be disabled.`);
    }
    this.db
      .prepare('UPDATE "craft_installed_plugins" SET "enabled" = ? WHERE "id" = ?')
      .run(enabled ? 1 : 0, pluginId);
    return {
      id: row.id,
      name: row.name,
      version: row.version,
      kind: row.kind as CraftWasmPluginKind,
      worldSlug: row.world_slug,
      enabled,
      coreProtected: row.core_protected === 1,
      sha256: row.sha256,
      sizeBytes: row.size_bytes,
      installedAt: row.installed_at,
    };
  }

  public removeInstalledPlugin(pluginId: string, options: { purgeData?: boolean } = {}): boolean {
    const row = this.db
      .prepare('SELECT * FROM "craft_installed_plugins" WHERE "id" = ?')
      .get(pluginId) as RawInstalledPluginRow | undefined;
    if (!row) return false;
    if (row.core_protected === 1) {
      throw new Error(`Starter kernel module "${pluginId}" cannot be uninstalled.`);
    }

    const addon = this.kernel.getAddon(pluginId) ?? getCatalogAddonById(pluginId);
    if (options.purgeData && addon?.models?.length) {
      for (const m of addon.models) {
        const safeTable = assertSafeIdentifier(m.tableName, 'table');
        this.db.exec(`DROP TABLE IF EXISTS "${safeTable}";`);
        this.db.prepare('DELETE FROM "_craft_orm_models" WHERE "model_name" = ?').run(m.name);
      }
    }

    this.kernel.unregisterAddon(pluginId);
    const res = this.db.prepare('DELETE FROM "craft_installed_plugins" WHERE "id" = ?').run(pluginId);
    this.syncReport = syncDeclarativeModels(this.db, this.kernel);
    return Number(res.changes) > 0;
  }

  public resyncSchemaAndSeeds(): SyncReport {
    this.syncReport = syncDeclarativeModels(this.db, this.kernel);
    this.orm.seedAll();
    return this.syncReport;
  }

  public get raw(): DatabaseSync {
    return this.db;
  }

  public getRawDb(): DatabaseSync {
    return this.db;
  }

  public getSyncReport(): SyncReport {
    return this.syncReport;
  }

  public getHealth(): HealthStatus {
    let connected = false;
    try {
      const check = this.db.prepare('SELECT 1 as ok').get() as { ok: number };
      connected = check?.ok === 1;
    } catch {
      connected = false;
    }

    return {
      status: connected ? 'ok' : 'degraded',
      service: 'craft-universe-kernel',
      database: {
        engine: 'sqlite',
        connected,
        modelsSynced: this.syncReport.modelsSynced,
        addonsLoaded: this.kernel.listAddons().length,
        path: this.isInMemory() ? ':memory:' : path.basename(this.dbPath),
      },
      runtime: {
        activeServer: 'fastify-node-sqlite (Loco.rs canonical parity)',
        rustScaffoldPath: 'apps/server',
        kernelMode: 'odoo-style-orm-auto-sync',
        uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      },
      timestamp: new Date().toISOString(),
    };
  }

  public getMeta(): MetaInfo {
    // The count of the notifications that were not read is a count — and
    // not the number of the records that were read.
    //
    // It used to be the length of the records that were read — and the
    // reading is bounded, so the count stopped at the bound and
    // reported a number that was smaller than the truth. A workspace
    // with three hundred notifications that were not read was reported
    // as having two hundred of them.
    const unread = this.orm.count('craft.notification', 'ws-studio-zero', {
      is_read: false,
    });
    return {
      product: 'CRAFT',
      tagline: 'One Workspace. Every Tool. All Built Around You.',
      vision: 'All-in-One Modular Business & Company Operating System',
      // The version is the one the contract declares, so the server does
      // not report a version of its own.
      version: SCHEMA_VERSION_CONTRACT.schemaVersion,
      architecture: 'Add-On Microkernel · WASM Component Plugins · Solo Local Cold-Start',
      continentsCount: CONTINENTS.length,
      // The universe holds the twenty seven primary worlds and the
      // seventy two expansion worlds. Counting only the primary ones made
      // the two planes report different numbers for the same workspace.
      worldsCount: UNIVERSE_WORLDS.length + BELLUM_EXPANSION_WORLDS.length,
      nexusCapabilitiesCount: NEXUS_CAPABILITIES.length,
      destinationsCount: UNIVERSE_WORLDS.length + BELLUM_EXPANSION_WORLDS.length,
      addonsCount: this.kernel.listAddons().length,
      modelsCount: this.kernel.listModels().length,
      desktopReady: 'Tauri-compatible static frontend + portable SQLite + WASM plugin host',
      databaseEngine: 'SQLite (Odoo-Style Declarative Auto-Sync)',
      workspacesCount: this.orm.count('craft.workspace'),
      workItemsCount: this.orm.count('craft.work_item', 'ws-studio-zero'),
      unreadNotificationsCount: unread,
      nexusEventsCount: this.orm.count('craft.nexus_event', 'ws-studio-zero'),
    };
  }

  public listWorkspaces(): WorkspaceRecord[] {
    // The workspace itself is not scoped to a workspace, so it is listed
    // as it is.
    return this.orm.search('craft.workspace').map((r) => ({
      id: r.id,
      slug: String(r.slug),
      name: String(r.name),
      motto: String(r.motto),
      createdAt: r.created_at,
    }));
  }

  public getWorkspaceSettings(workspaceId: string): WorkspaceSettingsRecord {
    const rec = this.orm.read('craft.workspace_setting', workspaceId, workspaceId);
    if (!rec) {
      const created = this.orm.create(
        'craft.workspace_setting',
        {
          industry_pack_slug: 'minimal-starter',
          enabled_worlds_json: JSON.stringify([...STARTER_WORLD_SLUGS]),
          progressive_mode: 'focused',
          focus_mode: false,
        },
        { id: workspaceId, workspaceId }
      );
      return toSettings(created);
    }
    return toSettings(rec);
  }

  public updateWorkspaceSettings(
    workspaceId: string,
    input: {
      industryPackSlug?: string;
      enabledWorlds?: string[];
      enabledSubWorlds?: string[];
      progressiveMode?: 'focused' | 'full-99';
      focusMode?: boolean;
      locale?: 'en' | 'id';
    }
  ): WorkspaceSettingsRecord {
    const current = this.getWorkspaceSettings(workspaceId);
    let nextPack = current.industryPackSlug;
    let nextWorlds = current.enabledWorlds;
    let nextSubWorlds = current.enabledSubWorlds ?? [];

    if (input.industryPackSlug !== undefined) {
      if (input.industryPackSlug === 'minimal-starter') {
        nextPack = 'minimal-starter';
        if (input.enabledWorlds === undefined) {
          nextWorlds = [...STARTER_WORLD_SLUGS];
        }
      } else {
        const pack = getIndustryPackBySlug(input.industryPackSlug);
        if (!pack) throw new Error(`Unknown industry pack: ${input.industryPackSlug}`);
        nextPack = pack.slug;
        if (input.enabledWorlds === undefined) {
          nextWorlds = [...pack.requiredWorlds];
        }
      }
    }

    if (input.enabledWorlds !== undefined) {
      const valid = Array.from(new Set(input.enabledWorlds.filter((s) => isValidWorldSlug(s))));
      nextWorlds = valid.length > 0 ? valid : [...STARTER_WORLD_SLUGS];
    }

    if (input.enabledSubWorlds !== undefined) {
      nextSubWorlds = Array.from(
        new Set(input.enabledSubWorlds.filter((s) => Boolean(getExpansionWorldBySlug(s))))
      );
    }

    const nextMode =
      input.progressiveMode === 'focused' || input.progressiveMode === 'full-99'
        ? input.progressiveMode
        : (current.progressiveMode ?? 'focused');

    const updated = this.orm.write(
      'craft.workspace_setting',
      workspaceId,
      {
        industry_pack_slug: nextPack,
        enabled_worlds_json: JSON.stringify(nextWorlds),
        enabled_sub_worlds_json: JSON.stringify(nextSubWorlds),
        progressive_mode: nextMode,
        focus_mode: input.focusMode !== undefined ? input.focusMode : current.focusMode,
        locale: input.locale !== undefined ? input.locale : (current.locale ?? 'en'),
      },
      workspaceId
    )!;
    return toSettings(updated);
  }

  public toggleWorldAddon(workspaceId: string, worldSlug: string): WorkspaceSettingsRecord {
    if (!isValid99WorldSlug(worldSlug)) {
      throw new Error(`Invalid world slug: ${worldSlug}`);
    }
    const current = this.getWorkspaceSettings(workspaceId);
    if (isValidWorldSlug(worldSlug)) {
      const has = current.enabledWorlds.includes(worldSlug);
      const nextWorlds = has
        ? current.enabledWorlds.filter((s) => s !== worldSlug)
        : [...current.enabledWorlds, worldSlug];
      return this.updateWorkspaceSettings(workspaceId, { enabledWorlds: nextWorlds });
    }
    const existingSubs = current.enabledSubWorlds ?? [];
    const hasSub = existingSubs.includes(worldSlug);
    const nextSubs = hasSub
      ? existingSubs.filter((s) => s !== worldSlug)
      : [...existingSubs, worldSlug];
    return this.updateWorkspaceSettings(workspaceId, { enabledSubWorlds: nextSubs });
  }

  public getAll99WorldRecordCounts(workspaceId: string): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const addon of this.kernel.listAddons()) {
      if (!addon.worldSlug || !addon.models?.length) continue;
      let total = 0;
      for (const m of addon.models) {
        total += this.orm.count(m.name, m.workspaceScoped ? workspaceId : undefined);
      }
      counts[addon.worldSlug] = total;
    }
    return counts;
  }

  public listNexusEvents(workspaceId: string, limit = 25): NexusEventRecord[] {
    return this.orm.search('craft.nexus_event', { workspaceId, limit }).map(toNexusEvent);
  }

  public emitNexusEvent(input: {
    workspaceId: string;
    fromWorldSlug: string;
    toWorldSlug: string;
    workflowCode?: string;
    eventType?: string;
    summary: string;
  }): NexusEventRecord {
    const rec = this.orm.create(
      'craft.nexus_event',
      {
        from_world_slug: input.fromWorldSlug,
        to_world_slug: input.toWorldSlug,
        workflow_code: input.workflowCode?.trim().toUpperCase().slice(0, 4) || 'A',
        event_type: input.eventType?.trim() || 'handoff.dispatched',
        summary: input.summary,
      },
      { workspaceId: input.workspaceId }
    );
    return toNexusEvent(rec);
  }

  public listWorkItems(workspaceId: string, destinationSlug?: string): WorkItemRecord[] {
    const filters: Record<string, string> = {};
    if (destinationSlug) filters.destination_slug = destinationSlug;
    return this.orm.search('craft.work_item', { workspaceId, filters }).map(toWorkItem);
  }

  public createWorkItem(input: {
    workspaceId: string;
    destinationSlug: string;
    title: string;
    kind?: WorkItemRecord['kind'];
    priority?: WorkItemRecord['priority'];
    assignee?: string;
  }): WorkItemRecord {
    const rec = this.orm.create(
      'craft.work_item',
      {
        destination_slug: input.destinationSlug,
        title: input.title,
        kind: input.kind ?? 'task',
        status: 'open',
        priority: input.priority ?? 'normal',
        assignee: input.assignee ?? 'Solo Operator',
      },
      { workspaceId: input.workspaceId }
    );
    return toWorkItem(rec);
  }

  public updateWorkItem(
    id: string,
    patch: Partial<{
      title: string;
      status: WorkItemRecord['status'];
      priority: WorkItemRecord['priority'];
      kind: WorkItemRecord['kind'];
      assignee: string;
      destinationSlug: string;
    }>,
    workspaceId?: string
  ): WorkItemRecord | null {
    const payload: Record<string, unknown> = {};
    if (patch.title !== undefined) payload.title = patch.title;
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.priority !== undefined) payload.priority = patch.priority;
    if (patch.kind !== undefined) payload.kind = patch.kind;
    if (patch.assignee !== undefined) payload.assignee = patch.assignee;
    if (patch.destinationSlug !== undefined) payload.destination_slug = patch.destinationSlug;
    const updated = this.orm.write('craft.work_item', id, payload, workspaceId);
    return updated ? toWorkItem(updated) : null;
  }

  public deleteWorkItem(id: string, workspaceId?: string): boolean {
    return this.orm.unlink('craft.work_item', id, workspaceId);
  }

  public handoffWorkItem(
    id: string,
    toWorldSlug: string,
    opts?: { workspaceId?: string; note?: string; workflowCode?: string }
  ): { item: WorkItemRecord; nexusEvent: NexusEventRecord; notification: NotificationRecord } | null {
    const res = this.orm.executeAction(
      'craft.work_item',
      id,
      'handoff',
      { toWorldSlug, note: opts?.note, workflowCode: opts?.workflowCode },
      opts?.workspaceId
    );
    if (!res || !res.nexusEvent || !res.notification) return null;
    return {
      item: toWorkItem(res.record),
      nexusEvent: toNexusEvent(res.nexusEvent),
      notification: toNotification(res.notification),
    };
  }

  public listNotifications(workspaceId: string): NotificationRecord[] {
    return this.orm.search('craft.notification', { workspaceId }).map(toNotification);
  }

  public markNotificationRead(id: string, workspaceId?: string): NotificationRecord | null {
    // A notification belongs to a workspace, so it is only marked for the
    // workspace it belongs to.
    const res = this.orm.executeAction('craft.notification', id, 'mark_read', {}, workspaceId);
    return res ? toNotification(res.record) : null;
  }

  public markAllNotificationsRead(workspaceId: string): number {
    const unread = this.orm.search('craft.notification', {
      workspaceId,
      filters: { is_read: false },
    });
    if (unread.length === 0) return 0;
    // The notifications are marked together.
    //
    // They used to be marked one after the other — so a notification
    // that could not be marked left the others marked and the count
    // wrong, and the caller was told every one of them had been marked.
    this.orm.transaction(() => {
      for (const n of unread) {
        this.orm.write('craft.notification', n.id, { is_read: true }, workspaceId);
      }
    });
    return unread.length;
  }

  /**
   * Closes the database.
   *
   * It is safe to call it more than once — so a caller that closes the
   * database and a server that closes it on the way out do not fight
   * over it.
   */
  public close(): void {
    if (this.closed) return;
    this.closed = true;
    this.db.close();
  }
}

function toSettings(r: OrmRecord): WorkspaceSettingsRecord {
  let parsed: string[] = [];
  let parsedSubs: string[] = [];
  try {
    const raw = JSON.parse(String(r.enabled_worlds_json ?? '[]'));
    if (Array.isArray(raw)) parsed = raw.map(String);
  } catch {
    parsed = [];
  }
  try {
    const rawSub = JSON.parse(String(r.enabled_sub_worlds_json ?? '[]'));
    if (Array.isArray(rawSub)) parsedSubs = rawSub.map(String);
  } catch {
    parsedSubs = [];
  }
  const modeRaw = String(r.progressive_mode ?? 'focused');
  return {
    workspaceId: String(r.workspace_id ?? r.id),
    industryPackSlug: String(r.industry_pack_slug),
    enabledWorlds: parsed,
    enabledSubWorlds: parsedSubs,
    progressiveMode: modeRaw === 'full-99' ? 'full-99' : 'focused',
    focusMode: Boolean(r.focus_mode),
    locale: String(r.locale ?? 'en') === 'id' ? 'id' : 'en',
    updatedAt: r.updated_at,
  };
}

function toNexusEvent(r: OrmRecord): NexusEventRecord {
  return {
    id: r.id,
    workspaceId: String(r.workspace_id ?? ''),
    fromWorldSlug: String(r.from_world_slug),
    toWorldSlug: String(r.to_world_slug),
    workflowCode: String(r.workflow_code),
    eventType: String(r.event_type),
    summary: String(r.summary),
    createdAt: r.created_at,
  };
}

function toWorkItem(r: OrmRecord): WorkItemRecord {
  return {
    id: r.id,
    workspaceId: String(r.workspace_id ?? ''),
    destinationSlug: String(r.destination_slug),
    title: String(r.title),
    kind: String(r.kind) as WorkItemRecord['kind'],
    status: String(r.status) as WorkItemRecord['status'],
    priority: String(r.priority) as WorkItemRecord['priority'],
    assignee: String(r.assignee),
    createdAt: r.created_at,
  };
}

function toNotification(r: OrmRecord): NotificationRecord {
  return {
    id: r.id,
    workspaceId: String(r.workspace_id ?? ''),
    destinationSlug: String(r.destination_slug),
    title: String(r.title),
    body: String(r.body),
    isRead: Boolean(r.is_read),
    createdAt: r.created_at,
  };
}
