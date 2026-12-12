import path from 'node:path';
import { buildBrainIndex, searchBrainTasks } from '../../../../packages/brain-engine/src/index.ts';
import type { ForgeDurableStore } from './forgeStore.ts';
import { evaluatePatchPolicy } from './policyGuard.ts';
import type { AllowlistedCheckName, CodingToolSandbox } from './toolSandbox.ts';

export interface McpJsonRpcRequest {
  jsonrpc: '2.0';
  id: string | number;
  method: 'tools/list' | 'tools/call';
  params?: {
    serverId?: string;
    name?: string;
    arguments?: Record<string, unknown>;
  };
}

export interface McpJsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number;
  result?: unknown;
  error?: { code: number; message: string };
  durationMs: number;
}

/**
 * Built-in Local MCP Broker (JSON-RPC 2.0):
 * Dispatches standardized MCP tool calls across CRAFT's 5 starter servers
 * (`workspace-fs`, `brain-dag`, `polyglot-verify`, `sqlite-inspector`, `policy-audit`)
 * with zero external network dependencies and strict Policy Guard enforcement.
 */
export class LocalMcpBroker {
  private readonly store: ForgeDurableStore;
  private readonly sandbox: CodingToolSandbox;

  constructor(store: ForgeDurableStore, sandbox: CodingToolSandbox) {
    this.store = store;
    this.sandbox = sandbox;
  }

  public async handleJsonRpc(req: McpJsonRpcRequest): Promise<McpJsonRpcResponse> {
    const started = Date.now();
    const id = req.id ?? 1;

    try {
      if (req.method === 'tools/list') {
        const servers = this.store.listMcpServers();
        const filtered = req.params?.serverId
          ? servers.filter((s) => s.id === req.params?.serverId)
          : servers.filter((s) => s.enabled);

        const tools = filtered.flatMap((s) =>
          s.tools.map((t) => ({
            serverId: s.id,
            serverUri: s.uri,
            ...t,
          }))
        );
        return {
          jsonrpc: '2.0',
          id,
          result: { tools },
          durationMs: Math.max(1, Date.now() - started),
        };
      }

      if (req.method !== 'tools/call') {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Unsupported MCP method '${String(req.method)}'.` },
          durationMs: Math.max(1, Date.now() - started),
        };
      }

      const toolName = String(req.params?.name ?? '');
      const args = req.params?.arguments ?? {};
      const servers = this.store.listMcpServers();
      const ownerServer = servers.find((s) => s.tools.some((t) => t.name === toolName));

      if (!ownerServer) {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: `Unknown MCP tool '${toolName}'.` },
          durationMs: Math.max(1, Date.now() - started),
        };
      }
      if (!ownerServer.enabled) {
        return {
          jsonrpc: '2.0',
          id,
          error: {
            code: -32001,
            message: `MCP server '${ownerServer.name}' is currently disabled in the Cartridge Bay.`,
          },
          durationMs: Math.max(1, Date.now() - started),
        };
      }

      const brainDir = path.resolve(this.sandbox.workspaceRoot, 'brain');
      let result: unknown;

      switch (toolName) {
        case 'fs.list_files': {
          result = this.sandbox.listFiles(String(args.directory ?? '.'));
          break;
        }
        case 'fs.read_file': {
          result = this.sandbox.readFile(
            String(args.filePath ?? ''),
            typeof args.startLine === 'number' ? args.startLine : 1,
            typeof args.endLine === 'number' ? args.endLine : 180
          );
          break;
        }
        case 'fs.grep_search': {
          result = this.sandbox.grepSearch(
            String(args.query ?? ''),
            String(args.directory ?? '.')
          );
          break;
        }
        case 'brain.list_tasks': {
          const { index } = buildBrainIndex(brainDir);
          result = {
            checksum: index.checksum,
            totalTasks: index.stats.totalTasks,
            tasks: index.tasks,
          };
          break;
        }
        case 'brain.ready_queue': {
          const { graph } = buildBrainIndex(brainDir);
          result = {
            readyQueue: graph.readyQueue,
            cycles: graph.cycles,
            nodesCount: graph.nodes.length,
            edgesCount: graph.edges.length,
          };
          break;
        }
        case 'brain.search': {
          const { index } = buildBrainIndex(brainDir);
          result = {
            matches: searchBrainTasks(index, {
              text: typeof args.text === 'string' ? args.text : undefined,
              status: typeof args.status === 'string' ? args.status : undefined,
              domain: typeof args.domain === 'string' ? args.domain : undefined,
              worldSlug: typeof args.worldSlug === 'string' ? args.worldSlug : undefined,
            }),
          };
          break;
        }
        case 'verify.list_gates': {
          result = { gates: this.sandbox.listAllowlistedChecks() };
          break;
        }
        case 'verify.run_check': {
          const check = String(args.check ?? 'boundaries') as AllowlistedCheckName;
          result = await this.sandbox.runAllowlistedCheck(check);
          break;
        }
        case 'sqlite.list_tables': {
          result = { tables: this.store.introspectTables() };
          break;
        }
        case 'policy.get_rules': {
          result = { policy: this.store.getPolicy() };
          break;
        }
        case 'policy.evaluate_path': {
          const policy = this.store.getPolicy();
          result = evaluatePatchPolicy(policy, {
            filePath: String(args.filePath ?? ''),
            unifiedDiff: String(args.unifiedDiff ?? '+ preview line'),
            actorRole: typeof args.actorRole === 'string' ? args.actorRole : undefined,
          });
          break;
        }
        default:
          throw new Error(`MCP tool '${toolName}' has no local handler.`);
      }

      return {
        jsonrpc: '2.0',
        id,
        result: {
          serverId: ownerServer.id,
          serverUri: ownerServer.uri,
          tool: toolName,
          data: result,
        },
        durationMs: Math.max(1, Date.now() - started),
      };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        error: {
          code: -32000,
          message: err instanceof Error ? err.message : 'MCP execution failed',
        },
        durationMs: Math.max(1, Date.now() - started),
      };
    }
  }
}
