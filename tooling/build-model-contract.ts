import fs from 'node:fs';
import path from 'node:path';
import { createCraftKernel } from '../packages/addons/src/index.ts';
import { compareNames, type AddonKernelRegistry } from '../packages/kernel/src/registry.ts';
import type { ModelDefinition } from '../packages/kernel/src/types.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const CONTRACTS_DIR = path.join(ROOT, 'contracts');

/**
 * The models of the workspace, as a contract.
 *
 * The models were written down in the add-on packages, which are TypeScript,
 * so a server that is written in another language could not read them. The
 * contract holds the models after they are resolved, with every extension
 * merged in, so both sides read exactly the same schema.
 *
 * The result is written in the order the registry resolves them, so the file
 * is the same every time it is generated.
 */
export interface ModelContractField {
  type: string;
  label: string;
  required?: boolean;
  default?: string | number | boolean;
  options?: Array<{ value: string; label: string }>;
  placeholder?: string;
  readonly?: boolean;
  searchable?: boolean;
  align?: 'left' | 'right';
}

export interface ModelContractAction {
  name: string;
  label: string;
  variant?: string;
  emitsNexusEvent?: boolean;
}

export interface ModelContractEntry {
  name: string;
  tableName: string;
  label: string;
  pluralLabel: string;
  workspaceScoped: boolean;
  recName: string;
  fields: Record<string, ModelContractField>;
  /**
   * The fields in the order they are declared.
   *
   * The map of the fields cannot hold the order on its own, and the order
   * matters: the stage of a record is the first field that declares more
   * than one value, so a server that reads the fields in the alphabetical
   * order acts on a different field than the server that reads them in the
   * order they are declared.
   */
  fieldOrder?: string[];
  actions: ModelContractAction[];
  orderBy?: string;
  /**
   * The world the model belongs to.
   *
   * The data plane reads the world of a model from the add-on that owns it,
   * and applies the access policy of that world when the records are read.
   * The contract carries the world too, so a server written in another
   * language can apply the same policy instead of serving a world it may
   * not.
   */
  worldSlug?: string;
}

export interface ModelsContractDocument {
  version: string;
  description: string;
  models: ModelContractEntry[];
}

/**
 * Builds the contract of the models from the live registry.
 *
 * The registry is the one the workspace itself uses, so the contract cannot
 * drift from what the workspace actually keeps.
 *
 * The models are written in the order of their name, so the file does not
 * depend on the order the add-ons were registered in. The registry resolves
 * them in that order too — but the contract does not rely on it: the file
 * is sorted here as well, so the contract is the same whatever the
 * registry hands over.
 *
 * The registry can be handed over, so the check of that rule can be made
 * against a registry that hands its models over in the wrong order.
 */
export function buildModelsContract(
  kernel: AddonKernelRegistry = createCraftKernel()
): ModelsContractDocument {
  const models = kernel.resolveModels();

  const entries: ModelContractEntry[] = [];
  for (const name of Array.from(models.keys()).sort(compareNames)) {
    const model = models.get(name)!;
    entries.push({
      name: model.name ?? name,
      tableName: model.tableName,
      label: model.label,
      pluralLabel: model.pluralLabel,
      workspaceScoped: model.workspaceScoped,
      recName: model.recName,
      fields: Object.fromEntries(
        Object.entries(model.fields).map(([field, def]) => [
          field,
          {
            type: def.type,
            label: def.label,
            ...(def.required !== undefined ? { required: def.required } : {}),
            ...(def.default !== undefined ? { default: def.default } : {}),
            ...(def.options ? { options: def.options.map((o) => ({ ...o })) } : {}),
            ...(def.placeholder !== undefined ? { placeholder: def.placeholder } : {}),
            ...(def.readonly !== undefined ? { readonly: def.readonly } : {}),
            ...(def.searchable !== undefined ? { searchable: def.searchable } : {}),
            ...(def.align !== undefined ? { align: def.align } : {}),
          },
        ])
      ),
      // The order the fields are declared in, so a server that reads the
      // fields in the alphabetical order does not act on a different field
      // than the server that reads them as they are declared.
      fieldOrder: Object.keys(model.fields),
      actions: (model.actions ?? []).map((action) => ({
        name: action.name,
        label: action.label,
        ...(action.variant ? { variant: action.variant } : {}),
        ...(action.emitsNexusEvent !== undefined
          ? { emitsNexusEvent: action.emitsNexusEvent }
          : {}),
      })),
      ...(model.orderBy ? { orderBy: model.orderBy } : {}),
      // The world the model belongs to, the way the data plane reads it
      // from the add-on that owns it.
      ...(kernel.getWorldSlugForModel(model.name ?? name)
        ? { worldSlug: kernel.getWorldSlugForModel(model.name ?? name) }
        : {}),
    });
  }

  return {
    version: '4.2.0',
    description:
      'The models of the workspace, after every add-on extension has been merged in. Both the TypeScript data plane and the Rust core server read their schema from here, so the two cannot disagree about what a table holds.',
    models: entries,
  };
}

/**
 * The add-ons of the workspace, as a contract.
 *
 * The add-ons carry the worlds they belong to and the add-ons they depend
 * on. Their models live in the contract of the models, so the two together
 * describe the workspace the way a server that reads neither would not.
 */
export interface AddonContractEntry {
  id: string;
  name: string;
  version: string;
  worldSlug?: string;
  continent?: string;
  depends: string[];
  layoutPreset: string;
  showWorldQueue?: boolean;
  modelCount: number;
  viewCount: number;
  /**
   * The records the add-on starts the workspace with.
   *
   * The seeds used to live in the add-on packages, which are TypeScript,
   * so a server written in another language could not write them and its
   * lists came back empty. The contract carries them too, so the core
   * server starts with the same records the data plane writes.
   */
  seeds?: AddonContractSeedBatch[];
}

/**
 * One batch of records a model starts with.
 */
export interface AddonContractSeedBatch {
  model: string;
  workspaceId: string;
  records: Array<Record<string, string | number | boolean>>;
}

export interface AddonsContractDocument {
  version: string;
  description: string;
  addons: AddonContractEntry[];
}

/**
 * Builds the contract of the add-ons from the live registry.
 */
export function buildAddonsContract(): AddonsContractDocument {
  const kernel = createCraftKernel();
  const addons: AddonContractEntry[] = [];

  for (const addon of kernel.listAddons()) {
    addons.push({
      id: addon.id,
      name: addon.name,
      version: addon.version,
      ...(addon.worldSlug ? { worldSlug: addon.worldSlug } : {}),
      ...(addon.continent ? { continent: addon.continent } : {}),
      depends: [...addon.depends],
      layoutPreset: addon.layoutPreset,
      ...(addon.showWorldQueue !== undefined ? { showWorldQueue: addon.showWorldQueue } : {}),
      modelCount: addon.models?.length ?? 0,
      viewCount: addon.views?.length ?? 0,
      ...(addon.seeds?.length
        ? {
            seeds: addon.seeds.map((batch) => ({
              model: batch.model,
              workspaceId: batch.workspaceId,
              records: batch.records.map((record) => ({ ...record })),
            })),
          }
        : {}),
    });
  }

  return {
    version: '4.2.0',
    description:
      'The add-ons of the workspace, and the worlds they belong to. Their models live in the contract of the models, so the two together describe what the workspace keeps.',
    addons,
  };
}

/**
 * Writes the contract of the models.
 *
 * The file is written in a fixed order, so regenerating it changes nothing
 * when nothing was changed.
 */
export function writeModelsContract(): number {
  fs.mkdirSync(CONTRACTS_DIR, { recursive: true });
  const document = buildModelsContract();
  const filePath = path.join(CONTRACTS_DIR, 'models.json');
  fs.writeFileSync(filePath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
  return document.models.length;
}

/**
 * Writes the contract of the add-ons.
 */
export function writeAddonsContract(): number {
  fs.mkdirSync(CONTRACTS_DIR, { recursive: true });
  const document = buildAddonsContract();
  const filePath = path.join(CONTRACTS_DIR, 'addons.json');
  fs.writeFileSync(filePath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
  return document.addons.length;
}

/**
 * The model of a name, as the contract records it.
 *
 * The tests read the contract rather than the registry, so a change in the
 * contract is a change the tests can see.
 */
export function readModelContract(): ModelsContractDocument {
  const filePath = path.join(CONTRACTS_DIR, 'models.json');
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as ModelsContractDocument;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const models = writeModelsContract();
  const addons = writeAddonsContract();
  console.log(
    `[craft:contracts] Wrote ${models} models and ${addons} add-ons to the contracts.`
  );
}
