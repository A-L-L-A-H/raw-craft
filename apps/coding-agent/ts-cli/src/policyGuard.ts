import crypto from 'node:crypto';
import type { AllowlistedCheckName } from './toolSandbox.ts';

export interface PolicyGuardConfig {
  protectedReadOnlyGlobs: string[];
  adminOnlyWriteGlobs: string[];
  maxDiffLinesPerPatch: number;
  allowedApprovalRoles: string[];
  autoVerifyOnApprove: boolean;
  autoRollbackOnFail: boolean;
  autoVerifyChecks: AllowlistedCheckName[];
  updatedAt: string;
}

export interface PolicyEvaluationResult {
  allowed: boolean;
  requiresAdmin: boolean;
  diffLineCount: number;
  violations: string[];
  warnings: string[];
  evaluationHash: string;
  evaluatedAt: string;
}

export const DEFAULT_POLICY_GUARD_CONFIG: PolicyGuardConfig = {
  protectedReadOnlyGlobs: [
    '.env',
    '.env.*',
    '.git/**',
    'data/*.sqlite*',
    'contracts/schema-version.json',
  ],
  adminOnlyWriteGlobs: [
    'contracts/**',
    // The types of the contract are the contract — the planes of Rust
    // and of Go are made from them. They were not protected, so a person
    // who is not an administrator could rewrite them.
    'packages/contracts/**',
    'packages/sdk/src/**',
    'crates/**',
    'apps/api/**',
    'apps/control-plane/**',
    'tooling/**',
    'package.json',
  ],
  maxDiffLinesPerPatch: 180,
  allowedApprovalRoles: ['Admin', 'Director', 'Engineer'],
  autoVerifyOnApprove: true,
  autoRollbackOnFail: true,
  autoVerifyChecks: ['boundaries', 'brain_verify'],
  updatedAt: '2026-12-12T00:00:00.000Z',
};

/**
 * Lightweight, safe glob matcher supporting `*`, `**`, and `?` without ReDoS risk.
 */
export function matchPolicyGlob(pattern: string, filePath: string): boolean {
  const normalizedPath = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const normalizedPat = pattern.replace(/\\/g, '/').replace(/^\/+/, '');

  const escaped = normalizedPat
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '__DOUBLE_STAR__')
    .replace(/\*/g, '[^/]*')
    .replace(/__DOUBLE_STAR__/g, '.*')
    .replace(/\?/g, '[^/]');

  const regex = new RegExp(`^${escaped}$`, 'i');
  return regex.test(normalizedPath);
}

export function countDiffLines(unifiedDiff: string): number {
  return unifiedDiff
    .split('\n')
    .filter((line) => (line.startsWith('+') || line.startsWith('-')) && !line.startsWith('+++') && !line.startsWith('---'))
    .length;
}

/**
 * Evaluates a proposed file edit or approval against the active local Policy Guard ruleset.
 */
export function evaluatePatchPolicy(
  config: PolicyGuardConfig,
  input: {
    filePath: string;
    unifiedDiff: string;
    /**
     * How many lines the change really touches.
     *
     * The preview is cut short — a preview of five thousand lines is of
     * no use to anybody — so the count cannot be taken from it. It used
     * to be taken from it — so the count never went past eighty, and the
     * ceiling of the policy could never be reached. A change of any size
     * was approved, and the person who reviewed it was shown a preview
     * that hid the rest of the change.
     */
    diffLineCount?: number;
    actorRole?: string;
    /**
     * Whether the role of the caller has to be named.
     *
     * An approval has to name the role, because the role decides who may
     * approve. Staging a patch does not approve it, so a staged patch is
     * checked for its shape and its size only.
     */
    requireRole?: boolean;
  }
): PolicyEvaluationResult {
  const filePath = input.filePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const diffLineCount =
    typeof input.diffLineCount === 'number'
      ? input.diffLineCount
      : countDiffLines(input.unifiedDiff);
  const violations: string[] = [];
  const warnings: string[] = [];
  let requiresAdmin = false;

  for (const glob of config.protectedReadOnlyGlobs) {
    if (matchPolicyGlob(glob, filePath)) {
      violations.push(`Protected read-only path blocked by rule '${glob}'.`);
    }
  }

  for (const glob of config.adminOnlyWriteGlobs) {
    if (matchPolicyGlob(glob, filePath)) {
      requiresAdmin = true;
      warnings.push(`Sensitive governance path matched '${glob}' — Admin or Director approval required.`);
    }
  }

  if (diffLineCount > config.maxDiffLinesPerPatch) {
    violations.push(
      `Diff size (${diffLineCount} lines) exceeds maxDiffLinesPerPatch limit (${config.maxDiffLinesPerPatch}).`
    );
  }

  // The role of the caller is part of the decision.
  //
  // It used to be checked only when there was one, so a caller with no
  // role at all skipped every check and was allowed to approve a patch on
  // a path that needs an administrator.
  const actorRole = (input.actorRole ?? '').trim();
  if (!actorRole && input.requireRole) {
    violations.push("The role of the caller is required to approve a patch.");
  } else if (actorRole) {
    if (!config.allowedApprovalRoles.includes(actorRole)) {
      violations.push(
        `Role '${actorRole}' is not permitted to approve patches (allowed: ${config.allowedApprovalRoles.join(', ')}).`
      );
    }
    if (requiresAdmin && !['Admin', 'Director'].includes(actorRole)) {
      violations.push(
        `Path '${filePath}' requires Admin or Director role; caller has '${actorRole}'.`
      );
    }
  }

  const evaluatedAt = new Date().toISOString();
  const evaluationHash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ filePath, diffLineCount, violations, requiresAdmin, max: config.maxDiffLinesPerPatch }))
    .digest('hex')
    .slice(0, 16);

  return {
    allowed: violations.length === 0,
    requiresAdmin,
    diffLineCount,
    violations,
    warnings,
    evaluationHash,
    evaluatedAt,
  };
}
