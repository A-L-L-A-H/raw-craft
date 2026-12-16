import addonsJson from '../../../contracts/addons.json' with { type: 'json' };
import apiRoutesJson from '../../../contracts/api-routes.json' with { type: 'json' };
import controlPlaneJson from '../../../contracts/control-plane.json' with { type: 'json' };
import designTokensJson from '../../../contracts/design-tokens.json' with { type: 'json' };
import envSchemaJson from '../../../contracts/env-schema.json' with { type: 'json' };
import forgeLoomSchemaJson from '../../../contracts/forge-loom.schema.json' with { type: 'json' };
import rbacPoliciesJson from '../../../contracts/rbac-policies.json' with { type: 'json' };
import schemaVersionJson from '../../../contracts/schema-version.json' with { type: 'json' };
import syncProtocolJson from '../../../contracts/sync-protocol.json' with { type: 'json' };
import universe99Json from '../../../contracts/universe-99.json' with { type: 'json' };
import workflowsAJJson from '../../../contracts/workflows-a-j.json' with { type: 'json' };
import workspaceRegistryJson from '../../../contracts/workspace-registry.json' with { type: 'json' };

export const UNIVERSE_CONTRACT = universe99Json;
export const RBAC_CONTRACT = rbacPoliciesJson;
export const WORKFLOWS_CONTRACT = workflowsAJJson;
export const SYNC_PROTOCOL_CONTRACT = syncProtocolJson;
export const CONTROL_PLANE_CONTRACT = controlPlaneJson;
export const API_ROUTES_CONTRACT = apiRoutesJson;
export const FORGE_LOOM_CONTRACT = forgeLoomSchemaJson;
export const WORKSPACE_REGISTRY_CONTRACT = workspaceRegistryJson;
export const ENV_SCHEMA_CONTRACT = envSchemaJson;
export const DESIGN_TOKENS_CONTRACT = designTokensJson;
export const SCHEMA_VERSION_CONTRACT = schemaVersionJson;
export const ADDONS_CONTRACT = addonsJson;

export { SKILL_CATEGORIES, type SkillCategory } from './skillCategories.ts';


export {
  FASTIFY_API_ZOD_CONTRACTS,
  getFastifyZodContract,
  type FastifyHttpMethod,
  type FastifyZodRouteContract,
} from './apiSchemas.ts';
export {
  buildOpenApi31Document,
  getContractRouteEntry,
  type OpenApi31Document,
} from './openapi.ts';

export type ContractFileName = keyof typeof schemaVersionJson.files;

/**
 * The workspaces that exist.
 *
 * The workspaces are the records of the model "craft.workspace", and the
 * add-ons contract holds them — it is what the database of the data plane
 * was seeded from.
 *
 * The planes that have no database of their own read the list from here,
 * so a workspace of no workspace is refused the same way in every one of
 * them.
 */
export function knownWorkspaceIds(): string[] {
  const addons = ADDONS_CONTRACT as {
    addons?: Array<{
      seeds?: Array<{
        model?: string;
        records?: Array<{ id?: string }>;
      }>;
    }>;
  };
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const addon of addons.addons ?? []) {
    for (const seed of addon.seeds ?? []) {
      if (seed.model !== 'craft.workspace') continue;
      for (const record of seed.records ?? []) {
        const id = typeof record.id === 'string' ? record.id.trim() : '';
        if (!id || seen.has(id)) continue;
        seen.add(id);
        ids.push(id);
      }
    }
  }
  return ids.sort();
}

/**
 * Whether a workspace is one of this workspace.
 *
 * The name of a workspace is only a name — a caller may write any name
 * at all. So the name is checked against the workspaces that exist, and
 * a name that is of no workspace is refused.
 */
export function isKnownWorkspaceId(workspaceId: string): boolean {
  const trimmed = workspaceId.trim();
  if (!trimmed) return false;
  return knownWorkspaceIds().includes(trimmed);
}

export interface ApiRouteSpec {
  method: string;
  path: string;
  ownerPlane?: string;
  purpose: string;
}

export function getAllContractedDataPlaneRoutes(): ApiRouteSpec[] {
  return [
    ...API_ROUTES_CONTRACT.fastifyNativeRoutes,
    ...API_ROUTES_CONTRACT.dataPlaneOrmAndWorkflowRoutes,
  ];
}

export function getAllContractedGatewayRoutes(): ApiRouteSpec[] {
  return [
    ...API_ROUTES_CONTRACT.tsGatewayLocalMirrorControlPlane,
    ...API_ROUTES_CONTRACT.localFirstSyncRoutes,
    ...API_ROUTES_CONTRACT.computeBridgeAndAuditRoutes,
    ...API_ROUTES_CONTRACT.forgeLoomWorkbenchRoutes,
  ];
}

/**
 * The routes the Rust core server answers.
 *
 * The core server lives under a prefix of its own, and the data plane hands
 * the paths of that prefix over to it. The routes used to sit outside the
 * contract, so nothing said what the core server answers.
 */
export function getAllContractedCoreServerRoutes(): ApiRouteSpec[] {
  return [...API_ROUTES_CONTRACT.rustCoreServerRoutes];
}

export function getAllContractedRoutes(): ApiRouteSpec[] {
  return [
    ...getAllContractedDataPlaneRoutes(),
    ...getAllContractedGatewayRoutes(),
    ...API_ROUTES_CONTRACT.rustComputeEndpoints,
    ...getAllContractedCoreServerRoutes(),
  ];
}

export interface ContractParitySummary {
  schemaVersion: string;
  masterChecksum: string;
  totalWorlds: number;
  primaryWorlds: number;
  expansionWorlds: number;
  rbacPoliciesCount: number;
  workflowsCount: number;
  contractedGatewayRoutesCount: number;
  contractedDataPlaneRoutesCount: number;
  contractedCoreServerRoutesCount: number;
  totalContractedRoutesCount: number;
  registeredAppsCount: number;
  registeredPackagesCount: number;
  registeredCratesCount: number;
  contractedEnvVarsCount: number;
  forgeLoomProviders: readonly string[];
  forgeLoomStages: readonly string[];
}

export function getContractParitySummary(): ContractParitySummary {
  const dataPlaneCount = getAllContractedDataPlaneRoutes().length;
  const gatewayCount = getAllContractedGatewayRoutes().length;
  const coreServerCount = getAllContractedCoreServerRoutes().length;
  return {
    schemaVersion: SCHEMA_VERSION_CONTRACT.schemaVersion,
    masterChecksum: SCHEMA_VERSION_CONTRACT.masterChecksum,
    totalWorlds:
      UNIVERSE_CONTRACT.primaryWorlds.length + UNIVERSE_CONTRACT.expansionWorlds.length,
    primaryWorlds: UNIVERSE_CONTRACT.primaryWorlds.length,
    expansionWorlds: UNIVERSE_CONTRACT.expansionWorlds.length,
    rbacPoliciesCount: RBAC_CONTRACT.policies.length,
    workflowsCount: WORKFLOWS_CONTRACT.workflows.length,
    contractedGatewayRoutesCount: gatewayCount,
    contractedDataPlaneRoutesCount: dataPlaneCount,
    contractedCoreServerRoutesCount: coreServerCount,
    totalContractedRoutesCount:
      dataPlaneCount +
      gatewayCount +
      API_ROUTES_CONTRACT.rustComputeEndpoints.length +
      coreServerCount,
    registeredAppsCount: WORKSPACE_REGISTRY_CONTRACT.apps.length,
    registeredPackagesCount: WORKSPACE_REGISTRY_CONTRACT.packages.length,
    registeredCratesCount: WORKSPACE_REGISTRY_CONTRACT.crates.length,
    contractedEnvVarsCount: ENV_SCHEMA_CONTRACT.variables.length,
    forgeLoomProviders: FORGE_LOOM_CONTRACT.providers,
    forgeLoomStages: FORGE_LOOM_CONTRACT.pipelineStageOrder,
  };
}
