import fs from 'node:fs';
import path from 'node:path';

/**
 * The root of the monorepo, as a boundary for the paths that are read.
 *
 * The index of the workspace walks the tree of the repository and reads the
 * files it finds. The paths it walks come from the registry of the
 * workspace — and a registry is a document, so a document that names a
 * path can name any path at all.
 *
 * `path.resolve` alone is not a confinement check. It answers where a path
 * points *lexically*, and a symlink inside the repository can point
 * anywhere at all — so the file it names is read, and it is read as if it
 * were a part of the repository. So every candidate is resolved through
 * `realpath` (for the paths that exist) and checked against the *real*
 * root, and a path that leaves the root is refused.
 *
 * This is the same rule the coding agent's sandbox holds, and it lives
 * here so that the tools of the repository share one answer.
 */

/** The outcome of asking whether a path may be read. */
export type PathConfinement =
  | { ok: true; path: string }
  | { ok: false; reason: string };

/**
 * The root, with every symlink of it resolved.
 *
 * The root of a repository is often itself a symlink — a checkout that
 * lives under a link, a workspace folder that is pointed at from
 * somewhere else. So the root is resolved once, and every candidate is
 * compared against the resolved root — otherwise the comparison is made
 * between two different names for the same place, and the check says
 * "outside" about a path that is inside.
 */
export function realRoot(rootDir: string): string {
  const resolved = path.resolve(rootDir);
  let real = resolved;
  try {
    real = fs.realpathSync(resolved);
  } catch {
    // A root that is not there cannot be resolved. The lexical root is
    // used instead, and the containment check below decides.
  }
  return real.endsWith(path.sep) ? real.slice(0, -1) : real;
}

/**
 * The real path of a candidate, or null when it cannot be resolved.
 *
 * The nearest existing ancestor is resolved and the rest of the path is
 * appended to it, so a file that does not exist yet still gets a real
 * target — a path that does not exist cannot be read anyway, but the
 * answer must not be a guess.
 */
export function realPathOf(absPath: string): string | null {
  let current = path.resolve(absPath);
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

/**
 * Where a path points, when the path is a symlink.
 *
 * The link is read with `lstat` and not with `stat` — `stat` follows the
 * link, so a link whose target is not there is said to be nothing at all.
 */
export function symlinkTargetOf(absPath: string): string | null {
  try {
    const info = fs.lstatSync(absPath);
    return info.isSymbolicLink() ? fs.readlinkSync(absPath) : null;
  } catch {
    // The path is not there, so it is not a symlink.
    return null;
  }
}

/** Whether a path is the root itself or lies under it. */
export function isInside(root: string, candidate: string): boolean {
  return candidate === root || candidate.startsWith(root + path.sep);
}

/**
 * Asks whether a path may be read, and answers with the path itself.
 *
 * The path is resolved first, so `..` and a relative path are answered
 * with the place they point at. Then the real path is checked, so a
 * symlink cannot carry a read out of the repository — and the check is
 * made against the *real* root, so a repository that is itself a symlink
 * is not mistaken for one that lies outside itself.
 *
 * And a symlink of its own is refused when it points out of the
 * repository, even when its target does not exist — because a read
 * through such a link lands wherever the link points.
 */
export function confineToRoot(rootDir: string, candidatePath: string): PathConfinement {
  const lexicalRoot = path.resolve(rootDir);
  const root = realRoot(lexicalRoot);
  const resolved = path.resolve(lexicalRoot, candidatePath);

  // The real path of the candidate — the link is followed, so the target
  // is what is checked. A path that cannot be resolved at all is taken
  // as it is, and the lexical check below decides.
  const real = realPathOf(resolved) ?? resolved;

  if (!isInside(root, real)) {
    return {
      ok: false,
      reason: `the path '${candidatePath}' resolves to '${real}', which is outside the repository`,
    };
  }

  // A symlink of its own is refused when it points out of the
  // repository. The check of the real path above cannot catch a link
  // whose target does not exist — there is nothing to resolve.
  const linkTarget = symlinkTargetOf(resolved);
  if (linkTarget !== null) {
    const absoluteTarget = path.resolve(path.dirname(resolved), linkTarget);
    const resolvedTarget = realPathOf(absoluteTarget) ?? absoluteTarget;
    if (!isInside(root, resolvedTarget)) {
      return {
        ok: false,
        reason: `the path '${candidatePath}' is a symlink to '${resolvedTarget}', which is outside the repository`,
      };
    }
  }

  return { ok: true, path: resolved };
}
