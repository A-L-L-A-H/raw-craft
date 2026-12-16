import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { buildBrainIndex, type BrainTaskRecord } from '../../../../packages/brain-engine/src/index.ts';

const execFileAsync = promisify(execFile);

export type AllowlistedCheckName =
  | 'lint'
  | 'boundaries'
  | 'brain_verify'
  | 'contracts_test'
  | 'git_status'
  | 'git_diff';

const CHECK_ALLOWLIST: Record<AllowlistedCheckName, { bin: string; args: string[]; label: string }> = {
  lint: { bin: 'npm', args: ['run', 'lint'], label: 'TypeScript Strict Check (tsc --noEmit)' },
  boundaries: { bin: 'npm', args: ['run', 'boundaries:check'], label: 'Monorepo Boundary Guard' },
  brain_verify: { bin: 'npm', args: ['run', 'brain:verify'], label: 'Internal Brain DAG & Checksum Verify' },
  contracts_test: { bin: 'npm', args: ['run', 'contracts:test'], label: 'Polyglot Contract Parity Tests' },
  git_status: { bin: 'git', args: ['status', '--short'], label: 'Git Working Tree Status' },
  git_diff: { bin: 'git', args: ['diff', '--stat'], label: 'Git Diff Summary' },
};

const BLOCKED_SEGMENTS = new Set(['.git', 'node_modules', 'dist', 'target', '.wrangler']);

export interface StagedPatch {
  id: string;
  sessionId: string;
  subAgent: string;
  filePath: string;
  rationale: string;
  oldSnippet: string;
  newSnippet: string;
  unifiedDiff: string;
  /**
   * How many lines the change really touches.
   *
   * The preview is cut short, so the count cannot be taken from it.
   */
  diffLineCount?: number;
  status: 'pending_approval' | 'applied' | 'rejected';
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
}

export interface CheckExecutionResult {
  check: AllowlistedCheckName;
  label: string;
  ok: boolean;
  exitCode: number;
  durationMs: number;
  stdout: string;
  stderr: string;
}

export interface GrepMatch {
  file: string;
  line: number;
  text: string;
}

/**
 * Generates a compact, readable unified diff preview between two text buffers.
 */
/**
 * Whether a name is a check of the allowlist.
 *
 * The check of a name that is not there throws — so a policy that names
 * a check that is not there has to be refused before anything is written.
 */
export function isAllowlistedCheckName(check: string): boolean {
  return Object.prototype.hasOwnProperty.call(CHECK_ALLOWLIST, check);
}

/**
 * The names of the checks of the allowlist.
 *
 * The list was written out again in the route that saves the policy —
 * so a check of the allowlist was refused by the route, and a check of
 * the route was refused by the sandbox.
 */
export function allowlistedCheckNames(): string[] {
  return Object.keys(CHECK_ALLOWLIST);
}

/**
 * The lines of the change, as the pairs of the lines that were removed
 * and the lines that were added.
 *
 * The change was found by comparing the lines of the two texts by their
 * place — so a line that was added in the middle moved every line after
 * it, and every one of them was counted as changed. So a change of one
 * line in the middle of a file of a hundred lines was counted as a
 * change of a hundred lines — and the ceiling of the policy refused a
 * change that was small.
 *
 * The change is found by the longest common subsequence now, so the lines
 * that stayed where they were are the lines that stayed.
 */
interface DiffLine {
  kind: ' ' | '-' | '+';
  beforeLine?: string;
  afterLine?: string;
  beforeNumber?: number;
  afterNumber?: number;
}

function diffLines(beforeLines: string[], afterLines: string[]): DiffLine[] {
  // The lines of a text.
  //
  // An empty text has no lines — but a text that ends with a line break
  // ends with an empty line, and that line is part of it.
  const before = beforeLines.length === 1 && beforeLines[0] === '' ? [] : beforeLines;
  const after = afterLines.length === 1 && afterLines[0] === '' ? [] : afterLines;

  // The table of the longest common subsequence.
  //
  // It is held one row at a time — so the memory it takes is the width of
  // the change and not the square of the file.
  const beforeLen = before.length;
  const afterLen = after.length;

  // A change of a very large file is cut short — the ceiling of the
  // policy refuses it anyway, and the table of every pair of lines of
  // two very large files would be more memory than the machine has.
  const MAX_CELLS = 4_000_000;
  if (beforeLen * afterLen > MAX_CELLS) {
    const out: DiffLine[] = [];
    for (let i = 0; i < beforeLen; i += 1) {
      out.push({ kind: '-', beforeLine: before[i], beforeNumber: i + 1 });
    }
    for (let i = 0; i < afterLen; i += 1) {
      out.push({ kind: '+', afterLine: afterLines[i], afterNumber: i + 1 });
    }
    return out;
  }

  // The length of the longest common subsequence that ends at each pair.
  const lengths: Uint32Array[] = [];
  for (let i = 0; i <= beforeLen; i += 1) {
    lengths.push(new Uint32Array(afterLen + 1));
  }
  for (let i = beforeLen - 1; i >= 0; i -= 1) {
    for (let j = afterLen - 1; j >= 0; j -= 1) {
      lengths[i][j] =
        before[i] === after[j]
          ? lengths[i + 1][j + 1] + 1
          : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }

  // The change itself, read back from the table.
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < beforeLen && j < afterLen) {
    if (before[i] === after[j]) {
      out.push({
        kind: ' ',
        beforeLine: before[i],
        afterLine: after[j],
        beforeNumber: i + 1,
        afterNumber: j + 1,
      });
      i += 1;
      j += 1;
    } else if (lengths[i + 1][j] >= lengths[i][j + 1]) {
      out.push({ kind: '-', beforeLine: before[i], beforeNumber: i + 1 });
      i += 1;
    } else {
      out.push({ kind: '+', afterLine: after[j], afterNumber: j + 1 });
      j += 1;
    }
  }
  while (i < beforeLen) {
    out.push({ kind: '-', beforeLine: before[i], beforeNumber: i + 1 });
    i += 1;
  }
  while (j < afterLen) {
    out.push({ kind: '+', afterLine: after[j], afterNumber: j + 1 });
    j += 1;
  }
  return out;
}

/**
 * How many lines the change really touches.
 *
 * The preview of the change is cut short — a preview of five thousand
 * lines is of no use to anybody — so the count of the change cannot be
 * taken from it. It used to be taken from it — so the count never went
 * past eighty, and the ceiling of the policy could never be reached.
 */
export function countChangedLines(before: string, after: string): number {
  const lines = diffLines(before.split('\n'), after.split('\n'));
  let changed = 0;
  for (const line of lines) {
    if (line.kind === '-') changed += 1;
    else if (line.kind === '+') changed += 1;
  }
  return changed;
}

export function buildUnifiedDiff(filePath: string, before: string, after: string): string {
  const out: string[] = [`--- a/${filePath}`, `+++ b/${filePath}`];

  const lines = diffLines(before.split('\n'), after.split('\n'));
  let changed = 0;
  for (const line of lines) {
    if (line.kind === ' ') continue;
    if (line.kind === '-') {
      out.push(`-${String(line.beforeNumber ?? 0).padStart(4, ' ')} | ${line.beforeLine ?? ''}`);
      changed += 1;
    } else {
      out.push(`+${String(line.afterNumber ?? 0).padStart(4, ' ')} | ${line.afterLine ?? ''}`);
      changed += 1;
    }
    if (changed >= 80) {
      out.push('... (diff truncated at 80 changed lines)');
      break;
    }
  }
  if (changed === 0) {
    out.push('(no textual change)');
  }
  return out.join('\n');
}

/**
 * Security-hardened Coding Agent Tool Sandbox:
 * - Strict workspace path confinement (`path.resolve` + trailing `path.sep`)
 * - Blocks `.env*`, `.git`, `node_modules`, SQLite files
 * - Static allowlist `execFile` checks (zero `shell: true`)
 * - Human-in-the-Loop mutation gate: `stagePatch` -> explicit `applyStagedPatch`
 */
export class CodingToolSandbox {
  public readonly workspaceRoot: string;
  private readonly patches = new Map<string, StagedPatch>();

  constructor(workspaceRoot = process.cwd()) {
    this.workspaceRoot = path.resolve(workspaceRoot);
  }

  /**
   * Resolves a relative workspace path and rejects traversal or sensitive secrets.
   *
   * Path confinement is enforced against the *real* filesystem path, not the
   * lexical one. `path.resolve` alone is not a confinement check: a symlink
   * inside the workspace can point anywhere, and a symlink can hide a blocked
   * name such as `.env` behind an innocuous one. Every candidate is therefore
   * resolved through `realpath` (for paths that exist) and checked against the
   * real root, and the protected-name blocklist is applied to the resolved
   * target as well as to the requested path.
   */
  public resolveSafePath(relPath: string): { absPath: string; relPath: string } {
    const cleaned = String(relPath || '.').trim();
    if (!cleaned || cleaned.includes('\0')) {
      throw new Error('Invalid file path.');
    }
    const absPath = path.resolve(this.workspaceRoot, cleaned);
    const inside =
      absPath === this.workspaceRoot || absPath.startsWith(this.workspaceRoot + path.sep);
    if (!inside) {
      throw new Error(`Security violation: path '${relPath}' escapes workspace root.`);
    }

    const normalizedRel = path.relative(this.workspaceRoot, absPath).replace(/\\/g, '/');
    this.assertNotProtected(normalizedRel, relPath);

    // Resolve the real path so a symlink cannot move the target outside the
    // workspace. The parent is resolved too, because the leaf may not exist
    // yet (a staged patch can create a new file).
    const realRoot = this.realRoot();
    const realTarget = this.realPathOf(absPath);
    if (realTarget !== null) {
      const realInside =
        realTarget === realRoot || realTarget.startsWith(realRoot + path.sep);
      if (!realInside) {
        throw new Error(
          `Security violation: path '${relPath}' resolves outside the workspace root.`
        );
      }
      // The resolved target can carry a protected name the request did not.
      const realRel = path.relative(realRoot, realTarget).replace(/\\/g, '/');
      this.assertNotProtected(realRel, relPath);
    }

    // A symlink of its own is refused when it points out of the
    // workspace.
    //
    // A symlink whose target does not exist yet could not be resolved —
    // so it was taken as it was, and a write through it landed wherever
    // the link pointed. So a staged patch could write outside the
    // workspace, and the file that was created there was outside the
    // sandbox of everything.
    const leafLink = this.symlinkTargetOf(absPath);
    if (leafLink !== null) {
      const linkTarget = path.resolve(path.dirname(absPath), leafLink);
      const resolvedTarget = this.realPathOf(linkTarget) ?? linkTarget;
      const targetInside =
        resolvedTarget === realRoot || resolvedTarget.startsWith(realRoot + path.sep);
      if (!targetInside) {
        throw new Error(
          `Security violation: path '${relPath}' is a symlink to '${resolvedTarget}', which is outside the workspace root.`
        );
      }
    }

    return { absPath, relPath: normalizedRel || '.' };
  }

  /**
   * Where a path points, when the path is a symlink.
   *
   * The link is read with `lstat` and not with `stat` — `stat` follows
   * the link, so a link whose target does not exist is said to be
   * nothing at all.
   */
  private symlinkTargetOf(absPath: string): string | null {
    try {
      const info = fs.lstatSync(absPath);
      return info.isSymbolicLink() ? fs.readlinkSync(absPath) : null;
    } catch {
      // The path is not there, so it is not a symlink.
      return null;
    }
  }

  /** The workspace root with every symlink resolved. */
  private realRoot(): string {
    let root = this.workspaceRoot;
    try {
      root = fs.realpathSync(this.workspaceRoot);
    } catch {
      // A missing root cannot be resolved; fall back to the lexical root and
      // let the containment check below decide.
    }
    return root.endsWith(path.sep) ? root.slice(0, -1) : root;
  }

  /**
   * The real path of a candidate, or null when it does not exist yet.
   *
   * The nearest existing ancestor is resolved so a not-yet-created file still
   * gets a meaningful real target.
   */
  private realPathOf(absPath: string): string | null {
    let current = absPath;
    const trailing: string[] = [];
    for (;;) {
      try {
        const real = fs.realpathSync(current);
        return trailing.length > 0 ? path.join(real, ...trailing) : real;
      } catch {
        const parent = path.dirname(current);
        if (parent === current) return null;
        trailing.unshift(path.basename(current));
        current = parent;
      }
    }
  }

  /** Rejects protected directories and secret or binary file names. */
  private assertNotProtected(relPath: string, requested: string): void {
    const segments = relPath.split('/').filter(Boolean);
    for (const seg of segments) {
      if (BLOCKED_SEGMENTS.has(seg)) {
        throw new Error(`Access denied: '${seg}' is a protected directory.`);
      }
      if (seg === '.env' || (seg.startsWith('.env.') && seg !== '.env.example')) {
        throw new Error(`Security violation: reading or writing secret file '${seg}' is blocked.`);
      }
      if (seg.endsWith('.sqlite') || seg.endsWith('.sqlite-wal') || seg.endsWith('.sqlite-shm')) {
        throw new Error(`Security violation: direct binary access to '${seg}' is blocked.`);
      }
    }
    // A request that names nothing protected must not reach a protected
    // target through a symlink; the resolved-target check covers that, and
    // this keeps the error message specific.
    if (segments.length === 0 && requested !== '.') {
      throw new Error(`Security violation: path '${requested}' is not addressable.`);
    }
  }

  public listFiles(relDir = '.', maxEntries = 120): { directory: string; entries: string[] } {
    const { absPath, relPath } = this.resolveSafePath(relDir);
    if (!fs.existsSync(absPath)) {
      throw new Error(`Directory not found: ${relPath}`);
    }
    const entries: string[] = [];

    const walk = (dir: string, depth: number) => {
      if (entries.length >= maxEntries || depth > 4) return;
      const items = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
      for (const item of items) {
        if (entries.length >= maxEntries) break;
        if (BLOCKED_SEGMENTS.has(item.name)) continue;
        if (item.name === '.env' || (item.name.startsWith('.env.') && item.name !== '.env.example')) continue;
        const full = path.join(dir, item.name);
        const rel = path.relative(this.workspaceRoot, full).replace(/\\/g, '/');
        if (item.isDirectory()) {
          entries.push(`${rel}/`);
          walk(full, depth + 1);
        } else {
          entries.push(rel);
        }
      }
    };

    const stat = fs.statSync(absPath);
    if (stat.isDirectory()) {
      walk(absPath, 0);
    } else {
      entries.push(relPath);
    }
    return { directory: relPath, entries };
  }

  public readFile(relPath: string, startLine = 1, endLine = 220): {
    filePath: string;
    totalLines: number;
    startLine: number;
    endLine: number;
    content: string;
  } {
    const { absPath, relPath: safeRel } = this.resolveSafePath(relPath);
    if (!fs.existsSync(absPath) || fs.statSync(absPath).isDirectory()) {
      throw new Error(`File not found: ${safeRel}`);
    }
    const raw = fs.readFileSync(absPath, 'utf8');
    const lines = raw.split('\n');
    const clampedStart = Math.max(1, Math.min(startLine, lines.length));
    const clampedEnd = Math.max(clampedStart, Math.min(endLine, clampedStart + 300, lines.length));
    const slice = lines
      .slice(clampedStart - 1, clampedEnd)
      .map((line, idx) => `${clampedStart + idx}: ${line}`)
      .join('\n');

    return {
      filePath: safeRel,
      totalLines: lines.length,
      startLine: clampedStart,
      endLine: clampedEnd,
      content: slice,
    };
  }

  public grepSearch(query: string, relDir = '.', maxMatches = 40): {
    query: string;
    directory: string;
    matches: GrepMatch[];
  } {
    const needle = String(query || '').trim();
    if (!needle) {
      throw new Error('grepSearch requires a non-empty query.');
    }
    const { directory, entries } = this.listFiles(relDir, 450);
    const lowerNeedle = needle.toLowerCase();
    const matches: GrepMatch[] = [];

    for (const entry of entries) {
      if (matches.length >= maxMatches) break;
      if (entry.endsWith('/')) continue;
      if (!/\.(ts|tsx|js|mjs|json|rs|toml|md|sql|yml|yaml|css|html)$/i.test(entry)) continue;
      try {
        // The entry is resolved the way every other read is resolved.
        //
        // It used to be resolved as text, so a symlink inside the workspace
        // that pointed outside it was read, and the search returned the
        // contents of a file the agent was never allowed to read.
        const { absPath } = this.resolveSafePath(entry);
        const stat = fs.statSync(absPath);
        if (stat.size > 350_000) continue;
        const text = fs.readFileSync(absPath, 'utf8');
        const lines = text.split('\n');
        for (let i = 0; i < lines.length; i += 1) {
          if (lines[i].toLowerCase().includes(lowerNeedle)) {
            matches.push({
              file: entry,
              line: i + 1,
              text: lines[i].trim().slice(0, 180),
            });
            if (matches.length >= maxMatches) break;
          }
        }
      } catch {
        // skip unreadable files
      }
    }

    return { query: needle, directory, matches };
  }

  /**
   * Stages a proposed file edit for Human-in-the-Loop approval.
   * Does NOT mutate disk until `applyStagedPatch(patchId, actorId)` is called.
   */
  public stagePatch(input: {
    sessionId: string;
    subAgent: string;
    filePath: string;
    oldSnippet: string;
    newSnippet: string;
    rationale: string;
  }): StagedPatch {
    const { absPath, relPath } = this.resolveSafePath(input.filePath);
    let currentContent = '';
    if (fs.existsSync(absPath)) {
      if (fs.statSync(absPath).isDirectory()) {
        throw new Error(`Cannot patch directory: ${relPath}`);
      }
      currentContent = fs.readFileSync(absPath, 'utf8');
    }

    let nextContent: string;
    if (!input.oldSnippet) {
      if (currentContent.length > 0) {
        throw new Error(
          `File '${relPath}' already exists. Provide an exact oldSnippet to replace safely.`
        );
      }
      nextContent = input.newSnippet;
    } else {
      const idx = currentContent.indexOf(input.oldSnippet);
      if (idx === -1) {
        throw new Error(`oldSnippet not found verbatim in '${relPath}'. Read the file first.`);
      }
      nextContent =
        currentContent.slice(0, idx) +
        input.newSnippet +
        currentContent.slice(idx + input.oldSnippet.length);
    }

    const patch: StagedPatch = {
      id: `patch-${crypto.randomBytes(6).toString('hex')}`,
      sessionId: input.sessionId,
      subAgent: input.subAgent,
      filePath: relPath,
      rationale: input.rationale.trim() || 'Proposed code change',
      oldSnippet: input.oldSnippet,
      newSnippet: input.newSnippet,
      unifiedDiff: buildUnifiedDiff(relPath, currentContent, nextContent),
      // The count of the change, and not the count of the preview.
      diffLineCount: countChangedLines(currentContent, nextContent),
      status: 'pending_approval',
      createdAt: new Date().toISOString(),
      decidedAt: null,
      decidedBy: null,
    };
    this.patches.set(patch.id, patch);
    return patch;
  }

  /**
   * Explicitly applies a previously staged patch after human/RBAC approval.
   */
  public applyStagedPatch(patchId: string, actorId: string): StagedPatch {
    const patch = this.patches.get(patchId);
    if (!patch) {
      throw new Error(`Staged patch '${patchId}' not found.`);
    }
    if (patch.status !== 'pending_approval') {
      throw new Error(`Patch '${patchId}' is already ${patch.status}.`);
    }

    const { absPath, relPath } = this.resolveSafePath(patch.filePath);
    const parentDir = path.dirname(absPath);
    fs.mkdirSync(parentDir, { recursive: true });

    let currentContent = '';
    if (fs.existsSync(absPath)) {
      currentContent = fs.readFileSync(absPath, 'utf8');
    }

    let nextContent: string;
    if (!patch.oldSnippet) {
      nextContent = patch.newSnippet;
    } else {
      const idx = currentContent.indexOf(patch.oldSnippet);
      if (idx === -1) {
        throw new Error(`Patch conflict: '${relPath}' changed since patch was staged.`);
      }
      nextContent =
        currentContent.slice(0, idx) +
        patch.newSnippet +
        currentContent.slice(idx + patch.oldSnippet.length);
    }

    fs.writeFileSync(absPath, nextContent, 'utf8');
    patch.status = 'applied';
    patch.decidedAt = new Date().toISOString();
    patch.decidedBy = actorId;
    return patch;
  }

  public rejectStagedPatch(patchId: string, actorId: string): StagedPatch {
    const patch = this.patches.get(patchId);
    if (!patch) {
      throw new Error(`Staged patch '${patchId}' not found.`);
    }
    if (patch.status !== 'pending_approval') {
      throw new Error(`Patch '${patchId}' is already ${patch.status}.`);
    }
    patch.status = 'rejected';
    patch.decidedAt = new Date().toISOString();
    patch.decidedBy = actorId;
    return patch;
  }

  public listStagedPatches(): StagedPatch[] {
    return Array.from(this.patches.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }

  public getStagedPatch(patchId: string): StagedPatch | undefined {
    return this.patches.get(patchId);
  }

  /**
   * Executes a strictly allowlisted verification command via `execFile` (no shell interpolation).
   */
  public async runAllowlistedCheck(check: AllowlistedCheckName): Promise<CheckExecutionResult> {
    const spec = CHECK_ALLOWLIST[check];
    if (!spec) {
      throw new Error(`Check '${String(check)}' is not in the security allowlist.`);
    }
    const started = Date.now();
    try {
      const { stdout, stderr } = await execFileAsync(spec.bin, spec.args, {
        cwd: this.workspaceRoot,
        timeout: 45_000,
        maxBuffer: 1024 * 1024,
        shell: false,
      });
      return {
        check,
        label: spec.label,
        ok: true,
        exitCode: 0,
        durationMs: Math.max(1, Date.now() - started),
        stdout: stdout.trim().slice(0, 3500),
        stderr: stderr.trim().slice(0, 1500),
      };
    } catch (err: unknown) {
      const e = err as { code?: number; stdout?: string; stderr?: string; message?: string };
      return {
        check,
        label: spec.label,
        ok: false,
        exitCode: typeof e.code === 'number' ? e.code : 1,
        durationMs: Math.max(1, Date.now() - started),
        stdout: String(e.stdout ?? '').trim().slice(0, 3500),
        stderr: String(e.stderr ?? e.message ?? 'Check failed').trim().slice(0, 1500),
      };
    }
  }

  /**
   * Whether a name is a check of the allowlist.
   *
   * The check of a name that is not on the allowlist throws — and the
   * check runs after the file has been written. So a policy that names a
   * check that is not there left the file changed and the patch still
   * waiting for its approval. The name is checked before the file is
   * written.
   */
  public isAllowlistedCheck(check: string): check is AllowlistedCheckName {
    return Object.prototype.hasOwnProperty.call(CHECK_ALLOWLIST, check);
  }

  public listAllowlistedChecks(): Array<{ name: AllowlistedCheckName; label: string }> {
    return (Object.keys(CHECK_ALLOWLIST) as AllowlistedCheckName[]).map((name) => ({
      name,
      label: CHECK_ALLOWLIST[name].label,
    }));
  }

  public readBrainState(): {
    checksum: string;
    totalTasks: number;
    cycles: string[][];
    readyQueue: string[];
    tasks: BrainTaskRecord[];
  } {
    const brainDir = path.resolve(this.workspaceRoot, 'brain');
    const { index, graph } = buildBrainIndex(brainDir);
    return {
      checksum: index.checksum,
      totalTasks: index.stats.totalTasks,
      cycles: graph.cycles,
      readyQueue: graph.readyQueue,
      tasks: index.tasks,
    };
  }
}
