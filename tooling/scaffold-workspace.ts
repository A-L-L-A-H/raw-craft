import fs from 'node:fs';
import path from 'node:path';

export type ScaffoldKind = 'web' | 'service-fastify' | 'service-go' | 'service-rust' | 'package';

export interface ScaffoldWorkspaceOptions {
  rootDir?: string;
  kind: ScaffoldKind;
  name: string;
  owner: string;
  description?: string;
  tier?: 0 | 1 | 2 | 3;
  port?: number | null;
}

export interface ScaffoldWorkspaceResult {
  id: string;
  workspacePath: string;
  createdFiles: string[];
  registeredInRegistry: boolean;
}

const SLUG_RE = /^[a-z][a-z0-9-]{1,32}$/;

interface WorkspaceRegistryDoc {
  version: string;
  owner: string;
  invariants: Record<string, boolean>;
  categories: Record<string, unknown>;
  packageTiers: Record<string, unknown>;
  apps: Array<Record<string, unknown>>;
  packages: Array<Record<string, unknown>>;
  crates: Array<Record<string, unknown>>;
}

function writeFileSafe(absPath: string, content: string, rootDir: string, created: string[]): void {
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, content, 'utf8');
  created.push(path.relative(rootDir, absPath).replace(/\\/g, '/'));
}

export function scaffoldWorkspace(options: ScaffoldWorkspaceOptions): ScaffoldWorkspaceResult {
  const rootDir = options.rootDir ?? process.cwd();
  const slug = options.name.trim().toLowerCase();
  const owner = options.owner.trim();

  if (!SLUG_RE.test(slug)) {
    throw new Error(
      `Invalid workspace name "${options.name}". Must match ^[a-z][a-z0-9-]{1,32}$ (kebab-case).`
    );
  }
  if (!owner || owner.length < 2) {
    throw new Error('Owner team identifier is required (e.g., --owner team-portal).');
  }

  const registryPath = path.join(rootDir, 'contracts', 'workspace-registry.json');
  if (!fs.existsSync(registryPath)) {
    throw new Error(`Missing contracts/workspace-registry.json at ${registryPath}`);
  }
  const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8')) as WorkspaceRegistryDoc;
  const createdFiles: string[] = [];

  if (options.kind === 'package') {
    const tier = options.tier ?? 1;
    if (![0, 1, 2, 3].includes(tier)) {
      throw new Error(`Invalid package tier "${String(tier)}". Must be 0, 1, 2, or 3.`);
    }
    const id = `@craft/${slug}`;
    const workspaceRel = `packages/${slug}`;
    const absDir = path.join(rootDir, workspaceRel);
    if (fs.existsSync(absDir) || registry.packages.some((p) => p.id === id || p.path === workspaceRel)) {
      throw new Error(`Package "${id}" (${workspaceRel}) already exists.`);
    }
    const description = options.description ?? `Reusable CRAFT Tier-${tier} shared package (${id}).`;

    writeFileSafe(
      path.join(absDir, 'package.json'),
      `${JSON.stringify({ name: id, version: registry.version, private: true, type: 'module', main: './src/index.ts', exports: { '.': './src/index.ts' } }, null, 2)}\n`,
      rootDir,
      createdFiles
    );
    writeFileSafe(
      path.join(absDir, 'src', 'index.ts'),
      `export const PACKAGE_ID = '${id}';\nexport const PACKAGE_TIER = ${tier} as const;\n`,
      rootDir,
      createdFiles
    );
    writeFileSafe(
      path.join(absDir, 'craft.manifest.json'),
      `${JSON.stringify({ schemaVersion: registry.version, id, kind: 'package', tier, owner, description }, null, 2)}\n`,
      rootDir,
      createdFiles
    );

    registry.packages.push({ id, path: workspaceRel, tier, owner, description });
    fs.writeFileSync(registryPath, `${JSON.stringify(registry, null, 2)}\n`, 'utf8');
    return { id, workspacePath: workspaceRel, createdFiles, registeredInRegistry: true };
  }

  // App / Service kinds under apps/<slug>
  const id = `@craft/${slug}`;
  const workspaceRel = `apps/${slug}`;
  const absDir = path.join(rootDir, workspaceRel);
  if (fs.existsSync(absDir) || registry.apps.some((a) => a.id === id || a.path === workspaceRel)) {
    throw new Error(`Workspace "${id}" (${workspaceRel}) already exists.`);
  }

  let category: string;
  let runtime: string;
  let strictUiGovernance = false;
  const port = options.port ?? (options.kind === 'web' ? 3010 : options.kind === 'service-go' ? 8090 : 4010);
  const description = options.description ?? `Isolated CRAFT ${options.kind} workspace (${id}).`;

  if (options.kind === 'web') {
    category = 'surface-web';
    runtime = 'nextjs';
    strictUiGovernance = true;

    writeFileSafe(
      path.join(absDir, 'package.json'),
      `${JSON.stringify(
        {
          name: id,
          version: registry.version,
          private: true,
          type: 'module',
          scripts: {
            dev: `next dev -p ${port}`,
            build: 'next build',
            start: `next start -p ${port}`,
          },
        },
        null,
        2
      )}\n`,
      rootDir,
      createdFiles
    );
    writeFileSafe(
      path.join(absDir, 'next.config.ts'),
      `import type { NextConfig } from 'next';\n\nconst nextConfig: NextConfig = {\n  reactStrictMode: true,\n  transpilePackages: ['@craft/contracts', '@craft/theme', '@craft/sdk', '@craft/ui', '@craft/blocks', '@craft/kernel'],\n  async rewrites() {\n    const apiUrl = process.env.CRAFT_API_URL || 'http://127.0.0.1:3000';\n    return [{ source: '/api/:path*', destination: \`\${apiUrl}/api/:path*\` }];\n  },\n};\n\nexport default nextConfig;\n`,
      rootDir,
      createdFiles
    );
    writeFileSafe(
      path.join(absDir, 'app', 'layout.tsx'),
      `import React from 'react';\nimport { ThemeProvider } from '@craft/theme';\nimport { CraftSdkProvider } from '@craft/sdk';\nimport { CraftToastProvider } from '@craft/ui';\n\nexport default function RootLayout({ children }: { children: React.ReactNode }) {\n  return (\n    <html lang="en">\n      <body>\n        <ThemeProvider>\n          <CraftSdkProvider>\n            <CraftToastProvider>{children}</CraftToastProvider>\n          </CraftSdkProvider>\n        </ThemeProvider>\n      </body>\n    </html>\n  );\n}\n`,
      rootDir,
      createdFiles
    );
    writeFileSafe(
      path.join(absDir, 'app', 'page.tsx'),
      `'use client';\nimport React from 'react';\nimport { CraftButton } from '@craft/ui';\nimport { CRAFT_IDENTITY } from '@craft/theme';\nimport { useCraftSdk } from '@craft/sdk';\n\nexport default function Page() {\n  const sdk = useCraftSdk();\n  return (\n    <main className="p-6 space-y-4">\n      <h1 className="font-display text-2xl font-extrabold">{CRAFT_IDENTITY.name} — ${slug}</h1>\n      <CraftButton variant="primary" onClick={() => void sdk.system.getHealth()}>\n        Check Gateway\n      </CraftButton>\n    </main>\n  );\n}\n`,
      rootDir,
      createdFiles
    );
  } else if (options.kind === 'service-fastify') {
    category = 'plane-data';
    runtime = 'fastify-ts';

    writeFileSafe(
      path.join(absDir, 'package.json'),
      `${JSON.stringify(
        {
          name: id,
          version: registry.version,
          private: true,
          type: 'module',
          scripts: { dev: 'tsx src/index.ts' },
        },
        null,
        2
      )}\n`,
      rootDir,
      createdFiles
    );
    writeFileSafe(
      path.join(absDir, 'src', 'index.ts'),
      `import Fastify from 'fastify';\nimport { SCHEMA_VERSION_CONTRACT } from '@craft/contracts';\n\nexport async function createService() {\n  const app = Fastify({ logger: false });\n  app.get('/health', async () => ({\n    status: 'ok',\n    service: '${id}',\n    schemaVersion: SCHEMA_VERSION_CONTRACT.schemaVersion,\n  }));\n  return app;\n}\n`,
      rootDir,
      createdFiles
    );
  } else if (options.kind === 'service-go') {
    category = 'plane-control';
    runtime = 'go';

    writeFileSafe(
      path.join(absDir, 'go.mod'),
      `module github.com/craft-universe/craft-${slug}\n\ngo 1.23\n`,
      rootDir,
      createdFiles
    );
    writeFileSafe(
      path.join(absDir, 'cmd', slug, 'main.go'),
      `package main\n\nimport (\n\t"encoding/json"\n\t"log"\n\t"net/http"\n\t"os"\n\t"time"\n)\n\nfunc main() {\n\tport := os.Getenv("PORT")\n\tif port == "" {\n\t\tport = "${port}"\n\t}\n\tmux := http.NewServeMux()\n\tmux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {\n\t\tw.Header().Set("Content-Type", "application/json")\n\t\t_ = json.NewEncoder(w).Encode(map[string]string{"status": "ok", "service": "${id}"})\n\t})\n\tsrv := &http.Server{Addr: ":" + port, Handler: mux, ReadTimeout: 10 * time.Second, WriteTimeout: 15 * time.Second}\n\tlog.Fatal(srv.ListenAndServe())\n}\n`,
      rootDir,
      createdFiles
    );
  } else {
    category = 'plane-core';
    runtime = 'rust';

    writeFileSafe(
      path.join(absDir, 'Cargo.toml'),
      `[package]\nname = "craft-${slug}"\nversion = "${registry.version}"\nedition = "2021"\n\n[dependencies]\n`,
      rootDir,
      createdFiles
    );
    writeFileSafe(
      path.join(absDir, 'src', 'main.rs'),
      `#![forbid(unsafe_code)]\n\nfn main() {\n    println!("craft-${slug} ready");\n}\n`,
      rootDir,
      createdFiles
    );
  }

  writeFileSafe(
    path.join(absDir, 'craft.manifest.json'),
    `${JSON.stringify(
      {
        schemaVersion: registry.version,
        id,
        kind: 'app',
        category,
        runtime,
        owner,
        port,
        strictUiGovernance,
        description,
      },
      null,
      2
    )}\n`,
    rootDir,
    createdFiles
  );

  registry.apps.push({
    id,
    path: workspaceRel,
    category,
    runtime,
    owner,
    port,
    strictUiGovernance,
    description,
  });
  fs.writeFileSync(registryPath, `${JSON.stringify(registry, null, 2)}\n`, 'utf8');

  return { id, workspacePath: workspaceRel, createdFiles, registeredInRegistry: true };
}

function printInventory(rootDir: string): void {
  const registryPath = path.join(rootDir, 'contracts', 'workspace-registry.json');
  const reg = JSON.parse(fs.readFileSync(registryPath, 'utf8')) as WorkspaceRegistryDoc;
  console.log(`CRAFT CENTRAL WORKSPACE INVENTORY (v${reg.version})`);
  console.log(`Apps (${reg.apps.length}):`);
  for (const a of reg.apps) {
    console.log(`  - ${String(a.id).padEnd(24)} [${String(a.category).padEnd(14)}] ${String(a.runtime).padEnd(18)} owner=${String(a.owner)} path=${String(a.path)}`);
  }
  console.log(`Shared Packages (${reg.packages.length}):`);
  for (const p of reg.packages) {
    console.log(`  - ${String(p.id).padEnd(24)} [Tier ${String(p.tier)}]          owner=${String(p.owner)} path=${String(p.path)}`);
  }
  console.log(`Rust Crates (${reg.crates.length}):`);
  for (const c of reg.crates) {
    console.log(`  - ${String(c.id).padEnd(24)} [${String(c.role).padEnd(14)}] owner=${String(c.owner)} path=${String(c.path)}`);
  }
}

function parseCliArgs(argv: string[]): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) {
      out[key] = true;
    } else {
      out[key] = next;
      i++;
    }
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.list) {
    printInventory(process.cwd());
    process.exit(0);
  }
  const kind = args.kind as ScaffoldKind | undefined;
  const name = typeof args.name === 'string' ? args.name : '';
  const owner = typeof args.owner === 'string' ? args.owner : '';
  if (!kind || !name || !owner) {
    console.log('Usage: npm run scaffold -- --kind <web|service-fastify|service-go|service-rust|package> --name <slug> --owner <team> [--tier <0-3>] [--port <port>]');
    console.log('   or: npm run inventory');
    process.exit(1);
  }
  const res = scaffoldWorkspace({
    kind,
    name,
    owner,
    tier: typeof args.tier === 'string' ? (Number(args.tier) as 0 | 1 | 2 | 3) : undefined,
    port: typeof args.port === 'string' ? Number(args.port) : undefined,
    description: typeof args.description === 'string' ? args.description : undefined,
  });
  console.log(`[craft:scaffold] Created ${res.id} at ${res.workspacePath} (${res.createdFiles.length} files).`);
  console.log('[craft:scaffold] Next: run `npm run contracts:sync && npm run boundaries:check`.');
}
