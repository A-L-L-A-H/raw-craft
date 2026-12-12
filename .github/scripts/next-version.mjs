#!/usr/bin/env node
/**
 * Derives the next release version from the conventional commits that are
 * about to land on main.
 *
 * Why this exists: a pull request opened with GITHUB_TOKEN raises no
 * pull_request event, so its own CI never runs, so its required checks never
 * report on the pull request, so branch protection can never let it merge.
 * A release pull request would therefore sit open forever.
 *
 * The tag is therefore the single source of truth: the version is computed
 * from the commits themselves, the release is cut straight from main once its
 * CI is green, and package.json only mirrors the tag.
 */

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const FEATURE = /^feat(?:\([^)]*\))?!?:/;
const PATCH =
  /^(?:fix|perf|refactor|revert|security|deps|build)(?:\([^)]*\))?!?:/;
const BREAKING_SUBJECT = /^[a-z]+(?:\([^)]*\))?!:/;
const RELEASE_NOISE =
  /^(?:chore\(release\)|ci(?:\([^)]*\))?:|docs(?:\([^)]*\))?:|test(?:\([^)]*\))?:|style(?:\([^)]*\))?:|chore(?:\([^)]*\))?:)/;

const ROOT_PACKAGE_JSON = 'package.json';

const RANK = { none: 0, patch: 1, minor: 2, major: 3 };

/** @param {string} tag */
export function parseTag(tag) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(tag).trim());
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

export function formatVersion(version) {
  return `${version.major}.${version.minor}.${version.patch}`;
}

/**
 * @param {{major:number,minor:number,patch:number}} version
 * @param {'major'|'minor'|'patch'} bump
 */
export function applyBump(version, bump) {
  if (bump === 'major') return formatVersion({ major: version.major + 1, minor: 0, patch: 0 });
  if (bump === 'minor') return formatVersion({ major: version.major, minor: version.minor + 1, patch: 0 });
  return formatVersion({ major: version.major, minor: version.minor, patch: version.patch + 1 });
}

/**
 * @param {{subject: string, body?: string}[]} commits
 * @returns {'major'|'minor'|'patch'|'none'}
 */
export function classifyCommits(commits) {
  let bump = 'none';
  for (const commit of commits) {
    const subject = (commit.subject ?? '').trim();
    if (!subject || RELEASE_NOISE.test(subject)) continue;
    const body = commit.body ?? '';
    if (BREAKING_SUBJECT.test(subject) || /BREAKING[ -]CHANGE:/.test(body)) {
      return 'major';
    }
    if (FEATURE.test(subject)) {
      bump = RANK[bump] > RANK.minor ? bump : 'minor';
      continue;
    }
    if (PATCH.test(subject) && RANK[bump] < RANK.patch) bump = 'patch';
  }
  return bump;
}

/**
 * @param {string} currentTag
 * @param {{subject: string, body?: string}[]} commits
 */
export function nextRelease(currentTag, commits) {
  const bump = classifyCommits(commits);
  const parsed = parseTag(currentTag);
  if (!parsed) {
    return { bump, version: null, release: false };
  }
  if (bump === 'none') {
    return { bump, version: formatVersion(parsed), release: false };
  }
  return { bump, version: applyBump(parsed, bump), release: true };
}

/** Reads commits from git, newest first. */
function readCommits(range) {
  const result = spawnSync('git', ['log', '--no-merges', '--format=%s%x00%b%x00', range], {
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error(`git log failed for ${range}: ${result.stderr}`);
  }
  const fields = result.stdout.split('\0');
  const commits = [];
  for (let index = 0; index + 1 < fields.length; index += 2) {
    commits.push({ subject: fields[index].trim(), body: fields[index + 1] ?? '' });
  }
  return commits;
}

/** Latest semver tag, or null when the repository has none. */
export function latestTag() {
  const result = spawnSync('git', ['tag', '--list', 'v*', '--sort=-v:refname'], {
    encoding: 'utf8',
  });
  if (result.status !== 0) return null;
  const tag = result.stdout
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean);
  return tag && parseTag(tag) ? tag : null;
}

/** Read the declared package version. The root package is only a mirror of the tag. */
export function readPackageVersion(path = ROOT_PACKAGE_JSON) {
  const pkg = JSON.parse(readFileSync(path, 'utf8'));
  return typeof pkg.version === 'string' ? pkg.version.trim() : null;
}

/**
 * Enforce the one active version source: the current semver tag.
 * The root package.json version must mirror it.
 */
export function checkVersionDrift(options = {}) {
  const currentTag = options.currentTag ?? latestTag();
  if (!currentTag) {
    return { ok: false, tag: null, version: null, reason: 'No semver tag found' };
  }
  const parsed = parseTag(currentTag);
  if (!parsed) {
    return { ok: false, tag: currentTag, version: null, reason: `Invalid semver tag: ${currentTag}` };
  }
  const tagVersion = formatVersion(parsed);
  const declared = readPackageVersion(options.packagePath ?? ROOT_PACKAGE_JSON);
  if (declared !== tagVersion) {
    return {
      ok: false,
      tag: currentTag,
      version: declared,
      reason: `Version drift: tag ${currentTag} declares ${tagVersion}, package.json declares ${declared ?? 'no version'}`,
    };
  }
  return { ok: true, tag: currentTag, version: declared, reason: 'OK' };
}

/**
 * Compute the next release from the commits between two refs.
 *
 * @param {{from: string, to: string}} options
 */
export function planRelease(options = {}) {
  const from = options.from ?? latestTag();
  const to = options.to ?? 'main';
  if (!from) {
    return { bump: 'none', version: null, release: false, reason: 'No semver tag found' };
  }
  const range = `${from}..${to}`;
  const commits = readCommits(range);
  const result = nextRelease(from, commits);
  return { ...result, from, to, range, commits };
}

function main(argv) {
  const args = new Map();
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    if (key === 'check' || key === 'dry-run') {
      args.set(key, 'true');
      continue;
    }
    args.set(key, argv[index + 1]);
    index += 1;
  }

  if (args.has('check')) {
    const check = checkVersionDrift({
      currentTag: args.get('current') ?? undefined,
      packagePath: args.get('package') ?? undefined,
    });
    const lines = [];
    lines.push(`check=${check.ok ? 'ok' : 'failed'}`);
    lines.push(`tag=${check.tag ?? ''}`);
    lines.push(`version=${check.version ?? ''}`);
    lines.push(`reason=${check.reason}`);
    process.stdout.write(`${lines.join('\n')}\n`);
    process.exit(check.ok ? 0 : 1);
  }

  const plan = planRelease({
    from: args.get('from') ?? undefined,
    to: args.get('to') ?? undefined,
  });

  const lines = [];
  lines.push(`bump=${plan.bump}`);
  lines.push(`release=${plan.release}`);
  lines.push(`version=${plan.version ?? ''}`);
  lines.push(`tag=${plan.version ? `v${plan.version}` : ''}`);
  lines.push(`from=${plan.from ?? ''}`);
  lines.push(`range=${plan.range ?? ''}`);
  process.stdout.write(`${lines.join('\n')}\n`);
  process.exit(0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2));
}
