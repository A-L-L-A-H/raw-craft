import apiRoutesJson from '../../../contracts/api-routes.json' with { type: 'json' };
import brainTaskSchemaJson from '../../../contracts/brain-task.schema.json' with { type: 'json' };
import controlPlaneJson from '../../../contracts/control-plane.json' with { type: 'json' };
import forgeLoomSchemaJson from '../../../contracts/forge-loom.schema.json' with { type: 'json' };
import rbacPoliciesJson from '../../../contracts/rbac-policies.json' with { type: 'json' };
import schemaVersionJson from '../../../contracts/schema-version.json' with { type: 'json' };
import syncProtocolJson from '../../../contracts/sync-protocol.json' with { type: 'json' };
import universe99Json from '../../../contracts/universe-99.json' with { type: 'json' };
import workflowsAJJson from '../../../contracts/workflows-a-j.json' with { type: 'json' };

export const UNIVERSE_CONTRACT = universe99Json;
export const RBAC_CONTRACT = rbacPoliciesJson;
export const WORKFLOWS_CONTRACT = workflowsAJJson;
export const SYNC_PROTOCOL_CONTRACT = syncProtocolJson;
export const CONTROL_PLANE_CONTRACT = controlPlaneJson;
export const API_ROUTES_CONTRACT = apiRoutesJson;
export const BRAIN_TASK_SCHEMA = brainTaskSchemaJson;
export const FORGE_LOOM_CONTRACT = forgeLoomSchemaJson;
export const SCHEMA_VERSION_CONTRACT = schemaVersionJson;

export type ContractFileName = keyof typeof schemaVersionJson.files;

export interface ApiRouteSpec {
  method: string;
  path: string;
  purpose: string;
}

export function getAllContractedGatewayRoutes(): ApiRouteSpec[] {
  return [
    ...API_ROUTES_CONTRACT.tsGatewayLocalMirrorControlPlane,
    ...API_ROUTES_CONTRACT.localFirstSyncRoutes,
    ...API_ROUTES_CONTRACT.computeBridgeAndAuditRoutes,
    ...API_ROUTES_CONTRACT.forgeLoomWorkbenchRoutes,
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
  forgeLoomProviders: readonly string[];
  forgeLoomStages: readonly string[];
}

export function getContractParitySummary(): ContractParitySummary {
  return {
    schemaVersion: SCHEMA_VERSION_CONTRACT.schemaVersion,
    masterChecksum: SCHEMA_VERSION_CONTRACT.masterChecksum,
    totalWorlds:
      UNIVERSE_CONTRACT.primaryWorlds.length + UNIVERSE_CONTRACT.expansionWorlds.length,
    primaryWorlds: UNIVERSE_CONTRACT.primaryWorlds.length,
    expansionWorlds: UNIVERSE_CONTRACT.expansionWorlds.length,
    rbacPoliciesCount: RBAC_CONTRACT.policies.length,
    workflowsCount: WORKFLOWS_CONTRACT.workflows.length,
    contractedGatewayRoutesCount: getAllContractedGatewayRoutes().length,
    forgeLoomProviders: FORGE_LOOM_CONTRACT.providers,
    forgeLoomStages: FORGE_LOOM_CONTRACT.pipelineStageOrder,
  };
}
