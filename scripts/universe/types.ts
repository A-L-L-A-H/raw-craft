export type ContinentId = 'the-core' | 'the-business' | 'the-frontier';

export type ProductionStatus =
  | 'pilot-foundation-ready'
  | 'standalone-svg-ready'
  | 'blueprint-only';

export interface ContinentSpec {
  id: ContinentId;
  roman: 'I' | 'II' | 'III';
  name: string;
  subtitle: string;
  purpose: string;
  worldRange: string;
  terrainIdentity: string;
  elevationProfile: string;
  atmosphereAndLighting: string;
  focalCenterpiece: string;
  primaryTransitSpine: string;
  accentCue: string;
}

export interface WorldSpec {
  id: string; // e.g. "world-01"
  number: string; // "01".."27"
  name: string;
  slug: string;
  route: string;
  continent: ContinentId;
  category: string;
  description: string;
  primaryPurpose: string;
  primaryResponsibilities: string[];
  ownedEntities: string[];
  coreOperations: string[];
  supportingCapabilities: string[];
  dataDependencies: string[];
  inboundRelationships: string[];
  outboundRelationships: string[];
  sharedNexusServices: string[];
  explicitExclusions: string[];
  overlapRisksAndMitigation: string;
  // Visual & Architectural Spec (§8 & §9)
  visualIdentity: string;
  architecturalSilhouette: string;
  primaryBuildingType: string;
  architecturalLanguage: string;
  structuralCharacteristics: string;
  mainBuilding: string;
  supportingBuildings: string[];
  signatureLandmark: string;
  entranceDesign: string;
  signageConcept: string;
  environmentalProps: string[];
  ambientDetails: string[];
  foregroundLayer: string;
  midgroundLayer: string;
  backgroundLayer: string;
  lightingCharacteristics: string;
  visualFocalPoint: string;
  neighboringWorlds: string[]; // slugs
  infrastructureConnections: string[];
  importantVisualAssets: string[];
  potentialInteractiveAreas: string[];
  assetDependencies: string[];
  futureProductionRequirements: string[];
  // Spatial coordinates on continent schematic (0..1000 x 0..640) & universe schematic (0..2400 x 0..1600)
  continentPos: { x: number; y: number };
  universePos: { x: number; y: number };
  existingAssets: string[];
  productionStatus: ProductionStatus;
  svgPrefix: string;
}

export interface NexusCapabilitySpec {
  number: string;
  id: string;
  name: string;
  summary: string;
  capabilities: string[];
  primaryConsumers: string[];
  antiDuplicationRule: string;
}

export interface LandmarkSpec {
  number: string;
  id: string;
  name: string;
  region: string;
  role: string;
  visualForm: string;
  connectedWorlds: string[];
  universePos: { x: number; y: number };
}

export interface WorkflowStepSpec {
  order: number;
  worldSlug: string;
  worldName: string;
  action: string;
  dataExchanged: string;
}

export interface WorkflowSpec {
  code: string; // A..J
  slug: string;
  name: string;
  initiatingEvent: string;
  participatingWorlds: string[];
  steps: WorkflowStepSpec[];
  nexusServices: string[];
  expectedOutcome: string;
  failureAndApprovalPoints: string[];
  ownershipReviewNote: string;
}

export interface IndustryPackSpec {
  slug: string;
  name: string;
  summary: string;
  requiredWorlds: string[];
  optionalWorlds: string[];
  industryCapabilities: string[];
  additionalEntities: string[];
  keyIntegrations: string[];
  workflowTemplates: string[];
  visualExtensions: string[];
}
