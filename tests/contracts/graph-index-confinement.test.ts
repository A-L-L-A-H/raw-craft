import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildMonorepoKnowledgeGraph } from '../../tooling/graph-index.ts';
import { confineToRoot } from '../../tooling/path-confinement.ts';

/**
 * The index of the workspace cannot read outside of it.
 *
 * The indexer walks the tree of the repository, and the folders it walks
 * come from the registry of the workspace — and a registry is a document,
 * so a document that names a path can name any path at all. One entry
 * with a path of `../rahasia` and the index read the files of another
 * repository and loaded them as nodes of the graph.
 *
 * A link inside the repository escaped the same way: the link was
 * followed without a check, so a file that is really somewhere else was
 * read as if it were a part of the workspace.
 *
 * This matters because the graph is built at RUNTIME by
 * `GET /api/observability/*` — so a path in the registry is a way of
 * reading a file of the machine, and a caller of the route gets it back
 * as a node of the graph.
 *
 * So the index is run against a workspace of its own, with a registry
 * that names a folder outside of it, and with a link that points out of
 * it — and nothing of it may end up in the graph.
 */

/** The marker of the file that lives outside the workspace. */
const OUTSIDE_MARKER = 'function leakedOutsideTheRepository';

/**
 * A workspace of its own, with a registry that names a folder outside of
 * it.
 *
 * The contracts the index reads are written here, so the index is run
 * against a workspace that is not the one of the repository — and the
 * registry of it is the one that names the outside folder.
 */
function makeWorkspaceWithOutsideRegistry(): {
  rootDir: string;
  outsideDir: string;
  outsideFile: string;
} {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-graph-confinement-'));
  const rootDir = path.join(base, 'workspace');
  const outsideDir = path.join(base, 'outside');
  const contractsDir = path.join(rootDir, 'contracts');

  fs.mkdirSync(contractsDir, { recursive: true });
  fs.mkdirSync(outsideDir, { recursive: true });

  // The file outside the workspace. It is read as a source file, so the
  // index would make a node of every function it exports.
  const outsideFile = path.join(outsideDir, 'secret.ts');
  fs.writeFileSync(
    outsideFile,
    `export ${OUTSIDE_MARKER}(): string {\n  return 'the secret of another machine';\n}\n`,
    'utf8'
  );

  // The registry of the workspace, with a path that leaves it.
  fs.writeFileSync(
    path.join(contractsDir, 'workspace-registry.json'),
    JSON.stringify(
      {
        version: '4.3.0',
        apps: [
          {
            id: '@craft/escapee',
            path: '../outside',
            category: 'surface-web',
            runtime: 'vite-react',
            owner: 'team-nowhere',
          },
        ],
        services: [],
        packages: [],
        crates: [],
        goPackages: [],
      },
      null,
      2
    ),
    'utf8'
  );

  fs.writeFileSync(
    path.join(contractsDir, 'api-routes.json'),
    JSON.stringify(
      {
        fastifyNativeRoutes: [],
        dataPlaneOrmAndWorkflowRoutes: [],
        tsGatewayLocalMirrorControlPlane: [],
        localFirstSyncRoutes: [],
        computeBridgeAndAuditRoutes: [],
        forgeLoomWorkbenchRoutes: [],
        rustComputeEndpoints: [],
        rustCoreServerRoutes: [],
      },
      null,
      2
    ),
    'utf8'
  );

  fs.writeFileSync(
    path.join(contractsDir, 'universe-99.json'),
    JSON.stringify({ primaryWorlds: [], expansionWorlds: [] }, null, 2),
    'utf8'
  );
  fs.writeFileSync(
    path.join(contractsDir, 'character-registry.json'),
    JSON.stringify({ characters: [] }, null, 2),
    'utf8'
  );
  fs.writeFileSync(
    path.join(contractsDir, 'avatar-registry.json'),
    JSON.stringify({ avatars: [] }, null, 2),
    'utf8'
  );

  return { rootDir, outsideDir, outsideFile };
}

/** Every node of the graph whose file lies outside the root. */
function nodesOutside(snapshot: { nodes: Array<{ id: string; filePath?: string }> }, rootDir: string): string[] {
  const root = path.resolve(rootDir);
  return snapshot.nodes
    .filter((n) => {
      if (!n.filePath) return false;
      const abs = path.resolve(root, n.filePath);
      return abs !== root && !abs.startsWith(root + path.sep);
    })
    .map((n) => n.id);
}

/**
 * A path that leaves the repository is refused.
 *
 * The registry of the workspace names the folder — and the folder is
 * outside of it. So the index must read nothing of it, and the graph
 * must hold no node of it.
 */
test('The index does not read a folder that lies outside the workspace', () => {
  const { rootDir, outsideFile } = makeWorkspaceWithOutsideRegistry();

  try {
    const snapshot = buildMonorepoKnowledgeGraph(rootDir);

    assert.deepEqual(
      nodesOutside(snapshot, rootDir),
      [],
      'the graph holds no node of a file that lies outside the workspace'
    );

    // The function of the outside file is not in the graph.
    assert.ok(
      !snapshot.nodes.some((n) => n.id.includes('leakedOutsideTheRepository')),
      'the index did not read the file that lies outside the workspace'
    );

    // And the outside file is not read at all — the marker is nowhere.
    const serialized = JSON.stringify(snapshot);
    assert.ok(
      !serialized.includes(OUTSIDE_MARKER),
      'the outside file was not read into the graph'
    );
    assert.ok(
      !serialized.includes('the secret of another machine'),
      'the outside file did not reach the graph'
    );

    // The file is really there, so the gate is not passing because there
    // was nothing to read.
    assert.ok(fs.existsSync(outsideFile), 'the outside file is really there');
  } finally {
    fs.rmSync(path.dirname(rootDir), { recursive: true, force: true });
  }
});

/**
 * A link that points out of the repository is refused.
 *
 * The link is inside the workspace and it is named like a source file, so
 * the walk of the tree finds it — and the link was followed without a
 * check, so the file it points at was read.
 *
 * So the link is made here, and the file it points at is outside of the
 * workspace, and nothing of it may reach the graph.
 */
test('The index does not follow a link that points out of the workspace', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-graph-symlink-'));
  const rootDir = path.join(base, 'workspace');
  const outsideDir = path.join(base, 'outside');
  const contractsDir = path.join(rootDir, 'contracts');
  const pkgDir = path.join(rootDir, 'packages', 'addons', 'src');

  try {
    fs.mkdirSync(contractsDir, { recursive: true });
    fs.mkdirSync(pkgDir, { recursive: true });
    fs.mkdirSync(outsideDir, { recursive: true });

    const outsideFile = path.join(outsideDir, 'linked.ts');
    fs.writeFileSync(
      outsideFile,
      `export ${OUTSIDE_MARKER}(): string {\n  return 'the secret of another machine';\n}\n`,
      'utf8'
    );

    // The link is inside the workspace and it is named like a source
    // file, so the walk of the tree finds it.
    const linkPath = path.join(pkgDir, 'linked.ts');
    fs.symlinkSync(outsideFile, linkPath);

    fs.writeFileSync(
      path.join(contractsDir, 'workspace-registry.json'),
      JSON.stringify(
        {
          version: '4.3.0',
          apps: [],
          services: [],
          packages: [
            {
              id: '@craft/addons',
              path: 'packages/addons',
              language: 'ts',
              tier: 2,
              owner: 'team-world-ui',
            },
          ],
          crates: [],
          goPackages: [],
        },
        null,
        2
      ),
      'utf8'
    );

    fs.writeFileSync(
      path.join(contractsDir, 'api-routes.json'),
      JSON.stringify(
        {
          fastifyNativeRoutes: [],
          dataPlaneOrmAndWorkflowRoutes: [],
          tsGatewayLocalMirrorControlPlane: [],
          localFirstSyncRoutes: [],
          computeBridgeAndAuditRoutes: [],
          forgeLoomWorkbenchRoutes: [],
          rustComputeEndpoints: [],
          rustCoreServerRoutes: [],
        },
        null,
        2
      ),
      'utf8'
    );
    fs.writeFileSync(
      path.join(contractsDir, 'universe-99.json'),
      JSON.stringify({ primaryWorlds: [], expansionWorlds: [] }, null, 2),
      'utf8'
    );
    fs.writeFileSync(
      path.join(contractsDir, 'character-registry.json'),
      JSON.stringify({ characters: [] }, null, 2),
      'utf8'
    );
    fs.writeFileSync(
      path.join(contractsDir, 'avatar-registry.json'),
      JSON.stringify({ avatars: [] }, null, 2),
      'utf8'
    );

    // The link is really a link, and it really points out of the
    // workspace — so the gate is not passing because the link was not
    // there.
    assert.ok(
      fs.lstatSync(linkPath).isSymbolicLink(),
      'the file inside the workspace is a link'
    );
    assert.ok(
      !fs.realpathSync(linkPath).startsWith(path.resolve(rootDir) + path.sep),
      'the link really points out of the workspace'
    );

    const snapshot = buildMonorepoKnowledgeGraph(rootDir);

    assert.deepEqual(
      nodesOutside(snapshot, rootDir),
      [],
      'the graph holds no node of a file that lies outside the workspace'
    );
    assert.ok(
      !snapshot.nodes.some((n) => n.id.includes('leakedOutsideTheRepository')),
      'the index did not follow the link out of the workspace'
    );

    const serialized = JSON.stringify(snapshot);
    assert.ok(
      !serialized.includes(OUTSIDE_MARKER),
      'the file behind the link was not read into the graph'
    );
    assert.ok(
      !serialized.includes('the secret of another machine'),
      'the file behind the link did not reach the graph'
    );
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

/**
 * The rule is a helper of its own, and it says what it refuses.
 *
 * The indexer is not the only thing that reads the tree of the
 * repository — so the rule lives in a helper, and the helper is held to
 * it here.
 */
test('The helper refuses a path that leaves the workspace', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-confine-helper-'));

  try {
    const rootDir = path.join(base, 'workspace');
    const outsideDir = path.join(base, 'outside');
    fs.mkdirSync(rootDir, { recursive: true });
    fs.mkdirSync(outsideDir, { recursive: true });

    const outsideFile = path.join(outsideDir, 'elsewhere.ts');
    fs.writeFileSync(outsideFile, 'export const elsewhere = 1;\n', 'utf8');
    const insideFile = path.join(rootDir, 'inside.ts');
    fs.writeFileSync(insideFile, 'export const inside = 1;\n', 'utf8');

    // The parent of the workspace.
    const escape = confineToRoot(rootDir, '..');
    assert.equal(escape.ok, false, 'the parent of the workspace is refused');

    // A path that climbs out of it.
    const climb = confineToRoot(rootDir, '../outside/elsewhere.ts');
    assert.equal(climb.ok, false, 'a path that climbs out of the workspace is refused');

    // An absolute path that is outside of it.
    const absolute = confineToRoot(rootDir, outsideFile);
    assert.equal(absolute.ok, false, 'an absolute path outside of the workspace is refused');

    // A link that points out of it.
    const linkPath = path.join(rootDir, 'link.ts');
    fs.symlinkSync(outsideFile, linkPath);
    const link = confineToRoot(rootDir, 'link.ts');
    assert.equal(link.ok, false, 'a link that points out of the workspace is refused');

    // A path inside of it is allowed.
    const inside = confineToRoot(rootDir, 'inside.ts');
    assert.equal(inside.ok, true, 'a path inside the workspace is allowed');
    if (inside.ok) {
      assert.equal(
        inside.path,
        insideFile,
        'the helper answers with the path it resolved'
      );
    }
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});
