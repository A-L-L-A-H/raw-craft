import crypto from 'node:crypto';
import type { AgentSkillRecord, McpServerRecord } from './forgeStore.ts';

export interface PortableCartridgePack {
  formatVersion: 'craft-cartridge-pack-v1';
  packId: string;
  name: string;
  version: string;
  description: string;
  author: string;
  exportedAt: string;
  checksumSha256: string;
  payload: {
    skills: Array<Omit<AgentSkillRecord, 'updatedAt' | 'builtIn'>>;
    mcpBindings: Array<{
      serverId: string;
      enabled: boolean;
      assignedSubAgents: string[];
    }>;
  };
}

export interface StarterCartridgeCatalogEntry {
  packId: string;
  name: string;
  version: string;
  category: 'rust-systems' | 'refactoring' | 'secops' | 'local-first';
  description: string;
  skillsCount: number;
  recommendedSubAgents: string[];
  pack: Omit<PortableCartridgePack, 'exportedAt' | 'checksumSha256'>;
}

export function computeCartridgeChecksum(payload: PortableCartridgePack['payload']): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

export function sealCartridgePack(
  input: Omit<PortableCartridgePack, 'exportedAt' | 'checksumSha256'>
): PortableCartridgePack {
  return {
    ...input,
    exportedAt: new Date().toISOString(),
    checksumSha256: computeCartridgeChecksum(input.payload),
  };
}

export function verifyCartridgePack(pack: PortableCartridgePack): {
  valid: boolean;
  reason?: string;
} {
  if (!pack || pack.formatVersion !== 'craft-cartridge-pack-v1' || !pack.payload) {
    return { valid: false, reason: 'Invalid cartridge format. Expected craft-cartridge-pack-v1.' };
  }
  if (!Array.isArray(pack.payload.skills)) {
    return { valid: false, reason: 'Cartridge payload missing skills array.' };
  }
  const actual = computeCartridgeChecksum(pack.payload);
  if (actual !== pack.checksumSha256) {
    return {
      valid: false,
      reason: `Cartridge SHA-256 mismatch (expected ${String(pack.checksumSha256).slice(0, 12)}, got ${actual.slice(0, 12)}).`,
    };
  }
  return { valid: true };
}

export function buildPortableCartridgeFromStore(params: {
  skills: AgentSkillRecord[];
  mcpServers: McpServerRecord[];
  name?: string;
}): PortableCartridgePack {
  return sealCartridgePack({
    formatVersion: 'craft-cartridge-pack-v1',
    packId: `pack-local-${crypto.randomBytes(4).toString('hex')}`,
    name: params.name?.trim() || 'CRAFT Local Workspace Cartridge Bundle',
    version: '1.0.0',
    description: 'SHA-256 sealed Skill & MCP binding cartridge exported from local CRAFT Forge Loom.',
    author: 'local-operator',
    payload: {
      skills: params.skills.map(({ updatedAt: _u, builtIn: _b, ...rest }) => rest),
      mcpBindings: params.mcpServers.map((srv) => ({
        serverId: srv.id,
        enabled: srv.enabled,
        assignedSubAgents: [...srv.assignedSubAgents],
      })),
    },
  });
}

export const STARTER_CARTRIDGE_CATALOG: readonly StarterCartridgeCatalogEntry[] = [
  {
    packId: 'pack-rust-zero-unsafe',
    name: 'Rust Zero-Unsafe & Ratatui Guard Pack',
    version: '1.1.0',
    category: 'rust-systems',
    description:
      'Enforces zero unsafe blocks, zero .unwrap() panics, and non-blocking Tokio SSE patterns across crates/*, compute-rust, Tauri v2, and Ratatui TUI.',
    skillsCount: 2,
    recommendedSubAgents: ['coder', 'reviewer'],
    pack: {
      formatVersion: 'craft-cartridge-pack-v1',
      packId: 'pack-rust-zero-unsafe',
      name: 'Rust Zero-Unsafe & Ratatui Guard Pack',
      version: '1.1.0',
      description: 'Zero-unsafe & panic-free Rust systems cartridge for CRAFT workspace.',
      author: 'craft-foundation',
      payload: {
        skills: [
          {
            id: 'skill-rust-zero-unsafe',
            slug: 'rust-zero-unsafe-auditor',
            name: 'Rust Zero-Unsafe & Panic Auditor',
            category: 'security',
            version: '1.1.0',
            description: 'Blocks unsafe blocks, .unwrap(), and .expect() in production Rust crates.',
            instructionPrompt:
              'Inspect every Rust module under crates/ and apps/. Reject unsafe blocks, .unwrap(), and blocking std::fs calls inside async Tokio loops; enforce Result propagation.',
            requiredMcpUris: ['mcp://craft-workspace-fs', 'mcp://craft-polyglot-verify'],
            mountedSubAgents: ['coder', 'reviewer'],
            safetyTier: 'governance',
            enabled: true,
          },
          {
            id: 'skill-ratatui-frame-budget',
            slug: 'ratatui-nonblocking-tui',
            name: 'Ratatui Non-Blocking SSE Crafter',
            category: 'architecture',
            version: '1.1.0',
            description: 'Keeps Ratatui render loop decoupled from HTTP/SSE I/O using bounded mpsc channels.',
            instructionPrompt:
              'Never perform network I/O on the Ratatui render thread. Pump SSE events through tokio::sync::mpsc channels and maintain responsive keyboard navigation.',
            requiredMcpUris: ['mcp://craft-workspace-fs'],
            mountedSubAgents: ['architect', 'coder'],
            safetyTier: 'staged-diff',
            enabled: true,
          },
        ],
        mcpBindings: [
          {
            serverId: 'mcp-workspace-fs',
            enabled: true,
            assignedSubAgents: ['architect', 'coder', 'reviewer'],
          },
          {
            serverId: 'mcp-polyglot-verify',
            enabled: true,
            assignedSubAgents: ['reviewer', 'verifier'],
          },
        ],
      },
    },
  },
  {
    packId: 'pack-atomic-refactor',
    name: 'Atomic Multi-File Refactor Pack',
    version: '1.0.0',
    category: 'refactoring',
    description:
      'Coordinates cross-package TypeScript interface migrations and regression unit tests as single atomic multi-file patch batches.',
    skillsCount: 2,
    recommendedSubAgents: ['architect', 'coder', 'verifier'],
    pack: {
      formatVersion: 'craft-cartridge-pack-v1',
      packId: 'pack-atomic-refactor',
      name: 'Atomic Multi-File Refactor Pack',
      version: '1.0.0',
      description: 'Atomic multi-file refactoring and regression testing cartridge.',
      author: 'craft-foundation',
      payload: {
        skills: [
          {
            id: 'skill-atomic-interface-migrator',
            slug: 'atomic-interface-migrator',
            name: 'Atomic Cross-Package Migrator',
            category: 'architecture',
            version: '1.0.0',
            description: 'Stages contract + implementation + caller edits together in one atomic batch.',
            instructionPrompt:
              'When refactoring shared @craft/* interfaces, stage the contract definition, implementation, and all callers together inside one atomic patch batch so Auto-Verify checks the complete graph.',
            requiredMcpUris: ['mcp://craft-workspace-fs', 'mcp://craft-polyglot-verify'],
            mountedSubAgents: ['architect', 'coder'],
            safetyTier: 'staged-diff',
            enabled: true,
          },
          {
            id: 'skill-regression-test-sculptor',
            slug: 'regression-test-sculptor',
            name: 'Node:Test Regression Sculptor',
            category: 'verification',
            version: '1.0.0',
            description: 'Pairs every multi-file refactor batch with deterministic node:test assertions.',
            instructionPrompt:
              'Pair every behavioral edit with focused node:test unit assertions using node:assert/strict without external test runners or flaky timers.',
            requiredMcpUris: ['mcp://craft-polyglot-verify'],
            mountedSubAgents: ['coder', 'verifier'],
            safetyTier: 'staged-diff',
            enabled: true,
          },
        ],
        mcpBindings: [
          {
            serverId: 'mcp-polyglot-verify',
            enabled: true,
            assignedSubAgents: ['coder', 'reviewer', 'verifier'],
          },
        ],
      },
    },
  },
  {
    packId: 'pack-polyglot-secops',
    name: 'Polyglot SecOps & Policy Sentinel Pack',
    version: '1.0.0',
    category: 'secops',
    description:
      'Adds strict secret-leak scanning, RBAC privilege escalation reviews, and SSRF egress validation rules for Reviewer & Verifier agents.',
    skillsCount: 2,
    recommendedSubAgents: ['reviewer', 'verifier'],
    pack: {
      formatVersion: 'craft-cartridge-pack-v1',
      packId: 'pack-polyglot-secops',
      name: 'Polyglot SecOps & Policy Sentinel Pack',
      version: '1.0.0',
      description: 'SecOps defense-in-depth cartridge for local-first and hybrid control planes.',
      author: 'craft-foundation',
      payload: {
        skills: [
          {
            id: 'skill-ssrf-egress-sentinel',
            slug: 'ssrf-egress-sentinel',
            name: 'SSRF & Path-Confinement Sentinel',
            category: 'security',
            version: '1.0.0',
            description: 'Blocks loopback/private-LAN SSRF targets and unnormalized filesystem paths.',
            instructionPrompt:
              'Verify every outbound HTTP call rejects RFC1918/loopback/metadata IPs unless explicitly targeting configured local sidecar URLs, and verify every file path stays inside workspaceRoot.',
            requiredMcpUris: ['mcp://craft-policy-audit'],
            mountedSubAgents: ['reviewer'],
            safetyTier: 'governance',
            enabled: true,
          },
          {
            id: 'skill-contract-drift-blocker',
            slug: 'contract-drift-blocker',
            name: 'API Route & Checksum Drift Blocker',
            category: 'verification',
            version: '1.0.0',
            description: 'Verifies bi-directional route parity between contracts/api-routes.json and Express router.',
            instructionPrompt:
              'Whenever adding or modifying a Control Plane endpoint, ensure contracts/api-routes.json and schema-version.json checksums are updated and boundaries:check passes.',
            requiredMcpUris: ['mcp://craft-polyglot-verify', 'mcp://craft-policy-audit'],
            mountedSubAgents: ['reviewer', 'verifier'],
            safetyTier: 'governance',
            enabled: true,
          },
        ],
        mcpBindings: [
          {
            serverId: 'mcp-policy-audit',
            enabled: true,
            assignedSubAgents: ['architect', 'reviewer', 'verifier'],
          },
        ],
      },
    },
  },
  {
    packId: 'pack-local-first-sync',
    name: 'Local-First SQLite & HLC Outbox Pack',
    version: '1.0.0',
    category: 'local-first',
    description:
      'Guards SQLite WAL durability, monotonic Hybrid Logical Clock ordering, and offline snapshot SHA-256 verification invariants.',
    skillsCount: 2,
    recommendedSubAgents: ['architect', 'coder', 'reviewer'],
    pack: {
      formatVersion: 'craft-cartridge-pack-v1',
      packId: 'pack-local-first-sync',
      name: 'Local-First SQLite & HLC Outbox Pack',
      version: '1.0.0',
      description: 'Local-first durability & HLC sync determinism cartridge.',
      author: 'craft-foundation',
      payload: {
        skills: [
          {
            id: 'skill-sqlite-wal-guardian',
            slug: 'sqlite-wal-schema-guardian',
            name: 'SQLite WAL & Parameterized Query Guardian',
            category: 'security',
            version: '1.0.0',
            description: 'Enforces parameterized SQLite statements and safe schema evolution without destructive drops.',
            instructionPrompt:
              'Ensure all SQLite reads/writes use bound parameters, never interpolate user strings into SQL, and preserve backward compatibility with offline snapshots.',
            requiredMcpUris: ['mcp://craft-sqlite-inspector', 'mcp://craft-workspace-fs'],
            mountedSubAgents: ['coder', 'reviewer'],
            safetyTier: 'governance',
            enabled: true,
          },
          {
            id: 'skill-hlc-determinism-auditor',
            slug: 'hlc-determinism-auditor',
            name: 'HLC Conflict Determinism Auditor',
            category: 'architecture',
            version: '1.0.0',
            description: 'Keeps TypeScript and Rust Hybrid Logical Clock merge rules bit-for-bit identical.',
            instructionPrompt:
              'Verify HLC format (<13-digit-ms>#<4-digit-counter>@<device>) and financial world conflict_review invariants stay aligned between packages/sync-client and crates/craft-sync-core.',
            requiredMcpUris: ['mcp://craft-workspace-fs', 'mcp://craft-polyglot-verify'],
            mountedSubAgents: ['architect', 'reviewer'],
            safetyTier: 'read-only',
            enabled: true,
          },
        ],
        mcpBindings: [
          {
            serverId: 'mcp-sqlite-inspector',
            enabled: true,
            assignedSubAgents: ['architect', 'coder', 'reviewer'],
          },
        ],
      },
    },
  },
];
