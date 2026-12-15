import { z } from 'zod';
import apiRoutesJson from '../../../contracts/api-routes.json' with { type: 'json' };
import schemaVersionJson from '../../../contracts/schema-version.json' with { type: 'json' };
import { FASTIFY_API_ZOD_CONTRACTS, type FastifyZodRouteContract } from './apiSchemas.ts';

export interface OpenApi31Document {
  openapi: '3.1.0';
  info: {
    title: string;
    version: string;
    description: string;
    'x-craft-master-checksum': string;
  };
  servers: Array<{ url: string; description: string }>;
  tags: Array<{ name: string; description: string }>;
  paths: Record<string, Record<string, unknown>>;
}

function toOpenApiPath(fastifyPath: string): string {
  return fastifyPath.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
}

function extractPathParams(fastifyPath: string): string[] {
  const names: string[] = [];
  for (const match of fastifyPath.matchAll(/:([A-Za-z0-9_]+)/g)) {
    names.push(match[1]);
  }
  return names;
}

function safeZodToJsonSchema(schema: z.ZodType | undefined): Record<string, unknown> {
  if (!schema) {
    return { type: 'object', additionalProperties: true };
  }
  try {
    const raw = z.toJSONSchema(schema, { unrepresentable: 'any' }) as Record<string, unknown>;
    const copy = { ...raw };
    delete copy.$schema;
    return copy;
  } catch {
    return { type: 'object', additionalProperties: true };
  }
}

function inferRouteTag(routePath: string): string {
  if (routePath.startsWith('/api/control-plane/agent/swarm')) return 'Forge Loom Swarm';
  if (routePath.startsWith('/api/control-plane/agent')) return 'Forge Loom Agent';
  if (routePath.startsWith('/api/control-plane/brain')) return 'Brain Engine';
  if (routePath.startsWith('/api/control-plane/')) return 'Control Plane';
  if (routePath.startsWith('/api/sync/')) return 'Local-First Sync';
  if (routePath.startsWith('/api/orm/') || routePath.startsWith('/api/addons')) return 'Kernel ORM';
  if (routePath.startsWith('/api/auth/')) return 'Authentication';
  if (routePath.startsWith('/api/events/') || routePath === '/api/bootstrap') return 'Realtime & Bootstrap';
  if (routePath === '/api/openapi.json' || routePath === '/api/docs') return 'OpenAPI & Docs';
  return 'Data Plane';
}

function buildPurposeMap(): Map<string, string> {
  const map = new Map<string, string>();
  const groups = [
    apiRoutesJson.fastifyNativeRoutes ?? [],
    apiRoutesJson.dataPlaneOrmAndWorkflowRoutes ?? [],
    apiRoutesJson.tsGatewayLocalMirrorControlPlane ?? [],
    apiRoutesJson.localFirstSyncRoutes ?? [],
    apiRoutesJson.computeBridgeAndAuditRoutes ?? [],
    apiRoutesJson.forgeLoomWorkbenchRoutes ?? [],
  ];
  for (const group of groups) {
    for (const r of group) {
      map.set(`${r.method.toUpperCase()} ${r.path}`, r.purpose);
    }
  }
  return map;
}

interface ContractedRoute {
  method: string;
  path: string;
  purpose?: string;
}

/**
 * Every route the contract declares.
 */
function allContractedRouteGroups(): ContractedRoute[][] {
  const contract = apiRoutesJson as unknown as Record<string, ContractedRoute[]>;
  return [
    contract.fastifyNativeRoutes ?? [],
    contract.dataPlaneOrmAndWorkflowRoutes ?? [],
    contract.rustComputeEndpoints ?? [],
    contract.rustCoreServerRoutes ?? [],
    contract.tsGatewayLocalMirrorControlPlane ?? [],
    contract.localFirstSyncRoutes ?? [],
    contract.computeBridgeAndAuditRoutes ?? [],
    contract.forgeLoomWorkbenchRoutes ?? [],
  ];
}

/**
 * Generates an OpenAPI 3.1.0 specification directly from the SSOT Zod route registry
 * (`FASTIFY_API_ZOD_CONTRACTS`) and `contracts/api-routes.json` with zero drift.
 */
export function buildOpenApi31Document(options?: {
  serverUrl?: string;
}): OpenApi31Document {
  const purposeMap = buildPurposeMap();
  const paths: Record<string, Record<string, unknown>> = {};
  const tagSet = new Set<string>();

  for (const [key, contract] of Object.entries(FASTIFY_API_ZOD_CONTRACTS)) {
    const openApiPath = toOpenApiPath(contract.path);
    const methodLower = contract.method.toLowerCase();
    const tag = inferRouteTag(contract.path);
    tagSet.add(tag);

    const parameters: Array<Record<string, unknown>> = [];
    const pathParamNames = extractPathParams(contract.path);
    for (const paramName of pathParamNames) {
      parameters.push({
        name: paramName,
        in: 'path',
        required: true,
        schema: { type: 'string', minLength: 1 },
      });
    }

    if (contract.query) {
      const queryJson = safeZodToJsonSchema(contract.query);
      const props = (queryJson.properties ?? {}) as Record<string, Record<string, unknown>>;
      const requiredList = new Set(Array.isArray(queryJson.required) ? (queryJson.required as string[]) : []);
      for (const [qName, qSchema] of Object.entries(props)) {
        parameters.push({
          name: qName,
          in: 'query',
          required: requiredList.has(qName),
          schema: qSchema,
        });
      }
    }

    const operation: Record<string, unknown> = {
      operationId: `${methodLower}_${contract.path
        .replace(/^\/api\//, '')
        .replace(/[^A-Za-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')}`,
      summary: purposeMap.get(key) ?? `${contract.method} ${contract.path}`,
      tags: [tag],
      ...(parameters.length > 0 ? { parameters } : {}),
    };

    if (contract.body && contract.method !== 'GET' && contract.method !== 'DELETE') {
      operation.requestBody = {
        required: true,
        content: {
          'application/json': {
            schema: safeZodToJsonSchema(contract.body),
          },
        },
      };
    }

    const successContent = contract.isSseStream
      ? {
          'text/event-stream': {
            schema: { type: 'string', description: 'Server-Sent Events stream' },
          },
        }
      : {
          'application/json': {
            schema: safeZodToJsonSchema(contract.response),
          },
        };

    operation.responses = {
      '200': {
        description: 'Contract-verified response',
        content: successContent,
      },
      '400': {
        description: 'Zod contract payload validation error',
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                error: { type: 'string' },
                code: { type: 'string' },
                route: { type: 'string' },
                issues: { type: 'array', items: { type: 'object' } },
              },
            },
          },
        },
      },
    };

    if (!paths[openApiPath]) {
      paths[openApiPath] = {};
    }
    paths[openApiPath][methodLower] = operation;
  }

  // The routes the contract declares and the Zod registry does not hold.
  //
  // The document was made of the Zod registry alone — so the routes that
  // have no schema of their own were not in it: the routes of the ORM,
  // the routes of the workspaces, the endpoints of the compute sidecar
  // and the routes of the core server. So a client that was made from
  // the document could not call them, while the contract says they are
  // there.
  for (const group of allContractedRouteGroups()) {
    for (const route of group) {
      const key = `${route.method.toUpperCase()} ${route.path}`;
      const openApiPath = toOpenApiPath(route.path);
      const methodLower = route.method.toLowerCase();
      if (paths[openApiPath]?.[methodLower]) {
        // The Zod registry already described it, and its description is
        // the fuller one.
        continue;
      }

      const tag = inferRouteTag(route.path);
      tagSet.add(tag);

      const parameters: Array<Record<string, unknown>> = [];
      for (const paramName of extractPathParams(route.path)) {
        parameters.push({
          name: paramName,
          in: 'path',
          required: true,
          schema: { type: 'string', minLength: 1 },
        });
      }

      const operation: Record<string, unknown> = {
        operationId: `${methodLower}_${route.path
          .replace(/^\/api\//, '')
          .replace(/[^A-Za-z0-9]+/g, '_')
          .replace(/^_|_$/g, '')}`,
        summary: purposeMap.get(key) ?? `${route.method} ${route.path}`,
        tags: [tag],
        ...(parameters.length > 0 ? { parameters } : {}),
        responses: {
          '200': {
            description: 'Contracted response',
            content: { 'application/json': { schema: { type: 'object', additionalProperties: true } } },
          },
          '400': {
            description: 'Request refused',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    error: { type: 'string' },
                    code: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      };

      if (!paths[openApiPath]) {
        paths[openApiPath] = {};
      }
      paths[openApiPath][methodLower] = operation;
    }
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'CRAFT Operating System API',
      version: schemaVersionJson.schemaVersion,
      description:
        'Single-Source-of-Truth OpenAPI 3.1.0 specification generated directly from @craft/contracts Zod route schemas.',
      'x-craft-master-checksum': schemaVersionJson.masterChecksum,
    },
    servers: [
      {
        url: options?.serverUrl ?? '/',
        description: 'Active CRAFT Fastify 5 Data Plane & Control Plane Bridge',
      },
    ],
    tags: [...tagSet].sort().map((name) => ({
      name,
      description: `CRAFT ${name} endpoints`,
    })),
    paths,
  };
}

export function getContractRouteEntry(key: string): FastifyZodRouteContract | undefined {
  return FASTIFY_API_ZOD_CONTRACTS[key];
}
