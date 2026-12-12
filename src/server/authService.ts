import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { isValidWorldSlug, type WorldSlug } from '../app/world/universeRegistry.ts';
import type { AuthSessionSummary, AuthUserRecord } from '../kernel/types.ts';

interface RawUserRow {
  id: string;
  email: string;
  name: string;
  role: string;
  title: string;
  department: string;
  home_world_slug: string;
  avatar_url: string;
  bio: string;
  password_hash: string;
  is_demo: number;
  created_at: string;
}

const SAFE_AVATARS = new Set([
  '/assets/illustrations/characters/rocksoul.svg',
  '/assets/illustrations/characters/rocks-mascot.svg',
  '/assets/illustrations/characters/craft-bot.svg',
  '/assets/illustrations/characters/craft-cat.svg',
  '/assets/illustrations/characters/muthenroshi.svg',
]);

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function toAuthUser(row: RawUserRow): AuthUserRecord {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role as AuthUserRecord['role'],
    title: row.title,
    department: row.department,
    homeWorldSlug: (isValidWorldSlug(row.home_world_slug)
      ? row.home_world_slug
      : 'headquarters') as WorldSlug,
    avatarUrl: row.avatar_url,
    bio: row.bio,
    isDemoAccount: row.is_demo === 1,
    createdAt: row.created_at,
  };
}

export class CraftAuthService {
  private db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    this.autoSyncTables();
    this.seedDemoOperators();
  }

  private autoSyncTables(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS "craft_users" (
        "id" TEXT PRIMARY KEY,
        "email" TEXT NOT NULL UNIQUE,
        "name" TEXT NOT NULL,
        "role" TEXT NOT NULL DEFAULT 'Operator',
        "title" TEXT NOT NULL DEFAULT 'Workspace Operator',
        "department" TEXT NOT NULL DEFAULT 'The Core',
        "home_world_slug" TEXT NOT NULL DEFAULT 'headquarters',
        "avatar_url" TEXT NOT NULL DEFAULT '/assets/illustrations/characters/rocksoul.svg',
        "bio" TEXT NOT NULL DEFAULT '',
        "password_hash" TEXT NOT NULL DEFAULT '',
        "is_demo" INTEGER NOT NULL DEFAULT 0,
        "created_at" TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "craft_sessions" (
        "token" TEXT PRIMARY KEY,
        "user_id" TEXT NOT NULL,
        "device_label" TEXT NOT NULL DEFAULT 'Web Session',
        "created_at" TEXT NOT NULL,
        FOREIGN KEY ("user_id") REFERENCES "craft_users"("id") ON DELETE CASCADE
      );
    `);
  }

  private seedDemoOperators(): void {
    const countRow = this.db.prepare('SELECT COUNT(*) as c FROM "craft_users"').get() as { c: number };
    if (countRow.c > 0) return;

    const now = new Date().toISOString();
    const demoUsers = [
      {
        id: 'usr-mina',
        email: 'mina@craft.os',
        name: 'Mina Kobayashi',
        role: 'Admin',
        title: 'Principal Systems Architect',
        department: 'Continent I · The Core',
        home_world_slug: 'headquarters',
        avatar_url: '/assets/illustrations/characters/rocksoul.svg',
        bio: 'Stewards the 27-World CRAFT OS kernel, cross-continent budgets, and autonomous agent guardrails.',
      },
      {
        id: 'usr-taro',
        email: 'taro@craft.os',
        name: 'Taro Nakamura',
        role: 'Director',
        title: 'Head of Commerce & Freight',
        department: 'Continent II · The Business',
        home_world_slug: 'commerce-harbor',
        avatar_url: '/assets/illustrations/characters/rocks-mascot.svg',
        bio: 'Leads Exchange pipeline closing, Commerce Harbor storefronts, Treasury AR, and Supply Yard logistics.',
      },
      {
        id: 'usr-kade',
        email: 'kade@craft.os',
        name: 'Kade Rivera',
        role: 'Engineer',
        title: 'Staff Infrastructure Engineer',
        department: 'Continent III · The Frontier',
        home_world_slug: 'cloudworks',
        avatar_url: '/assets/illustrations/characters/craft-bot.svg',
        bio: 'Maintains Garage CI, Cloudworks clusters, Guardian Citadel security controls, and Rust Loco.rs parity.',
      },
    ];

    const stmt = this.db.prepare(`
      INSERT INTO "craft_users"
        ("id", "email", "name", "role", "title", "department", "home_world_slug", "avatar_url", "bio", "password_hash", "is_demo", "created_at")
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', 1, ?)
    `);

    for (const u of demoUsers) {
      stmt.run(
        u.id,
        u.email,
        u.name,
        u.role,
        u.title,
        u.department,
        u.home_world_slug,
        u.avatar_url,
        u.bio,
        now
      );
    }
  }

  public listDemoUsers(): AuthUserRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM "craft_users" WHERE "is_demo" = 1 ORDER BY "id" ASC')
      .all() as unknown as RawUserRow[];
    return rows.map(toAuthUser);
  }

  private issueSession(userId: string, deviceLabel = 'CRAFT Web Studio'): string {
    const token = crypto.randomBytes(32).toString('hex');
    const now = new Date().toISOString();
    this.db
      .prepare('INSERT INTO "craft_sessions" ("token", "user_id", "device_label", "created_at") VALUES (?, ?, ?, ?)')
      .run(token, userId, deviceLabel, now);
    return token;
  }

  public demoLogin(userId: string, deviceLabel?: string): { token: string; user: AuthUserRecord } {
    const row = this.db
      .prepare('SELECT * FROM "craft_users" WHERE "id" = ? AND "is_demo" = 1')
      .get(userId) as RawUserRow | undefined;
    if (!row) {
      throw new Error('Selected demo operator was not found.');
    }
    const token = this.issueSession(row.id, deviceLabel ?? 'Demo Sandbox Session');
    return { token, user: toAuthUser(row) };
  }

  public register(input: {
    email: string;
    name: string;
    password: string;
    title?: string;
    department?: string;
    homeWorldSlug?: string;
  }): { token: string; user: AuthUserRecord } {
    const email = input.email.trim().toLowerCase();
    const name = input.name.trim();
    if (!email || !email.includes('@')) throw new Error('Enter a valid email address.');
    if (name.length < 2) throw new Error('Name must be at least 2 characters.');
    if (!input.password || input.password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    const existing = this.db
      .prepare('SELECT "id" FROM "craft_users" WHERE "email" = ?')
      .get(email) as { id: string } | undefined;
    if (existing) throw new Error('An account with this email already exists.');

    const id = `usr-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
    const homeWorld =
      input.homeWorldSlug && isValidWorldSlug(input.homeWorldSlug)
        ? input.homeWorldSlug
        : 'headquarters';
    const passwordHash = hashPassword(input.password);
    const now = new Date().toISOString();

    this.db
      .prepare(`
        INSERT INTO "craft_users"
          ("id", "email", "name", "role", "title", "department", "home_world_slug", "avatar_url", "bio", "password_hash", "is_demo", "created_at")
        VALUES (?, ?, ?, 'Operator', ?, ?, ?, '/assets/illustrations/characters/craft-cat.svg', ?, ?, 0, ?)
      `)
      .run(
        id,
        email,
        name,
        input.title?.trim() || 'Workspace Operator',
        input.department?.trim() || 'Continent I · The Core',
        homeWorld,
        'Operating across the 27-World CRAFT spatial workspace.',
        passwordHash,
        now
      );

    const created = this.db
      .prepare('SELECT * FROM "craft_users" WHERE "id" = ?')
      .get(id) as unknown as RawUserRow;
    const token = this.issueSession(id, 'Registered Web Session');
    return { token, user: toAuthUser(created) };
  }

  public login(emailRaw: string, password: string): { token: string; user: AuthUserRecord } {
    const email = emailRaw.trim().toLowerCase();
    if (!email || !password) throw new Error('Email and password are required.');

    const row = this.db
      .prepare('SELECT * FROM "craft_users" WHERE "email" = ?')
      .get(email) as RawUserRow | undefined;

    if (!row) {
      throw new Error('Invalid email or password.');
    }
    if (row.is_demo === 1 && !row.password_hash) {
      throw new Error('Demo operator accounts use 1-Click Demo Sign-In below (or create a custom account).');
    }
    if (!verifyPassword(password, row.password_hash)) {
      throw new Error('Invalid email or password.');
    }

    const token = this.issueSession(row.id, 'Password Verified Session');
    return { token, user: toAuthUser(row) };
  }

  public getSessionUser(token: string | undefined): {
    user: AuthUserRecord;
    sessions: AuthSessionSummary[];
  } | null {
    if (!token) return null;
    const sess = this.db
      .prepare('SELECT "user_id" FROM "craft_sessions" WHERE "token" = ?')
      .get(token) as { user_id: string } | undefined;
    if (!sess) return null;

    const userRow = this.db
      .prepare('SELECT * FROM "craft_users" WHERE "id" = ?')
      .get(sess.user_id) as RawUserRow | undefined;
    if (!userRow) return null;

    const allSessions = this.db
      .prepare(
        'SELECT "token", "device_label", "created_at" FROM "craft_sessions" WHERE "user_id" = ? ORDER BY "created_at" DESC LIMIT 8'
      )
      .all(userRow.id) as Array<{ token: string; device_label: string; created_at: string }>;

    return {
      user: toAuthUser(userRow),
      sessions: allSessions.map((s) => ({
        tokenPrefix: `${s.token.slice(0, 8)}…`,
        deviceLabel: s.device_label,
        createdAt: s.created_at,
        current: s.token === token,
      })),
    };
  }

  public logout(token: string | undefined): boolean {
    if (!token) return false;
    const res = this.db.prepare('DELETE FROM "craft_sessions" WHERE "token" = ?').run(token);
    return Number(res.changes) > 0;
  }

  public updateProfile(
    token: string | undefined,
    patch: Partial<{
      name: string;
      title: string;
      department: string;
      homeWorldSlug: string;
      bio: string;
      avatarUrl: string;
    }>
  ): AuthUserRecord | null {
    const active = this.getSessionUser(token);
    if (!active) return null;

    const nextName = patch.name?.trim() || active.user.name;
    const nextTitle = patch.title?.trim() || active.user.title;
    const nextDept = patch.department?.trim() || active.user.department;
    const nextHome =
      patch.homeWorldSlug && isValidWorldSlug(patch.homeWorldSlug)
        ? patch.homeWorldSlug
        : active.user.homeWorldSlug;
    const nextBio = patch.bio !== undefined ? patch.bio.trim().slice(0, 280) : active.user.bio;
    const nextAvatar =
      patch.avatarUrl && SAFE_AVATARS.has(patch.avatarUrl)
        ? patch.avatarUrl
        : active.user.avatarUrl;

    this.db
      .prepare(
        'UPDATE "craft_users" SET "name" = ?, "title" = ?, "department" = ?, "home_world_slug" = ?, "bio" = ?, "avatar_url" = ? WHERE "id" = ?'
      )
      .run(nextName, nextTitle, nextDept, nextHome, nextBio, nextAvatar, active.user.id);

    const updated = this.db
      .prepare('SELECT * FROM "craft_users" WHERE "id" = ?')
      .get(active.user.id) as unknown as RawUserRow;
    return toAuthUser(updated);
  }
}
