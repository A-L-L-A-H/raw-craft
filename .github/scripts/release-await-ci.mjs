#!/usr/bin/env node
/**
 * Wait for required CI check-runs to complete on an exact commit SHA.
 *
 * Exit code 0 when every required check passed, 1 otherwise (timeout or failure).
 *
 * Usage:
 *   node .github/scripts/release-await-ci.mjs \
 *     --sha <commit-sha> \
 *     --repo <owner/name> \
 *     --checks '["verify","security"]' \
 *     --timeout-seconds 2400 \
 *     --interval-seconds 30
 */
import { spawnSync } from 'node:child_process';

function parseArgs(argv) {
  const args = {
    sha: '',
    repo: '',
    checks: [],
    timeoutSeconds: 2400,
    intervalSeconds: 30,
    graceSeconds: 300,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const value = argv[i + 1];
    switch (key) {
      case '--sha':
        args.sha = value;
        i += 1;
        break;
      case '--repo':
        args.repo = value;
        i += 1;
        break;
      case '--checks':
        args.checks = JSON.parse(value);
        i += 1;
        break;
      case '--timeout-seconds':
        args.timeoutSeconds = Number(value);
        i += 1;
        break;
      case '--interval-seconds':
        args.intervalSeconds = Number(value);
        i += 1;
        break;
      case '--grace-seconds':
        args.graceSeconds = Number(value);
        i += 1;
        break;
      default:
        break;
    }
  }
  return args;
}

function gh(args) {
  const res = spawnSync('gh', args, { encoding: 'utf8' });
  if (res.status !== 0) {
    return { ok: false, stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
  }
  return { ok: true, stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
}

const args = parseArgs(process.argv.slice(2));

if (!args.sha || !args.repo) {
  console.error('::error::--sha and --repo are required');
  process.exit(1);
}

if (args.checks.length === 0) {
  console.error('::error::--checks must contain at least one check name');
  process.exit(1);
}

const deadline = Date.now() + args.timeoutSeconds * 1000;
const graceDeadline = deadline + args.graceSeconds * 1000;

let everSawChecks = false;

for (;;) {
  const res = gh([
    'api',
    `repos/${args.repo}/commits/${args.sha}/check-runs`,
    '--paginate',
    '--jq',
    '.check_runs[] | [.name, .status, (.conclusion // ""), (.started_at // ""), (.id|tostring)] | @tsv',
  ]);

  if (res.ok) {
    const byName = new Map();
    for (const line of res.stdout.split('\n')) {
      if (!line.trim()) continue;
      const [name, status, conclusion, startedAt, id] = line.split('\t');
      const existing = byName.get(name);
      const check = { status, conclusion, startedAt, id };

      // A run that has not been given its answer yet never hides a run
      // that has one.
      //
      // A run of the pull request is held for approval, and it says
      // "action required" — and it says it with no job at all. So it was
      // read as the newest answer, and the promotion of a run whose gates
      // had already passed was held back.
      if (conclusion === 'action_required') {
        if (!existing || existing.conclusion === 'action_required') {
          byName.set(name, check);
        }
        continue;
      }

      // Of the runs that have an answer, the newest one wins.
      if (!existing || existing.conclusion === 'action_required' || startedAt > existing.startedAt) {
        byName.set(name, check);
      }
    }

    const missing = [];
    const failed = [];
    const pending = [];
    let allPresent = true;

    for (const required of args.checks) {
      const found = byName.get(required);
      if (!found) {
        allPresent = false;
        missing.push(required);
        continue;
      }
      everSawChecks = true;
      if (found.status === 'completed') {
        if (found.conclusion === 'cancelled' || found.conclusion === 'action_required') {
          // Another run on this SHA superseded it, or it is held for
          // approval — keep waiting for the one that is still going.
          pending.push(required);
        } else if (found.conclusion !== 'success' && found.conclusion !== 'neutral') {
          // A gate that was SKIPPED is a gate that never ran.
          //
          // It was read as a gate that passed — so a gate that was
          // skipped because the workflow of it did not apply, or
          // because a condition of it was not met, was counted as a
          // green gate, and the release went on without it. A gate that
          // never ran holds nothing.
          failed.push(`${required} (${found.conclusion})`);
        }
      } else {
        pending.push(required);
      }
    }

    if (allPresent && failed.length === 0 && pending.length === 0) {
      console.log(`All required checks passed on ${args.sha}`);
      process.exit(0);
    }

    if (failed.length > 0) {
      console.error(`::error::Required checks failed on ${args.sha}: ${failed.join(', ')}`);
      process.exit(1);
    }

    if (Date.now() > deadline) {
      if (!everSawChecks && Date.now() > graceDeadline) {
        console.error(
          `::error::No required check-runs ever appeared for ${args.sha} within the grace window`
        );
        process.exit(1);
      }
      console.error(
        `::error::Timed out waiting for checks on ${args.sha}. ` +
          `pending=${pending.join(',') || 'none'} missing=${missing.join(',') || 'none'}`
      );
      process.exit(1);
    }
  } else if (Date.now() > deadline) {
    console.error(`::error::Timed out querying check-runs for ${args.sha}: ${res.stderr.trim()}`);
    process.exit(1);
  }

  await new Promise((resolve) => setTimeout(resolve, args.intervalSeconds * 1000));
}
