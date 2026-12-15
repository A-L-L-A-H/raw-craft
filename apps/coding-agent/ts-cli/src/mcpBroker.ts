import path from 'node:path';
import { buildBrainIndex, searchBrainTasks } from '../../../../packages/brain-engine/src/index.ts';
import type { ForgeDurableStore } from './forgeStore.ts';
import {
  McpClient,
  McpServerRegistry,
  resolveMcpUri,
  type McpRemoteTool,
} from './mcpClient.ts';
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
 * The broker that dispatches the tool calls of the workspace.
 *
 * The local servers of CRAFT are answered here, the way they always were.
 * A server that lives somewhere else is reached over the protocol through
 * a client that speaks it, and the tools of that server are the ones it
 * offers. The local tools stay as a fallback and are labelled as such, so
 * nobody mistakes the fallback for the server.
 */
export class LocalMcpBroker {
  private readonly store: ForgeDurableStore;
  private readonly sandbox: CodingToolSandbox;
  private readonly registry = new McpServerRegistry();
  private readonly clients = new Map<string, McpClient>();

  constructor(store: ForgeDurableStore, sandbox: CodingToolSandbox) {
    this.store = store;
    this.sandbox = sandbox;
  }

  /**
   * Registers the way a server is reached.
   *
   * The address is written as it is, so the broker can tell a local server
   * from one that is somewhere else.
   */
  public registerServer(uri: string, options?: { bearerToken?: string }): boolean {
    const connection = resolveMcpUri(uri, options);
    if (!connection) return false;
    this.registry.register(connection);
    return true;
  }

  /**
   * The client of a server, when the server can be reached.
   *
   * The handshake is performed once, so the tools the broker offers are the
   * tools the server really has.
   */
  private async clientFor(uri: string): Promise<McpClient | null> {
    const connection = this.registry.resolve(uri);
    if (!connection) return null;

    const existing = this.clients.get(uri);
    if (existing) return existing;

    const client = new McpClient(connection.transport);
    try {
      await client.connect();
    } catch {
      // The server could not be reached, so the local tools answer instead.
      return null;
    }
    this.clients.set(uri, client);
    return client;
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
            // The origin of a tool is stated, so the local tools are never
            // mistaken for the tools of a server elsewhere.
            source: 'local-tool-bus',
            ...t,
          }))
        );

        // A server that lives somewhere else offers its own tools, and they
        // are the ones it really has.
        const remoteTools: Array<Record<string, unknown>> = [];
        for (const server of filtered) {
          if (!this.registry.resolve(server.uri)) continue;
          const client = await this.clientFor(server.uri);
          if (!client) continue;
          for (const tool of client.listTools()) {
            remoteTools.push({
              serverId: server.id,
              serverUri: server.uri,
              source: 'mcp-server',
              ...(tool as unknown as Record<string, unknown>),
            });
          }
        }

        return {
          jsonrpc: '2.0',
          id,
          result: { tools: [...tools, ...remoteTools] },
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

      // A tool of a server elsewhere is called through the protocol, so the
      // server answers it rather than the local bus.
      if (!ownerServer) {
        for (const server of servers) {
          if (!server.enabled) continue;
          if (!this.registry.resolve(server.uri)) continue;
          const client = await this.clientFor(server.uri);
          if (!client) continue;
          if (!client.listTools().some((t) => t.name === toolName)) continue;
          try {
            const answer = await client.callTool(toolName, args);
            return {
              jsonrpc: '2.0',
              id,
              result: {
                serverId: server.id,
                serverUri: server.uri,
                source: 'mcp-server',
                tool: toolName,
                data: answer.result,
              },
              durationMs: Math.max(1, Date.now() - started),
            };
          } catch (err) {
            return {
              jsonrpc: '2.0',
              id,
              error: {
                code: -32000,
                message: err instanceof Error ? err.message : 'The MCP call failed.',
              },
              durationMs: Math.max(1, Date.now() - started),
            };
          }
        }
      }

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
          // The dry-run answers the same way the approval does.
          //
          // The role was not asked for, so the part of the guard that
          // decides who may approve was skipped — and the dry-run said
          // that a path which needs an administrator was allowed, while
          // the approval refused it.
          result = evaluatePatchPolicy(policy, {
            filePath: String(args.filePath ?? ''),
            unifiedDiff: String(args.unifiedDiff ?? '+ preview line'),
            actorRole: typeof args.actorRole === 'string' ? args.actorRole : undefined,
            requireRole: true,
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
