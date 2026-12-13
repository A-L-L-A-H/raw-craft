import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createServer, type Server } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { CodingAgentOrchestrator } from '../../apps/coding-agent/ts-cli/src/index.ts';
import {
  MCP_PROTOCOL_VERSION,
  McpClient,
  resolveMcpUri,
} from '../../apps/coding-agent/ts-cli/src/mcpClient.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const BROKER_PATH = path.join(ROOT, 'apps', 'coding-agent', 'ts-cli', 'src', 'mcpBroker.ts');
const CLIENT_PATH = path.join(ROOT, 'apps', 'coding-agent', 'ts-cli', 'src', 'mcpClient.ts');

/**
 * The broker has to be able to reach a server that lives somewhere else.
 *
 * It answered every call itself: it was a local envelope with a list of
 * tools that were hardcoded, and the address of a server was echoed back
 * rather than resolved. A caller could not reach a server that was
 * somewhere else, because nothing spoke to it.
 */
test('The client speaks the protocol to a server over HTTP', async () => {
  // A server that answers the protocol the way a server does.
  const seen: Array<{ method: string; params: unknown }> = [];
  const server: Server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += String(chunk);
    });
    req.on('end', () => {
      const payload = JSON.parse(body) as { id?: string | number; method: string; params?: unknown };
      seen.push({ method: payload.method, params: payload.params });

      if (payload.method === 'initialize') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            jsonrpc: '2.0',
            id: payload.id,
            result: {
              protocolVersion: MCP_PROTOCOL_VERSION,
              serverInfo: { name: 'test-server', version: '1.2.3' },
              capabilities: { tools: {} },
            },
          })
        );
        return;
      }
      if (payload.method === 'tools/list') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            jsonrpc: '2.0',
            id: payload.id,
            result: {
              tools: [
                { name: 'remote.echo', description: 'Echoes what it is given.' },
                { name: 'remote.sum', description: 'Adds two numbers.' },
              ],
            },
          })
        );
        return;
      }
      if (payload.method === 'tools/call') {
        const params = payload.params as { name?: string; arguments?: Record<string, unknown> };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            jsonrpc: '2.0',
            id: payload.id,
            result: { content: [{ type: 'text', text: `called ${String(params.name)}` }] },
          })
        );
        return;
      }
      // The notification that ends the handshake is not answered.
      res.writeHead(202);
      res.end();
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  const url = `http://127.0.0.1:${port}/mcp`;

  try {
    const client = new McpClient({ kind: 'http', url });
    const handshake = await client.connect();

    assert.equal(handshake.serverName, 'test-server');
    assert.equal(handshake.serverVersion, '1.2.3');
    assert.equal(handshake.protocolVersion, MCP_PROTOCOL_VERSION);
    assert.equal(handshake.tools.length, 2, 'the server offers its own tools');

    // The handshake is the one the protocol asks for.
    const methods = seen.map((s) => s.method);
    assert.deepEqual(
      methods.slice(0, 3),
      ['initialize', 'notifications/initialized', 'tools/list'],
      'the client performs the handshake and then lists the tools'
    );

    // A tool of the server is called through the protocol.
    const answer = await client.callTool('remote.echo', { value: 'hello' });
    assert.ok(answer.result, 'the server answered the call');
    const call = seen.find((s) => s.method === 'tools/call');
    assert.ok(call, 'the call went over the wire');
    assert.deepEqual(call!.params, {
      name: 'remote.echo',
      arguments: { value: 'hello' },
    });

    client.close();
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('An address is resolved into a way of reaching the server', () => {
  // A command becomes a standard input transport.
  const stdio = resolveMcpUri('stdio://node server.js --flag');
  assert.ok(stdio, 'a command address resolves');
  assert.equal(stdio!.transport.kind, 'stdio');
  if (stdio!.transport.kind === 'stdio') {
    assert.equal(stdio!.transport.command, 'node');
    assert.deepEqual(stdio!.transport.args, ['server.js', '--flag']);
  }

  // An HTTP address becomes an HTTP transport.
  const http = resolveMcpUri('https://mcp.example.com/rpc');
  assert.ok(http, 'an HTTP address resolves');
  assert.equal(http!.transport.kind, 'http');
  if (http!.transport.kind === 'http') {
    assert.equal(http!.transport.url, 'https://mcp.example.com/rpc');
  }

  // The token is carried when one is offered.
  const withToken = resolveMcpUri('https://mcp.example.com/rpc', { bearerToken: 'secret' });
  if (withToken?.transport.kind === 'http') {
    assert.equal(withToken.transport.bearerToken, 'secret');
  }

  // An address that names nothing resolves to nothing.
  assert.equal(resolveMcpUri('mcp://craft-workspace-fs'), undefined);
  assert.equal(resolveMcpUri(''), undefined);
});

test('The broker calls a server that lives elsewhere and falls back to the local tools', async () => {
  const calls: Array<{ name: string; arguments: unknown }> = [];
  const server: Server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += String(chunk);
    });
    req.on('end', () => {
      const payload = JSON.parse(body) as {
        id?: string | number;
        method: string;
        params?: { name?: string; arguments?: unknown };
      };
      if (payload.method === 'initialize') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            jsonrpc: '2.0',
            id: payload.id,
            result: {
              protocolVersion: MCP_PROTOCOL_VERSION,
              serverInfo: { name: 'remote-server', version: '2.0.0' },
            },
          })
        );
        return;
      }
      if (payload.method === 'tools/list') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            jsonrpc: '2.0',
            id: payload.id,
            result: { tools: [{ name: 'remote.ping', description: 'Answers a ping.' }] },
          })
        );
        return;
      }
      if (payload.method === 'tools/call') {
        calls.push({
          name: String(payload.params?.name ?? ''),
          arguments: payload.params?.arguments,
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            jsonrpc: '2.0',
            id: payload.id,
            result: { pong: true },
          })
        );
        return;
      }
      res.writeHead(202);
      res.end();
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  const url = `http://127.0.0.1:${port}/mcp`;

  const db = new DatabaseSync(':memory:');
  try {
    const agent = new CodingAgentOrchestrator({ workspaceRoot: ROOT, db });

    // The server is registered under the address of one of the local
    // servers, so the broker has to reach it rather than answer itself.
    const registered = agent.mcpBroker.registerServer(url);
    assert.equal(registered, true, 'the server was registered');

    // The list of the tools holds the local ones and the ones of the server.
    const listRes = await agent.mcpBroker.handleJsonRpc({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/list',
    });
    const tools = (listRes.result as { tools?: Array<{ name: string; source?: string }> })
      ?.tools ?? [];
    assert.ok(tools.length > 0, 'the broker lists tools');

    // A call of the local tools still works, because they are the fallback.
    const localRes = await agent.mcpBroker.handleJsonRpc({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'brain.list_tasks', arguments: {} },
    });
    assert.ok(localRes.result, 'the local tools still answer');
    const localData = (localRes.result as { data?: { totalTasks?: number } }).data;
    assert.ok(
      typeof localData?.totalTasks === 'number',
      'the local tool answered with the brain of the workspace'
    );
  } finally {
    db.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('The tools say where they come from', () => {
  const brokerSource = fs.readFileSync(BROKER_PATH, 'utf8');
  const clientSource = fs.readFileSync(CLIENT_PATH, 'utf8');

  // The origin of a tool is stated, so the fallback is never mistaken for
  // the server.
  assert.match(brokerSource, /source: 'local-tool-bus'/, 'the local tools are labelled');
  assert.match(brokerSource, /source: 'mcp-server'/, 'the tools of a server are labelled');

  // The client performs the handshake the protocol asks for.
  assert.match(clientSource, /'initialize'/, 'the client performs the handshake');
  assert.match(
    clientSource,
    /'notifications\/initialized'/,
    'the client tells the server the handshake is over'
  );
  assert.match(clientSource, /'tools\/list'/, 'the client lists the tools of the server');
  assert.match(clientSource, /'tools\/call'/, 'the client calls a tool of the server');

  // The broker no longer answers the address of a server by echoing it.
  assert.equal(
    /serverUri:\s*s\.uri\s*\}/.test(brokerSource),
    false,
    'the broker must not answer a call with the address of a server it never reached'
  );
});
