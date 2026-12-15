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
}

export function getBearer(req: FastifyRequest): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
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
