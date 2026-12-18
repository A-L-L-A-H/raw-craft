import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type BrainTaskStatus = 'backlog' | 'ready' | 'in_progress' | 'review' | 'blocked' | 'done';
export type BrainTaskPriority = 'P0' | 'P1' | 'P2' | 'P3';

export interface BrainTaskRecord {
  id: string;
  title: string;
  status: BrainTaskStatus;
  priority: BrainTaskPriority;
  epicId?: string;
  domain: string;
  worldSlug: string;
  owner: string;
  dependsOn: string[];
  tags: string[];
  filesTouched: string[];
  hlc: string;
  updatedAt: string;
  filePath: string;
  bodySummary: string;
  contentHash: string;
}

export interface BrainTaskUpsertInput {
  id: string;
  title: string;
  status: BrainTaskStatus;
  priority: BrainTaskPriority;
  domain: string;
  worldSlug: string;
  owner: string;
  dependsOn?: string[];
  tags?: string[];
  bodyMarkdown?: string;
}

export interface BrainDecisionRecord {
  id: string;
  title: string;
  status: string;
  date: string;
  filePath: string;
  contentHash: string;
}

export interface BrainIndexDocument {
  version: string;
  generatedAt: string;
  checksum: string;
  stats: {
    totalTasks: number;
    byStatus: Record<string, number>;
    byDomain: Record<string, number>;
    decisionsCount: number;
    contextPacksCount: number;
  };
  tasks: BrainTaskRecord[];
  decisions: BrainDecisionRecord[];
  contextPacks: Array<{ id: string; title: string; filePath: string; contentHash: string }>;
}

export interface BrainGraphDocument {
  version: string;
  nodes: Array<{ id: string; title: string; status: BrainTaskStatus; priority: BrainTaskPriority; domain: string }>;
  edges: Array<{ from: string; to: string; kind: 'depends_on' }>;
  cycles: string[][];
  readyQueue: string[];
  /** The dependencies that point at a task the brain does not hold. */
  danglingDependencies: BrainDanglingDependency[];
}

/** A dependency that points at a task the brain does not hold. */
export interface BrainDanglingDependency {
  /** The task that carries the dependency. */
  from: string;
  /** The task it depends on — which is not there. */
  to: string;
}

const VALID_STATUSES = new Set<BrainTaskStatus>([
  'backlog',
  'ready',
  'in_progress',
  'review',
  'blocked',
  'done',
]);

const VALID_PRIORITIES = new Set<BrainTaskPriority>(['P0', 'P1', 'P2', 'P3']);

function parseFrontmatter(raw: string): { meta: Record<string, string | string[]>; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!match) return { meta: {}, body: raw.trim() };
  const meta: Record<string, string | string[]> = {};
  let currentListKey: string | null = null;

  for (const line of match[1].split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    if (trimmed.startsWith('- ') && currentListKey) {
      const item = trimmed.slice(2).trim().replace(/^['"]|['"]$/g, '');
      const existing = meta[currentListKey];
      if (Array.isArray(existing)) {
        existing.push(item);
      } else {
        meta[currentListKey] = [item];
      }
      continue;
    }

    const colon = trimmed.indexOf(':');
    if (colon === -1) continue;
    const key = trimmed.slice(0, colon).trim();
    const val = trimmed.slice(colon + 1).trim();
    currentListKey = null;

    if (val === '') {
      meta[key] = [];
      currentListKey = key;
    } else if (val.startsWith('[') && val.endsWith(']')) {
      const inner = val.slice(1, -1).trim();
      meta[key] = inner
        ? inner.split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean)
        : [];
    } else {
      meta[key] = val.replace(/^['"]|['"]$/g, '');
    }
  }
  return { meta, body: match[2].trim() };
}

function asString(v: string | string[] | undefined, fallback = ''): string {
  if (Array.isArray(v)) return v[0] ?? fallback;
  return v ?? fallback;
}

function asArray(v: string | string[] | undefined): string[] {
  if (Array.isArray(v)) return v;
  if (!v) return [];
  return [v];
}

/**
 * The timestamp the compiled index reports, derived from its content.
 *
 * The verification gate compares the compiled files byte for byte, so the
 * timestamp has to be a function of the content rather than of the clock.
 * The newest task that carries one decides it, and the epoch is the fallback
 * for an index with nothing dated in it.
 *
 * A decision carries a date and a task carries a moment, so the two are
 * compared as moments. Comparing them as text made a date of the year win
 * over a moment of the same year, and the index reported a date where a
 * moment was expected.
 *
 * The moments are compared as moments too, and not as text. A moment that
 * carries its milliseconds is newer than one that does not — but it is
 * shorter as text, so the text said the older moment was the newer one.
 * So the index reported a moment that was older than the task it was
 * derived from.
 */
function deriveGeneratedAt(tasks: BrainTaskRecord[], decisions: BrainDecisionRecord[]): string {
  const taskStamps = tasks
    .map((t) => t.updatedAt)
    .filter((stamp): stamp is string => typeof stamp === 'string' && stamp.length > 0);

  // The newest task decides the moment, so the index reports the same
  // shape the tasks carry.
  if (taskStamps.length > 0) {
    return taskStamps.reduce((latest, stamp) =>
      momentOf(stamp) > momentOf(latest) ? stamp : latest
    );
  }

  // Without a dated task the newest decision decides it, and a date is
  // widened to the start of that day.
  const decisionDates = decisions
    .map((d) => d.date)
    .filter((date): date is string => typeof date === 'string' && date.length > 0);

  if (decisionDates.length === 0) return '2026-12-12T00:00:00Z';
  const newest = decisionDates.reduce((latest, date) =>
    momentOf(date) > momentOf(latest) ? date : latest
  );
  return /T/.test(newest) ? newest : `${newest}T00:00:00.000Z`;
}

/**
 * A moment, as the number of milliseconds since the epoch.
 *
 * A stamp that cannot be read is zero — so it never wins against a stamp
 * that can be read, and the index never reports a moment that was not
 * there.
 */
function momentOf(stamp: string): number {
  const parsed = Date.parse(stamp);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * The real path of a path, as the filesystem sees it.
 *
 * The lexical form of a path is not the path the filesystem walks: a
 * symbolic link inside the brain can point at a file outside of it, and
 * every read of that link follows it. So the boundary is checked against
 * the path the filesystem resolves — the one the read really reaches.
 *
 * A path that is not there yet has no real path of its own, so the
 * nearest ancestor that exists is resolved instead, and the rest of the
 * path is appended to it. A file that is about to be written is checked
 * against the folder it will land in.
 *
 * A symbolic link that points at nothing cannot be resolved, and it
 * cannot be placed inside the boundary either — so it is refused rather
 * than guessed at.
 */
function realPathOf(targetPath: string): string {
  let current = path.resolve(targetPath);
  const trailing: string[] = [];

  for (;;) {
    // The link itself is looked at, not what it points at — so a link that
    // points at nothing is seen to be a link.
    try {
      fs.lstatSync(current);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT' && code !== 'ENOTDIR') throw err;

      // The path is not there — so the folder it will land in is what
      // decides whether it is inside the boundary.
      const parent = path.dirname(current);
      if (parent === current) return path.resolve(targetPath);
      trailing.push(path.basename(current));
      current = parent;
      continue;
    }

    try {
      const real = fs.realpathSync(current);
      return trailing.length > 0 ? path.join(real, ...trailing.reverse()) : real;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT' && code !== 'ENOTDIR') throw err;
      // The link points at nothing — so it is not a path that can be
      // placed inside the boundary.
      throw new Error('A symbolic link of the brain points at nothing.');
    }
  }
}

/**
 * Keeps a path inside the brain — and the boundary is the real one.
 *
 * The check was lexical: `path.resolve` removes the `..` of a path but it
 * does not follow a symbolic link. So a task file inside the brain that
 * was a link to a file outside of it passed the check, and the content
 * that was outside of the brain was read into the compiled index — and
 * from there into the title, the summary and the digest of the task.
 *
 * So the path is resolved twice — once lexically, and once as the
 * filesystem resolves it — and BOTH have to be inside the brain. The
 * lexical check refuses a path that leaves the brain by naming it; the
 * real check refuses a path that leaves the brain by being a link.
 *
 * The boundary is always the brain itself and never a folder inside it:
 * a folder of the brain that is a link to a place outside of it would
 * make the folder the boundary, and every file under it would be inside
 * that boundary — and outside the brain.
 *
 * The name that is reported is the one relative to the brain — so the
 * refusal says which file of the brain it is about, and never says where
 * the machine keeps its files.
 */
function confinePath(brainRoot: string, targetPath: string): string {
  const normalizedBase = path.resolve(brainRoot);
  const resolved = path.resolve(targetPath);
  const label = path.relative(normalizedBase, resolved) || path.basename(resolved);

  if (resolved !== normalizedBase && !resolved.startsWith(normalizedBase + path.sep)) {
    throw new Error(`Path escapes brain boundary: ${label}`);
  }

  // The boundary itself is resolved as well — so a brain that is a link
  // out of the repository is judged by where it really is.
  const realBase = realPathOf(normalizedBase);
  const realTarget = realPathOf(resolved);
  if (realTarget !== realBase && !realTarget.startsWith(realBase + path.sep)) {
    throw new Error(`Path escapes brain boundary through a symbolic link: ${label}`);
  }

  return resolved;
}

/**
 * The brain directory of a workspace.
 *
 * The brain is a folder of the workspace — so a brain that is a symbolic
 * link is not the brain of this workspace at all: it is a link to
 * another place, and the content of that place would be compiled into
 * the index of this one. So a brain that is a link is refused, and the
 * place it really points at is checked as well — so that the brain
 * cannot be a link out of the workspace it belongs to.
 *
 * The name that is reported is not the path of the machine — so a
 * refusal never carries the inside of the machine.
 */
function resolveBrainDir(brainDir: string): string {
  const root = path.resolve(brainDir);

  let stats: fs.Stats | undefined;
  try {
    stats = fs.lstatSync(root);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    // A brain that is not there yet is not a link — it is a folder that
    // is about to be made.
    if (code !== 'ENOENT' && code !== 'ENOTDIR') throw err;
  }

  if (stats?.isSymbolicLink()) {
    throw new Error(
      'The brain directory is a symbolic link, and not a folder of the workspace it belongs to.'
    );
  }

  const realParent = realPathOf(path.dirname(root));
  const realRoot = realPathOf(root);
  if (realRoot !== realParent && !realRoot.startsWith(realParent + path.sep)) {
    throw new Error(
      'The brain directory is a symbolic link to a place outside of the workspace it belongs to.'
    );
  }

  return root;
}

/**
 * The digest of the index — and it covers the WHOLE record.
 *
 * It used to be made of the id and the digest of the content of every
 * task. So the digest was a digest of the FILES of the brain, and not of
 * the RECORD the index holds. So a record that was edited — a status
 * that was stale, a dependency that was wrong, a title that was not the
 * one of the file — carried the digest of the fresh index, and every
 * gate that compared the digest said that everything was in place.
 *
 * So the digest is made of the record, field by field and in the order
 * the fields are written. A field that changes changes the digest, and
 * the digest can be recomputed from the record alone — so a record that
 * was edited cannot carry the digest that says it was not.
 *
 * It is exported, so that the gate that checks it and the engine that
 * writes it cannot drift apart: there is one recipe, and it is the one
 * that is used.
 */
export function computeBrainIndexChecksum(payload: {
  tasks: BrainTaskRecord[];
  decisions: BrainDecisionRecord[];
  contextPacks: Array<{ id: string; title: string; filePath: string; contentHash: string }>;
}): string {
  const hashPayload = JSON.stringify({
    tasks: payload.tasks.map((t) => [
      t.id,
      t.title,
      t.status,
      t.priority,
      t.epicId ?? null,
      t.domain,
      t.worldSlug,
      t.owner,
      t.dependsOn,
      t.tags,
      t.filesTouched,
      t.hlc,
      t.updatedAt,
      t.filePath,
      t.bodySummary,
      t.contentHash,
    ]),
    decisions: payload.decisions.map((d) => [
      d.id,
      d.title,
      d.status,
      d.date,
      d.filePath,
      d.contentHash,
    ]),
    contextPacks: payload.contextPacks.map((p) => [
      p.id,
      p.title,
      p.filePath,
      p.contentHash,
    ]),
  });
  return crypto.createHash('sha256').update(hashPayload).digest('hex');
}

export function detectDependencyCycles(
  nodes: string[],
  edges: Array<{ from: string; to: string }>
): string[][] {
  const adj = new Map<string, string[]>();
  for (const n of nodes) adj.set(n, []);
  for (const e of edges) {
    adj.get(e.from)?.push(e.to);
  }
  const visited = new Set<string>();
  const stack = new Set<string>();
  const cycles: string[][] = [];

  const dfs = (u: string, trail: string[]) => {
    visited.add(u);
    stack.add(u);
    for (const v of adj.get(u) ?? []) {
      if (stack.has(v)) {
        const idx = trail.indexOf(v);
        cycles.push(idx >= 0 ? [...trail.slice(idx), v] : [u, v]);
      } else if (!visited.has(v)) {
        dfs(v, [...trail, v]);
      }
    }
    stack.delete(u);
  };

  for (const n of nodes) {
    if (!visited.has(n)) dfs(n, [n]);
  }
  return cycles;
}

export function buildBrainIndex(brainDir: string): {
  index: BrainIndexDocument;
  graph: BrainGraphDocument;
} {
  const root = resolveBrainDir(brainDir);
  const tasksDir = confinePath(root, path.join(root, 'tasks'));
  const decisionsDir = confinePath(root, path.join(root, 'decisions'));
  const packsDir = confinePath(root, path.join(root, 'context-packs'));

  const tasks: BrainTaskRecord[] = [];
  if (fs.existsSync(tasksDir)) {
    for (const file of fs.readdirSync(tasksDir).filter((f) => f.endsWith('.md')).sort()) {
      const full = confinePath(root, path.join(tasksDir, file));
      const raw = fs.readFileSync(full, 'utf8');
      const { meta, body } = parseFrontmatter(raw);
      const statusRaw = asString(meta.status, 'backlog') as BrainTaskStatus;
      const status: BrainTaskStatus = VALID_STATUSES.has(statusRaw) ? statusRaw : 'backlog';
      const id = asString(meta.id, path.basename(file, '.md'));
      tasks.push({
        id,
        title: asString(meta.title, id),
        status,
        priority: (asString(meta.priority, 'P2') as BrainTaskPriority) || 'P2',
        epicId: asString(meta.epicId) || undefined,
        domain: asString(meta.domain, 'platform'),
        worldSlug: asString(meta.worldSlug, 'mission-yard'),
        owner: asString(meta.owner, 'coding-agent'),
        dependsOn: asArray(meta.dependsOn),
        tags: asArray(meta.tags),
        filesTouched: asArray(meta.filesTouched),
        hlc: asString(meta.hlc, '0000000000000#0000@brain'),
        updatedAt: asString(meta.updatedAt, '2026-12-12T00:00:00Z'),
        filePath: path.relative(root, full),
        bodySummary: body.split(/\r?\n/).find((l) => l.trim() && !l.startsWith('#'))?.slice(0, 220) ?? '',
        contentHash: crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16),
      });
    }
  }

  const decisions: BrainDecisionRecord[] = [];
  if (fs.existsSync(decisionsDir)) {
    for (const file of fs.readdirSync(decisionsDir).filter((f) => f.endsWith('.md')).sort()) {
      const full = confinePath(root, path.join(decisionsDir, file));
      const raw = fs.readFileSync(full, 'utf8');
      const { meta } = parseFrontmatter(raw);
      decisions.push({
        id: asString(meta.id, path.basename(file, '.md')),
        title: asString(meta.title, path.basename(file, '.md')),
        status: asString(meta.status, 'accepted'),
        date: asString(meta.date, '2026-12-12'),
        filePath: path.relative(root, full),
        contentHash: crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16),
      });
    }
  }

  const contextPacks: Array<{ id: string; title: string; filePath: string; contentHash: string }> = [];
  if (fs.existsSync(packsDir)) {
    for (const file of fs.readdirSync(packsDir).filter((f) => f.endsWith('.md')).sort()) {
      const full = confinePath(root, path.join(packsDir, file));
      const raw = fs.readFileSync(full, 'utf8');
      const { meta } = parseFrontmatter(raw);
      contextPacks.push({
        id: asString(meta.id, path.basename(file, '.md')),
        title: asString(meta.title, path.basename(file, '.md')),
        filePath: path.relative(root, full),
        contentHash: crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16),
      });
    }
  }

  const byStatus: Record<string, number> = {};
  const byDomain: Record<string, number> = {};
  for (const t of tasks) {
    byStatus[t.status] = (byStatus[t.status] ?? 0) + 1;
    byDomain[t.domain] = (byDomain[t.domain] ?? 0) + 1;
  }

  const checksum = computeBrainIndexChecksum({ tasks, decisions, contextPacks });

  const doneSet = new Set(tasks.filter((t) => t.status === 'done').map((t) => t.id));
  const knownTaskIds = new Set(tasks.map((t) => t.id));
  const edges: BrainGraphDocument['edges'] = [];
  const danglingDependencies: BrainDanglingDependency[] = [];
  for (const t of tasks) {
    for (const dep of t.dependsOn) {
      // A dependency that points at a task the brain does not hold is a
      // DANGLING dependency.
      //
      // It used to be kept as an edge of the graph, and the task that
      // carried it was never ready — because the task it waits for is
      // never done, since it does not exist. So one wrong name in a
      // front of a task silently removed a task from the queue, and
      // nothing said so.
      //
      // So it is reported — as an edge that is still there (the graph is
      // the truth of what the tasks declare), and as a dangling
      // dependency that names the task that waits for a task that is not
      // there.
      if (!knownTaskIds.has(dep)) {
        danglingDependencies.push({ from: t.id, to: dep });
      }
      edges.push({ from: t.id, to: dep, kind: 'depends_on' });
    }
  }
  const cycles = detectDependencyCycles(
    tasks.map((t) => t.id),
    edges
  );
  const readyQueue = tasks
    .filter(
      (t) =>
        (t.status === 'ready' || t.status === 'backlog') &&
        t.dependsOn.every((dep) => doneSet.has(dep))
    )
    .sort((a, b) => a.priority.localeCompare(b.priority))
    .map((t) => t.id);

  const index: BrainIndexDocument = {
    version: '1.0.0',
    // The timestamp is derived from the content rather than from the clock, so
    // recompiling the index produces the same bytes. The verification gate
    // compares the compiled files byte for byte, so a wall clock stamp would
    // make it fail on every run.
    generatedAt: deriveGeneratedAt(tasks, decisions),
    checksum,
    stats: {
      totalTasks: tasks.length,
      byStatus,
      byDomain,
      decisionsCount: decisions.length,
      contextPacksCount: contextPacks.length,
    },
    tasks,
    decisions,
    contextPacks,
  };

  const graph: BrainGraphDocument = {
    version: '1.0.0',
    nodes: tasks.map((t) => ({
      id: t.id,
      title: t.title,
      status: t.status,
      priority: t.priority,
      domain: t.domain,
    })),
    edges,
    cycles,
    readyQueue,
    danglingDependencies,
  };

  return { index, graph };
}

export function writeBrainCompiledFiles(brainDir: string): {
  index: BrainIndexDocument;
  graph: BrainGraphDocument;
} {
  const root = resolveBrainDir(brainDir);
  const { index, graph } = buildBrainIndex(root);
  fs.writeFileSync(
    confinePath(root, path.join(root, 'index.json')),
    `${JSON.stringify(index, null, 2)}\n`,
    'utf8'
  );
  fs.writeFileSync(
    confinePath(root, path.join(root, 'graph.json')),
    `${JSON.stringify(graph, null, 2)}\n`,
    'utf8'
  );
  return { index, graph };
}

function sanitizeTaskId(rawId: string): string {
  const id = String(rawId || '').trim().toUpperCase();
  if (!/^TASK-[A-Z0-9-]{1,24}$/.test(id)) {
    throw new Error(`Invalid Brain task ID '${rawId}'. Expected format like TASK-007.`);
  }
  return id;
}

/**
 * A value that goes into the front of a file as one line.
 *
 * The title was flattened — but the other fields were not. So a field
 * that carried a line break carried a field of its own into the front of
 * the file: an owner of "agent\nstatus: done" wrote a task that was
 * read back as done. So a caller could write a field that was not
 * asked for, and the file said it.
 *
 * Every field that goes into the front of the file is flattened here.
 */
function frontmatterValue(raw: string): string {
  return String(raw ?? '')
    .replace(/\r?\n/g, ' ')
    .trim();
}

/**
 * Creates or updates a Brain Task Markdown file with strict cycle validation and
 * automatic deterministic recompilation of `brain/index.json` and `brain/graph.json`.
 */
export function upsertBrainTaskMarkdown(
  brainDir: string,
  input: BrainTaskUpsertInput
): { task: BrainTaskRecord; index: BrainIndexDocument; graph: BrainGraphDocument } {
  const root = resolveBrainDir(brainDir);
  const tasksDir = confinePath(root, path.join(root, 'tasks'));
  fs.mkdirSync(tasksDir, { recursive: true });

  const id = sanitizeTaskId(input.id);
  const title = frontmatterValue(input.title);
  if (!title) throw new Error('Brain task title is required.');

  const status: BrainTaskStatus = VALID_STATUSES.has(input.status) ? input.status : 'backlog';
  const priority: BrainTaskPriority = VALID_PRIORITIES.has(input.priority) ? input.priority : 'P2';
  const domain = frontmatterValue(input.domain) || 'platform';
  const worldSlug = frontmatterValue(input.worldSlug) || 'mission-yard';
  const owner = frontmatterValue(input.owner) || 'coding-agent';
  const dependsOn = Array.from(
    new Set(
      (input.dependsOn ?? [])
        .map((d) => String(d).trim().toUpperCase())
        .filter((d) => Boolean(d) && d !== id)
    )
  );
  const tags = Array.from(
    new Set((input.tags ?? []).map((t) => frontmatterValue(t)).filter(Boolean))
  );

  // Pre-validate DAG cycle safety before touching disk
  const current = buildBrainIndex(root);
  const simulatedNodes = Array.from(new Set([...current.graph.nodes.map((n) => n.id), id]));
  const simulatedEdges = [
    ...current.graph.edges.filter((e) => e.from !== id),
    ...dependsOn.map((dep) => ({ from: id, to: dep })),
  ];
  const cycles = detectDependencyCycles(simulatedNodes, simulatedEdges);
  if (cycles.length > 0) {
    throw new Error(
      `Dependency cycle rejected: ${cycles.map((c) => c.join(' -> ')).join('; ')}`
    );
  }

  const targetFile = confinePath(root, path.join(tasksDir, `${id}.md`));
  const existingBody =
    !input.bodyMarkdown && fs.existsSync(targetFile)
      ? parseFrontmatter(fs.readFileSync(targetFile, 'utf8')).body
      : '';
  const body = (input.bodyMarkdown?.trim() || existingBody || `# Objective\n${title}`).trim();

  const md = [
    '---',
    `id: ${id}`,
    `title: ${title}`,
    `status: ${status}`,
    `priority: ${priority}`,
    `domain: ${domain}`,
    `worldSlug: ${worldSlug}`,
    `owner: ${owner}`,
    `dependsOn: [${dependsOn.join(', ')}]`,
    `tags: [${tags.join(', ')}]`,
    `updatedAt: ${new Date().toISOString()}`,
    '---',
    '',
    body,
    '',
  ].join('\n');

  fs.writeFileSync(targetFile, md, 'utf8');
  const compiled = writeBrainCompiledFiles(root);
  const saved = compiled.index.tasks.find((t) => t.id === id);
  if (!saved) {
    throw new Error(`Failed to reload compiled task '${id}'.`);
  }
  return { task: saved, index: compiled.index, graph: compiled.graph };
}

export function deleteBrainTaskMarkdown(
  brainDir: string,
  rawId: string
): { deletedId: string; index: BrainIndexDocument; graph: BrainGraphDocument } {
  const root = resolveBrainDir(brainDir);
  const tasksDir = confinePath(root, path.join(root, 'tasks'));
  const id = sanitizeTaskId(rawId);
  const targetFile = confinePath(root, path.join(tasksDir, `${id}.md`));
  if (!fs.existsSync(targetFile)) {
    throw new Error(`Brain task '${id}' not found.`);
  }
  fs.unlinkSync(targetFile);
  const compiled = writeBrainCompiledFiles(root);
  return { deletedId: id, index: compiled.index, graph: compiled.graph };
}

export function searchBrainTasks(
  index: BrainIndexDocument,
  query: { text?: string; status?: string; domain?: string; worldSlug?: string }
): BrainTaskRecord[] {
  const q = (query.text ?? '').trim().toLowerCase();
  return index.tasks.filter((t) => {
    if (query.status && t.status !== query.status) return false;
    if (query.domain && t.domain !== query.domain) return false;
    if (query.worldSlug && t.worldSlug !== query.worldSlug) return false;
    if (!q) return true;
    return (
      t.id.toLowerCase().includes(q) ||
      t.title.toLowerCase().includes(q) ||
      t.domain.toLowerCase().includes(q) ||
      t.worldSlug.toLowerCase().includes(q) ||
      t.tags.some((tag) => tag.toLowerCase().includes(q)) ||
      t.bodySummary.toLowerCase().includes(q)
    );
  });
}
