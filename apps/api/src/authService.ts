import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { isValidWorldSlug, type WorldSlug } from '@craft/kernel';
import type { AuthSessionSummary, AuthUserRecord } from '@craft/kernel';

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

/**
 * The deadline of a session, as a number of milliseconds.
 *
 * A deadline that cannot be read is zero, so the session it belongs to has
 * passed and is refused.
 */
function parseDeadline(raw: string): number {
  const trimmed = raw.trim();

  // A number of milliseconds, however many digits it has.
  if (/^\d+$/.test(trimmed)) {
    const value = Number(trimmed);
    if (!Number.isFinite(value) || value < 0) return 0;
    // A number that small is before the year two thousand and one, in
    // either reading — so the session it belongs to has passed, and it is
    // refused.
    if (value < 1_000_000_000_000) return 0;
    return value;
  }

  // A date and a time, in the forms a date is written in.
  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? 0 : parsed;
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

export interface CraftAuthServiceOptions {
  seedDemoOperators?: boolean;
}

export class CraftAuthService {
  /**
   * How long a session stays valid.
   *
   * Sessions used to live forever: the table had no deadline and the lookup
   * had no time predicate, so a token issued today was still accepted years
   * later. A session is now valid for twelve hours unless it is revoked.
   */
  static readonly SESSION_TTL_MS = 12 * 60 * 60 * 1000;

  private db: DatabaseSync;

  constructor(db: DatabaseSync, options: CraftAuthServiceOptions = {}) {
    this.db = db;
    this.autoSyncTables();
    if (options.seedDemoOperators !== false) {
      this.seedDemoOperators();
    }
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
        "expires_at" TEXT NOT NULL,
        FOREIGN KEY ("user_id") REFERENCES "craft_users"("id") ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS "craft_auth_meta" (
        "key" TEXT PRIMARY KEY,
        "value" TEXT NOT NULL,
        "updated_at" TEXT NOT NULL
      );
    `);

    // A database that was made before sessions had a deadline has no such
    // column at all, and `CREATE TABLE IF NOT EXISTS` does not add one.
    //
    // The backfill below then asked for a column that was not there, and
    // the server refused to start at all.
    const sessionColumns = this.db
      .prepare('PRAGMA table_info("craft_sessions")')
      .all() as Array<{ name: string }>;
    if (!sessionColumns.some((c) => c.name === 'expires_at')) {
      this.db.exec('ALTER TABLE "craft_sessions" ADD COLUMN "expires_at" TEXT');
    }

    // Sessions created before expiry existed have no deadline; give them one
    // so they are not immortal.
    this.db
      .prepare(
        `UPDATE "craft_sessions"
         SET "expires_at" = ?
         WHERE "expires_at" IS NULL OR "expires_at" = ''`
      )
      .run(String(Date.now() + CraftAuthService.SESSION_TTL_MS));

    // The deadline is a number of milliseconds now, and it used to be a
    // date and a time written as text.
    //
    // Every row that does not hold the new form is converted, so a session
    // that was written before the change is read the same way — and it is
    // refused when it has passed.
    //
    // Only the dates that begin with a "T" were converted, so a deadline
    // that held a number of fewer digits — or that held nothing a date
    // could be read from — survived. The comparison was made on the text,
    // and a number of twelve digits comes after a number of thirteen, so
    // a session that had expired in the year 2000 was accepted for
    // another eleven hours.
    const legacy = this.db
      .prepare(
        `SELECT "token", "expires_at" FROM "craft_sessions"
         WHERE "expires_at" IS NOT NULL AND "expires_at" != ''`
      )
      .all() as Array<{ token: string; expires_at: string }>;

    for (const row of legacy) {
      const raw = row.expires_at.trim();
      // The form that is already right is left alone.
      if (/^\d{13}$/.test(raw)) continue;

      const parsed = parseDeadline(raw);
      this.db
        .prepare('UPDATE "craft_sessions" SET "expires_at" = ? WHERE "token" = ?')
        .run(String(parsed), row.token);
    }
  }

  public isClaimed(): boolean {
    const row = this.db
      .prepare('SELECT "value" FROM "craft_auth_meta" WHERE "key" = ?')
      .get('admin_claimed') as { value: string } | undefined;
    return row?.value === '1';
  }

  public claimAdmin(input: {
    email: string;
    name: string;
    password: string;
    title?: string;
    homeWorldSlug?: string;
  }): { token: string; user: AuthUserRecord } {
    const email = input.email.trim().toLowerCase();
    const name = input.name.trim();
    if (!email || !email.includes('@')) throw new Error('Enter a valid admin email address.');
    if (name.length < 2) throw new Error('Admin name must be at least 2 characters.');
    if (!input.password || input.password.length < 8) {
      throw new Error('Admin password must be at least 8 characters.');
    }

    this.db.exec('BEGIN IMMEDIATE');
    try {
      if (this.isClaimed()) {
        throw new Error('Workspace Admin has already been claimed. Sign in with your password.');
      }

      const id = `usr-admin-${crypto.randomBytes(4).toString('hex')}`;
      const homeWorld =
        input.homeWorldSlug && isValidWorldSlug(input.homeWorldSlug)
          ? input.homeWorldSlug
          : 'mission-yard';
      const passwordHash = hashPassword(input.password);
      const now = new Date().toISOString();

      const existingEmail = this.db
        .prepare('SELECT "id" FROM "craft_users" WHERE "email" = ?')
        .get(email) as { id: string } | undefined;

      let adminId = id;
      if (existingEmail) {
        adminId = existingEmail.id;
        this.db
          .prepare(
            'UPDATE "craft_users" SET "name" = ?, "role" = ?, "title" = ?, "home_world_slug" = ?, "password_hash" = ?, "is_demo" = 0 WHERE "id" = ?'
          )
          .run(
            name,
            'Admin',
            input.title?.trim() || 'Workspace Owner',
            homeWorld,
            passwordHash,
            adminId
          );
      } else {
        this.db
          .prepare(`
            INSERT INTO "craft_users"
              ("id", "email", "name", "role", "title", "department", "home_world_slug", "avatar_url", "bio", "password_hash", "is_demo", "created_at")
            VALUES (?, ?, ?, 'Admin', ?, 'Continent I · The Core', ?, '/assets/illustrations/characters/rocksoul.svg', ?, ?, 0, ?)
          `)
          .run(
            adminId,
            email,
            name,
            input.title?.trim() || 'Workspace Owner',
            homeWorld,
            'Claimed Local Admin operating via auth.local WASM plugin.',
            passwordHash,
            now
          );
      }

      this.db
        .prepare(
          'INSERT INTO "craft_auth_meta" ("key", "value", "updated_at") VALUES (?, ?, ?) ON CONFLICT("key") DO UPDATE SET "value" = excluded."value", "updated_at" = excluded."updated_at"'
        )
        .run('admin_claimed', '1', now);
      this.db
        .prepare(
          'INSERT INTO "craft_auth_meta" ("key", "value", "updated_at") VALUES (?, ?, ?) ON CONFLICT("key") DO UPDATE SET "value" = excluded."value", "updated_at" = excluded."updated_at"'
        )
        .run('admin_user_id', adminId, now);

      this.db.exec('COMMIT');

      const created = this.db
        .prepare('SELECT * FROM "craft_users" WHERE "id" = ?')
        .get(adminId) as unknown as RawUserRow;
      const token = this.issueSession(adminId, 'Claimed Admin Session');
      return { token, user: toAuthUser(created) };
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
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
    if (this.isClaimed()) {
      return [];
    }
    const rows = this.db
      .prepare('SELECT * FROM "craft_users" WHERE "is_demo" = 1 ORDER BY "id" ASC')
      .all() as unknown as RawUserRow[];
    return rows.map(toAuthUser);
  }

  private issueSession(userId: string, deviceLabel = 'CRAFT Web Studio'): string {
    const token = crypto.randomBytes(32).toString('hex');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + CraftAuthService.SESSION_TTL_MS);
    this.db
      .prepare(
        'INSERT INTO "craft_sessions" ("token", "user_id", "device_label", "created_at", "expires_at") VALUES (?, ?, ?, ?, ?)'
      )
      // The deadline is a number of milliseconds.
      //
      // It used to be a date and a time written as text, and the Rust
      // core server wrote the same column as a number of milliseconds, so
      // the two planes read each other's sessions differently — and one of
      // them accepted a session that had already expired.
      .run(token, userId, deviceLabel, now.toISOString(), String(expiresAt.getTime()));
    return token;
  }

  public demoLogin(userId: string, deviceLabel?: string): { token: string; user: AuthUserRecord } {
    if (this.isClaimed()) {
      throw new Error('Workspace Admin is claimed; use password sign-in.');
    }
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
    // The deadline is compared as a number.
    //
    // It used to be compared as text, and a number of twelve digits comes
    // after a number of thirteen — so a session that had expired was
    // accepted for another eleven hours.
    const sess = this.db
      .prepare(
        `SELECT "user_id", "expires_at" FROM "craft_sessions"
         WHERE "token" = ? AND CAST("expires_at" AS INTEGER) > CAST(? AS INTEGER)`
      )
      .get(token, String(Date.now())) as
      | { user_id: string; expires_at: string }
      | undefined;
    if (!sess) return null;

    const userRow = this.db
      .prepare('SELECT * FROM "craft_users" WHERE "id" = ?')
      .get(sess.user_id) as RawUserRow | undefined;
    if (!userRow) return null;

    const allSessions = this.db
      .prepare(
        `SELECT "token", "device_label", "created_at"
         FROM "craft_sessions"
         WHERE "user_id" = ? AND CAST("expires_at" AS INTEGER) > CAST(? AS INTEGER)
         ORDER BY "created_at" DESC LIMIT 8`
      )
      .all(userRow.id, String(Date.now())) as Array<{
      token: string;
      device_label: string;
      created_at: string;
    }>;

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
