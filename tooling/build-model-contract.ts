import fs from 'node:fs';
import path from 'node:path';
import { createCraftKernel } from '../packages/addons/src/index.ts';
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
  actions: ModelContractAction[];
  orderBy?: string;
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
 */
export function buildModelsContract(): ModelsContractDocument {
  const kernel = createCraftKernel();
  const models = kernel.resolveModels();

  const entries: ModelContractEntry[] = [];
  for (const [name, model] of models) {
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
      actions: (model.actions ?? []).map((action) => ({
        name: action.name,
        label: action.label,
        ...(action.variant ? { variant: action.variant } : {}),
        ...(action.emitsNexusEvent !== undefined
          ? { emitsNexusEvent: action.emitsNexusEvent }
          : {}),
      })),
      ...(model.orderBy ? { orderBy: model.orderBy } : {}),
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
  const count = writeModelsContract();
  console.log(`[craft:contracts] Wrote ${count} models to contracts/models.json.`);
}
