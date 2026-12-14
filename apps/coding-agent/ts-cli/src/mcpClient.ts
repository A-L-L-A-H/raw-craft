import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createInterface, type Interface } from 'node:readline';

/**
 * The client that speaks the Model Context Protocol to a real server.
 *
 * The broker answered every call itself: it was a local envelope with a
 * list of tools that were hardcoded, and the address of a server was
 * echoed back rather than resolved. A caller could not reach a server that
 * was somewhere else, because nothing spoke to it.
 *
 * This client speaks the protocol over a transport, performs the handshake a
 * server expects, and lists and calls the tools of that server. The local
 * tools stay as a fallback and are labelled as such, so nobody mistakes the
 * fallback for the server.
 */

/** The version of the protocol this client speaks. */
export const MCP_PROTOCOL_VERSION = '2024-11-05';

/** A tool a server offers. */
export interface McpRemoteTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

/** The answer of a server to a request. */
export interface McpJsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

/** How a client reaches a server. */
export type McpTransport =
  | {
      /** The transport is a command that is run and spoken to over its pipes. */
      kind: 'stdio';
      /** The command that is run. */
      command: string;
      /** The arguments it is run with. */
      args: readonly string[];
      /** The working directory it is run in. */
      cwd?: string;
    }
  | {
      /** The transport is a server that is spoken to over HTTP. */
      kind: 'http';
      /** The address of the server. */
      url: string;
      /** The token that is offered, when the server wants one. */
      bearerToken?: string;
    };

/** The configuration of a server, resolved from its address. */
export interface McpServerConnection {
  /** The address the server is known by. */
  uri: string;
  /** The transport that reaches it. */
  transport: McpTransport;
}

/** What the client learned from a server. */
export interface McpServerHandshake {
  /** The name the server calls itself. */
  serverName: string;
  /** The version of the server. */
  serverVersion: string;
  /** The version of the protocol the server speaks. */
  protocolVersion: string;
  /** The tools the server offers. */
  tools: McpRemoteTool[];
}

/** The reason a call did not reach a server. */
export class McpTransportError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'McpTransportError';
  }
}

/**
 * The registry that resolves an address into a way of reaching it.
 *
 * The addresses the workspace uses are the local ones, so they resolve to
 * the local tools. An address that names a command or an HTTP server
 * resolves to a transport that reaches it, so a server that is somewhere
 * else can be used.
 */
export class McpServerRegistry {
  private readonly connections = new Map<string, McpServerConnection>();

  /**
   * Registers the way a server is reached.
   *
   * The address is kept as it was written, so the broker can tell which
   * tools belong to a local server and which belong to a remote one.
   */
  public register(connection: McpServerConnection): void {
    this.connections.set(connection.uri, connection);
  }

  /**
   * The way a server is reached, when it is registered.
   *
   * An address that was not registered resolves to nothing, so a caller is
   * told the server is unknown rather than answered from somewhere else.
   */
  public resolve(uri: string): McpServerConnection | undefined {
    return this.connections.get(uri);
  }

  /** The addresses that are registered. */
  public list(): string[] {
    return [...this.connections.keys()];
  }
}

/**
 * The client that speaks the protocol to one server.
 *
 * The handshake is performed once, and the tools of the server are learned
 * from it, so a call names a tool the server really offers.
 */
/**
 * The time a standard input server has to answer.
 *
 * The HTTP transport has had one for a long time; the standard input one
 * had none, so a server that never answered held the request for ever.
 */
/** The time a standard input server has to answer. */
function stdioTimeoutMs(): number {
  const raw = Number(process.env.CRAFT_MCP_STDIO_TIMEOUT_MS ?? 15_000);
  return Number.isFinite(raw) && raw > 0 ? raw : 15_000;
}

export class McpClient {
  private child: ChildProcessWithoutNullStreams | null = null;
  private reader: Interface | null = null;
  private nextId = 1;
  private readonly pending = new Map<
    string | number,
    { resolve: (value: string) => void; reject: (err: Error) => void }
  >();
  private handshake: McpServerHandshake | null = null;

  public constructor(private readonly transport: McpTransport) {}

  /** What the client learned from the server, once it has spoken to it. */
  public getHandshake(): McpServerHandshake | null {
    return this.handshake;
  }

  /**
   * Starts the server and performs the handshake.
   *
   * The server is told who the client is and which version of the protocol
   * it speaks, and the client is told the same about the server.
   */
  public async connect(): Promise<McpServerHandshake> {
    if (this.handshake) return this.handshake;

    const initResponse = await this.request('initialize', {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: { tools: {} },
      clientInfo: { name: 'craft-coding-agent', version: '4.0.0' },
    });

    const result = initResponse.result as
      | { protocolVersion?: string; serverInfo?: { name?: string; version?: string } }
      | undefined;

    // The server is told that the handshake is over, the way the protocol
    // asks for.
    await this.notify('notifications/initialized', {});

    const toolsResponse = await this.request('tools/list', {});
    const toolsResult = toolsResponse.result as { tools?: McpRemoteTool[] } | undefined;

    this.handshake = {
      serverName: result?.serverInfo?.name ?? 'unknown',
      serverVersion: result?.serverInfo?.version ?? 'unknown',
      protocolVersion: result?.protocolVersion ?? MCP_PROTOCOL_VERSION,
      tools: Array.isArray(toolsResult?.tools) ? toolsResult.tools : [],
    };
    return this.handshake;
  }

  /** The tools the server offers. */
  public listTools(): McpRemoteTool[] {
    return this.handshake?.tools ?? [];
  }

  /**
   * Calls a tool of the server.
   *
   * The arguments are passed as they are, and the answer of the server is
   * returned as it is, so a caller sees what the server said.
   */
  public async callTool(
    name: string,
    args: Record<string, unknown> = {}
  ): Promise<{ result?: unknown; error?: { code: number; message: string } }> {
    const response = await this.request('tools/call', { name, arguments: args });
    if (response.error) {
      throw new McpTransportError(response.error.message);
    }
    return { result: response.result };
  }

  /** Stops the server, when there is one. */
  public close(): void {
    this.reader?.close();
    this.reader = null;
    this.child?.kill();
    this.child = null;
    for (const { reject } of this.pending.values()) {
      reject(new McpTransportError('the connection was closed'));
    }
    this.pending.clear();
  }

  /**
   * Sends a request and waits for the answer.
   *
   * The answer is matched by the identifier of the request, so a server
   * that answers out of order does not confuse the caller.
   */
  private async request(
    method: string,
    params: Record<string, unknown>
  ): Promise<McpJsonRpcResponse> {
    const id = this.nextId++;
    const payload = { jsonrpc: '2.0' as const, id, method, params };

    const raw = await this.send(payload);
    const parsed = JSON.parse(raw) as McpJsonRpcResponse;
    if (parsed.id !== id) {
      throw new McpTransportError(
        `the server answered request ${String(parsed.id)} for request ${String(id)}.`
      );
    }
    return parsed;
  }

  /**
   * Sends a notification.
   *
   * A notification is not answered, so nothing is waited for.
   */
  private async notify(method: string, params: Record<string, unknown>): Promise<void> {
    await this.send({ jsonrpc: '2.0' as const, method, params });
  }

  /** Writes a message on the transport and reads the answer. */
  private async send(payload: unknown): Promise<string> {
    if (this.transport.kind === 'http') {
      return this.sendHttp(payload);
    }
    return this.sendStdio(payload);
  }

  /** Speaks to a server over HTTP. */
  private async sendHttp(payload: unknown): Promise<string> {
    if (this.transport.kind !== 'http') {
      throw new McpTransportError('the transport is not an HTTP transport.');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      };
      if (this.transport.bearerToken) {
        headers.Authorization = `Bearer ${this.transport.bearerToken}`;
      }
      const res = await fetch(this.transport.url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new McpTransportError(`the server answered ${res.status}.`);
      }
      const body = await res.text();
      // A server that speaks the event stream answers with frames, so the
      // answer is taken out of the frames.
      const trimmed = body.trim();
      if (trimmed.startsWith('event:') || trimmed.startsWith('data:')) {
        const dataLines = trimmed
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trim());
        const answer = dataLines.find((line) => line.startsWith('{'));
        if (!answer) {
          throw new McpTransportError('the server answered with no data frame.');
        }
        return answer;
      }
      return body;
    } catch (err) {
      if (err instanceof McpTransportError) throw err;
      throw new McpTransportError(
        `the server could not be reached: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      clearTimeout(timer);
    }
  }

  /** Speaks to a server over the pipes of a command. */
  private async sendStdio(payload: unknown): Promise<string> {
    if (this.transport.kind !== 'stdio') {
      throw new McpTransportError('the transport is not a standard input transport.');
    }
    if (!this.child) {
      this.child = spawn(this.transport.command, [...this.transport.args], {
        cwd: this.transport.cwd ?? process.cwd(),
        stdio: ['pipe', 'pipe', 'pipe'],
      }) as ChildProcessWithoutNullStreams;

      // A command that is not there raises an error on the child, and
      // without a listener it takes the whole process down.
      this.child.on('error', (err: Error) => {
        this.rejectAllPending(
          new McpTransportError(`the server could not be started: ${err.message}`)
        );
        this.close();
      });
      this.child.on('exit', (code: number | null) => {
        this.rejectAllPending(
          new McpTransportError(`the server stopped before it answered (exit ${code ?? 'unknown'}).`)
        );
      });

      this.reader = createInterface({ input: this.child.stdout });
      this.reader.on('line', (line: string) => this.handleLine(line));
    }

    return new Promise<string>((resolve, reject) => {
      const id = (payload as { id?: string | number }).id;
      if (id === undefined) {
        // A notification is written and nothing is waited for.
        this.child?.stdin.write(`${JSON.stringify(payload)}\n`);
        resolve('');
        return;
      }

      // The answer has to come within a deadline.
      //
      // A server that never answers used to leave the caller waiting for
      // ever, and the request that asked it never came back.
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(
          new McpTransportError(
            `the server did not answer within ${stdioTimeoutMs()}ms.`
          )
        );
      }, stdioTimeoutMs());

      this.pending.set(id, {
        resolve: (value: string) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (err: Error) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      this.child?.stdin.write(`${JSON.stringify(payload)}\n`);
    });
  }

  /** Refuses every answer that was still being waited for. */
  private rejectAllPending(err: Error): void {
    for (const [, waiter] of this.pending) {
      waiter.reject(err);
    }
    this.pending.clear();
  }

  /** Hands an answer to the caller that asked for it. */
  private handleLine(line: string): void {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{')) return;
    let parsed: McpJsonRpcResponse;
    try {
      parsed = JSON.parse(trimmed) as McpJsonRpcResponse;
    } catch {
      return;
    }
    const waiter = this.pending.get(parsed.id);
    if (!waiter) {
      // An answer for a request that was never made is a protocol error.
      //
      // It used to be dropped, so a server that answered with the wrong
      // identifier left the caller waiting for ever.
      if (parsed.id !== undefined && parsed.id !== null) {
        this.rejectAllPending(
          new McpTransportError(
            `the server answered request ${String(parsed.id)}, which was never asked.`
          )
        );
      }
      return;
    }
    this.pending.delete(parsed.id);
    waiter.resolve(trimmed);
  }
}

/**
 * Resolves an address into a transport.
 *
 * An address that names a command becomes a standard input transport, an
 * address that names an HTTP server becomes an HTTP transport, and an
 * address the workspace knows stays local.
 */
export function resolveMcpUri(
  uri: string,
  options?: { bearerToken?: string }
): McpServerConnection | undefined {
  const trimmed = uri.trim();
  if (!trimmed) return undefined;

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return {
      uri: trimmed,
      transport: {
        kind: 'http',
        url: trimmed,
        ...(options?.bearerToken ? { bearerToken: options.bearerToken } : {}),
      },
    };
  }

  // A command is written as `stdio://command arg arg`.
  if (trimmed.startsWith('stdio://')) {
    const rest = trimmed.slice('stdio://'.length);
    const parts = rest.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return undefined;
    return {
      uri: trimmed,
      transport: {
        kind: 'stdio',
        command: parts[0],
        args: parts.slice(1),
      },
    };
  }

  return undefined;
}
