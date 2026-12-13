import {
  type BellumExpansionWorldMeta,
  type FieldDefinition,
  type ModelActionDefinition,
  type ModelDefinition,
  type SelectionOption,
  type ViewSpec,
  fields,
} from '@craft/kernel';

/**
 * The schema of one expansion world.
 *
 * Every expansion world was given the schema of its archetype, so seventy
 * two worlds shared nine schemas and one view. Two worlds that own different
 * entities, follow different workflows and exclude different work ended up
 * with the same table and the same screen.
 *
 * The schema of a world is derived from what the world actually is: the
 * entities it owns become the records it keeps, the workflows it follows
 * become the stages it moves through, and the work it excludes becomes the
 * boundaries it declares.
 */
export interface ExpansionWorldSchema {
  /** The primary record the world keeps. */
  primaryEntity: string;
  /** The secondary record the world keeps. */
  secondaryEntity: string;
  /** Every entity the world owns, in the order they are declared. */
  entities: readonly string[];
  /** The stages a record moves through, one per workflow the world follows. */
  stages: readonly SelectionOption[];
  /** The workflows the world follows. */
  workflowCodes: readonly string[];
  /** The work the world leaves to someone else. */
  explicitExclusions: readonly string[];
  /** The label of the field that names the record. */
  codeLabel: string;
  /** The label of the field that names the accountable person. */
  ownerLabel: string;
  /** The label of the field that carries the measure of the record. */
  metricLabel: string;
  /** Whether the measure is an amount of money or a count. */
  metricType: 'currency' | 'integer';
  /** The label of the action that moves a record forward. */
  advanceLabel: string;
  /** The label of the action that closes a record. */
  resolveLabel: string;
  /** The people a record is assigned to by default. */
  defaultOwners: readonly string[];
  /** The measures a record can hold. */
  metricSamples: readonly (string | number)[];
  /** The name of the view that lists the records. */
  ledgerViewId: string;
  /** The wing the records are grouped under. */
  ledgerWingId: string;
}

/**
 * The words a world uses for the things it keeps.
 *
 * A world that owns a StrategicPillar calls its record a pillar, not an
 * account. The vocabulary is taken from the entity names rather than from a
 * fixed list, so the labels follow the domain.
 */
const ENTITY_ROLE_HINTS: ReadonlyArray<{
  match: RegExp;
  codeLabel: string;
  ownerLabel: string;
  metricLabel: string;
  metricType: 'currency' | 'integer';
  advanceLabel: string;
  resolveLabel: string;
}> = [
  {
    match: /(ledger|journal|entry|posting|invoice|receipt|payment|settlement|reconcil)/i,
    codeLabel: 'Journal / Entry Ref',
    ownerLabel: 'Controller',
    metricLabel: 'Amount (USD)',
    metricType: 'currency',
    advanceLabel: 'Advance Close',
    resolveLabel: 'Mark Settled',
  },
  {
    match: /(bill|invoice|subscription|seat|plan|renewal|quote|contract)/i,
    codeLabel: 'Billing Reference',
    ownerLabel: 'Billing Owner',
    metricLabel: 'Billed Amount (USD)',
    metricType: 'currency',
    advanceLabel: 'Advance Billing',
    resolveLabel: 'Mark Billed',
  },
  {
    match: /(order|shipment|lot|delivery|freight|warehouse|inventory|procure|purchase)/i,
    codeLabel: 'Order / Shipment Ref',
    ownerLabel: 'Operations Lead',
    metricLabel: 'Units / Amount (USD)',
    metricType: 'integer',
    advanceLabel: 'Advance Flow',
    resolveLabel: 'Mark Dispatched',
  },
  {
    match: /(deal|account|lead|opportunit|quote|campaign|sales)/i,
    codeLabel: 'Account / Deal Ref',
    ownerLabel: 'Commercial Lead',
    metricLabel: 'Deal Value (USD)',
    metricType: 'currency',
    advanceLabel: 'Advance Pipeline',
    resolveLabel: 'Mark Won',
  },
  {
    match: /(payroll|salary|benefit|compensation|remittance|tax)/i,
    codeLabel: 'Payroll Run Ref',
    ownerLabel: 'Payroll Owner',
    metricLabel: 'Gross Amount (USD)',
    metricType: 'currency',
    advanceLabel: 'Advance Cycle',
    resolveLabel: 'Mark Paid',
  },
  {
    match: /(employee|headcount|candidate|onboard|training|program|participant|talent)/i,
    codeLabel: 'Record / Program Ref',
    ownerLabel: 'People Lead',
    metricLabel: 'Participants / Units',
    metricType: 'integer',
    advanceLabel: 'Advance Cycle',
    resolveLabel: 'Mark Completed',
  },
  {
    match: /(incident|alert|monitor|node|pipeline|service|sla|incident|observab|metric)/i,
    codeLabel: 'Monitor / Incident Ref',
    ownerLabel: 'Platform SRE',
    metricLabel: 'Health Score (%)',
    metricType: 'integer',
    advanceLabel: 'Advance Check',
    resolveLabel: 'Mark Nominal',
  },
  {
    match: /(policy|matter|control|risk|legal|contract|audit|compliance|regulat)/i,
    codeLabel: 'Matter / Control Ref',
    ownerLabel: 'Governance Lead',
    metricLabel: 'Controls / Risk Score',
    metricType: 'integer',
    advanceLabel: 'Advance Control',
    resolveLabel: 'Mark Certified',
  },
  {
    match: /(pillar|okr|objective|strategic|initiative|goal|charter|roadmap|review)/i,
    codeLabel: 'Objective / Pillar Ref',
    ownerLabel: 'Executive Owner',
    metricLabel: 'Target Score (%)',
    metricType: 'integer',
    advanceLabel: 'Advance Stage',
    resolveLabel: 'Mark Ratified',
  },
  {
    match: /(agent|model|prompt|eval|run|inference)/i,
    codeLabel: 'Agent / Model Spec Ref',
    ownerLabel: 'AI Operator',
    metricLabel: 'Eval Score (%)',
    metricType: 'integer',
    advanceLabel: 'Advance Gate',
    resolveLabel: 'Promote Live',
  },
  {
    match: /(build|pipeline|artifact|deploy|release|artifact|module)/i,
    codeLabel: 'Artifact / Pipeline Ref',
    ownerLabel: 'Lead Engineer',
    metricLabel: 'Checks Passed',
    metricType: 'integer',
    advanceLabel: 'Promote Stage',
    resolveLabel: 'Mark Shipped',
  },
];

/** The fallback for a world whose entities name nothing the rules know. */
const GENERIC_VOCABULARY = {
  codeLabel: 'Record Ref',
  ownerLabel: 'Accountable Owner',
  metricLabel: 'Target Score (%)',
  metricType: 'integer' as const,
  advanceLabel: 'Advance Stage',
  resolveLabel: 'Mark Resolved',
};

/**
 * The people a record is assigned to when nobody is named.
 *
 * They are the operators of the workspace, so a seeded record belongs to
 * somebody who can act on it.
 */
const WORKSPACE_OWNERS = ['Mina K.', 'Taro N.', 'Hiroshi K.', 'Rina V.', 'Kade R.'] as const;

/** The measures a record can hold when the world does not name its own. */
const GENERIC_METRIC_SAMPLES = [94, 82, 100] as const;

/**
 * The stages a record moves through.
 *
 * A world that follows one workflow has the four stages of that workflow. A
 * world that follows more has one stage per workflow, so the stages of the
 * record name the work it came from.
 */
function deriveStages(
  workflowCodes: readonly string[],
  discipline: string,
  primaryEntity: string
): readonly SelectionOption[] {
  if (workflowCodes.length === 0) {
    return [
      { value: 'Draft', label: 'Draft' },
      { value: 'In Progress', label: 'In Progress' },
      { value: 'Verified', label: 'Verified' },
      { value: 'Closed', label: 'Closed' },
    ];
  }

  const base: readonly (readonly [string, string])[] = [
    ['Draft', 'Draft'],
    ['In Progress', 'In Progress'],
    ['Verified', 'Verified'],
    ['Closed', 'Closed'],
  ];

  // The first workflow carries the whole cycle; the others add a stage of
  // their own, so a record that belongs to two workflows shows which.
  const stages: SelectionOption[] = base.map(([value, label]) => ({ value, label }));
  for (const code of workflowCodes.slice(1)) {
    stages.splice(stages.length - 1, 0, {
      value: `WF-${code}`,
      label: `WF-${code} · ${discipline}`,
    });
  }
  return stages;
}

/**
 * Derives the schema of one expansion world from what the world is.
 *
 * The world knows its entities, its workflows and its exclusions. Those are
 * what the schema is built from, so a world that owns a different set of
 * records gets a different table and a different screen.
 */
export function deriveExpansionWorldSchema(
  sub: BellumExpansionWorldMeta,
  safeToken: string
): ExpansionWorldSchema {
  const entities = sub.ownedEntities.length > 0 ? sub.ownedEntities : [sub.category];
  const primaryEntity = entities[0];
  const secondaryEntity = entities[1] ?? sub.enterpriseDiscipline;

  // The vocabulary comes from the entities the world owns, so the labels
  // follow the domain rather than the archetype the parent world happens to
  // be in.
  const vocabulary =
    entities
      .map((entity) => ENTITY_ROLE_HINTS.find((hint) => hint.match.test(entity)))
      .find((hint): hint is (typeof ENTITY_ROLE_HINTS)[number] => hint !== undefined) ??
    GENERIC_VOCABULARY;

  const stages = deriveStages(sub.workflowCodes, sub.enterpriseDiscipline, primaryEntity);
  const metricSamples = GENERIC_METRIC_SAMPLES;

  return {
    primaryEntity,
    secondaryEntity,
    entities,
    stages,
    workflowCodes: sub.workflowCodes,
    explicitExclusions: sub.explicitExclusions,
    codeLabel: vocabulary.codeLabel,
    ownerLabel: vocabulary.ownerLabel,
    metricLabel: vocabulary.metricLabel,
    metricType: vocabulary.metricType,
    advanceLabel: vocabulary.advanceLabel,
    resolveLabel: vocabulary.resolveLabel,
    defaultOwners: WORKSPACE_OWNERS,
    metricSamples,
    ledgerViewId: `bellum-${safeToken}-ledger`,
    ledgerWingId: 'ledger',
  };
}

/**
 * The model of one expansion world.
 *
 * The columns are named after the entities the world owns, so the record of
 * a world that owns a StrategicPillar carries that pillar rather than a
 * generic title.
 */
export function deriveExpansionWorldModel(
  sub: BellumExpansionWorldMeta,
  schema: ExpansionWorldSchema,
  safeToken: string
): ModelDefinition {
  const modelName = `bellum.${safeToken}`;
  const tableName = `bellum_${safeToken}`;
  const linkedTarget = sub.neighborSlugs[0] ?? sub.parentWorldSlug;

  const entityFields: Record<string, FieldDefinition> = {};
  // Every entity the world owns beyond the first two becomes a field of its
  // own, so the record names what it is about rather than only its title.
  for (const [index, entity] of schema.entities.slice(2).entries()) {
    const key = `entity_${index + 1}`;
    entityFields[key] = fields.char(entity, {
      placeholder: `Name the ${entity} this record is about…`,
    });
  }

  const actions: ModelActionDefinition[] = [
    {
      name: 'advance_stage',
      label: schema.advanceLabel,
      variant: 'acid',
      emitsNexusEvent: true,
    },
    {
      name: 'mark_resolved',
      label: schema.resolveLabel,
      variant: 'primary',
      emitsNexusEvent: true,
    },
  ];

  return {
    name: modelName,
    tableName,
    label: schema.primaryEntity,
    pluralLabel: `${sub.name} ${schema.primaryEntity}s`,
    workspaceScoped: true,
    recName: 'title',
    fields: {
      ref_code: fields.char(schema.codeLabel, {
        required: true,
        default: `W${sub.number}-NEW`,
        placeholder: `e.g. W${sub.number}-04`,
      }),
      title: fields.char(schema.primaryEntity, {
        required: true,
        placeholder: `Enter ${schema.primaryEntity} or ${schema.secondaryEntity}…`,
      }),
      owner: fields.char(schema.ownerLabel, {
        default: schema.defaultOwners[0],
      }),
      metric:
        schema.metricType === 'currency'
          ? fields.currency(schema.metricLabel, { default: '$12,500' })
          : fields.integer(schema.metricLabel, { default: 100 }),
      stage: fields.selection('Stage', schema.stages),
      linked_world: fields.worldRef('Linked World', { default: linkedTarget }),
      // The boundaries the world declares are part of the record, so the
      // thing that is not the responsibility of this world travels with it.
      exclusions: fields.text('Explicit Exclusions', {
        placeholder: `Work this world leaves to its neighbours: ${schema.explicitExclusions[0] ?? 'none'}…`,
      }),
      ...entityFields,
      notes: fields.text('Operational Notes', {
        placeholder: `Context for ${sub.enterpriseDiscipline} handoff or audit trail…`,
      }),
    },
    actions,
  };
}

/**
 * The views of one expansion world.
 *
 * The world keeps its records in a list, and it publishes the boundaries it
 * works under next to them. A world that follows more than one workflow also
 * gets a board per workflow, because the stages of a record that belongs to
 * two workflows are not the same as the stages of one that belongs to a
 * single workflow.
 */
export function deriveExpansionWorldViews(
  sub: BellumExpansionWorldMeta,
  schema: ExpansionWorldSchema,
  modelName: string
): readonly ViewSpec[] {
  const views: ViewSpec[] = [
    {
      id: schema.ledgerViewId,
      wingId: schema.ledgerWingId,
      title: `${schema.primaryEntity} Ledger`,
      subtitle: sub.description,
      type: 'list',
      model: modelName,
      columns: [
        'ref_code',
        'title',
        'owner',
        'metric',
        'stage',
        'linked_world',
        ...schema.entities.slice(2).map((_, index) => `entity_${index + 1}`),
      ],
      groupByField: 'stage',
      rowActions: ['advance_stage', 'mark_resolved'],
      allowCreate: true,
      allowEdit: true,
      allowDelete: true,
    },
  ];

  // A world that follows more than one workflow gets a board per workflow, so
  // the work of each workflow is visible on its own.
  for (const code of schema.workflowCodes) {
    views.push({
      id: `bellum-${code.toLowerCase()}-board`,
      wingId: `wf-${code.toLowerCase()}`,
      title: `Workflow ${code} Board`,
      subtitle: `Records that move through workflow ${code} of ${sub.name}.`,
      type: 'list',
      model: modelName,
      columns: ['ref_code', 'title', 'owner', 'stage'],
      groupByField: 'stage',
      rowActions: ['advance_stage', 'mark_resolved'],
      allowCreate: false,
      allowEdit: true,
      allowDelete: false,
    });
  }

  return views;
}
