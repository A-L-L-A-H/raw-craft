import type { ServerResponse } from 'node:http';
import type { FastifyRequest } from 'fastify';
import type { CraftDatabase } from '../../db.ts';
import type { CodingAgentOrchestrator, SwarmDagOrchestrator } from '../../../../coding-agent/ts-cli/src/index.ts';
import type { createSqliteControlPlaneEngine } from '../controlPlaneStore.ts';
import type { HybridEdgeSyncBridge } from '../edgeSyncBridge.ts';

export type ControlPlaneEngineBundle = ReturnType<typeof createSqliteControlPlaneEngine>;

export interface BridgeCaller {
  id: string;
  email: string;
  name: string;
  role: string;
  authType: 'oidc-jwt' | 'gateway-session';
}

export interface ControlPlaneBridgeContext {
  db: CraftDatabase;
  store: ControlPlaneEngineBundle['store'];
  engine: ControlPlaneEngineBundle['engine'];
  edgeBridge: HybridEdgeSyncBridge;
  codingAgent: CodingAgentOrchestrator;
  swarmOrchestrator: SwarmDagOrchestrator;
  /**
   * The subscribers of the stream of the changes.
   *
   * Every subscriber is held with the workspace it asked for, so a change
   * of one workspace is only told to the subscribers of that workspace.
   */
  sseClients: Map<ServerResponse, string | undefined>;
  /**
   * Tells the subscribers about something that happened.
   *
   * The workspace is named when the thing happened in one, so a subscriber
   * of another workspace is not told about it.
   */
  broadcastSse: (event: string, data: unknown, workspaceId?: string) => void;
  resolveCaller: (req: FastifyRequest) => BridgeCaller | null;
  /**
   * The caller of a stream.
   *
   * A stream is opened by the browser, and the browser cannot name the
   * caller — so the token of the caller travels in the address of the
   * stream. It is a stream alone that reads it from there.
   */
  resolveStreamCaller: (req: FastifyRequest) => BridgeCaller | null;
}

export function getBearer(req: FastifyRequest): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}

/**
 * The token of the caller, from the header or from the address.
 *
 * A stream is opened by the browser, and the browser cannot name the
 * caller — an `EventSource` sends no header of its own. So the token
 * travels in the address, the way it travels in the address of the
 * authorization of the OAuth flow.
 *
 * The header is read first — so a program that can name itself does, and
 * the address is the way the browser has.
 */
export function getBearerOrQueryToken(req: FastifyRequest): string | null {
  const header = getBearer(req);
  if (header) return header;
  const token = asQuery(req).access_token;
  return typeof token === 'string' && token.trim() ? token.trim() : null;
}

export function asQuery(req: FastifyRequest): Record<string, unknown> {
  return (req.query ?? {}) as Record<string, unknown>;
}

export function queryStr(req: FastifyRequest, key: string): string | undefined {
  const val = asQuery(req)[key];
  return typeof val === 'string' ? val : undefined;
}

export function asParams(req: FastifyRequest): Record<string, string> {
  return (req.params ?? {}) as Record<string, string>;
}
