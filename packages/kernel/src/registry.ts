import { isValid99WorldSlug } from './bellumRegistry.ts';
import type {
  AddonDefinition,
  FieldDefinition,
  ModelActionDefinition,
  ModelDefinition,
  PluginManifestSummary,
  PluginSlotPlacement,
  PluginSlotSpec,
} from './types.ts';

const SAFE_IDENTIFIER_RE = /^[a-z][a-z0-9_]*$/;

export function assertSafeIdentifier(value: string, kind: string): string {
  if (!SAFE_IDENTIFIER_RE.test(value)) {
    throw new Error(`Unsafe ${kind} identifier: ${value}`);
  }
  return value;
}

/**
 * Compares two names by their code points.
 *
 * The order of a name must not depend on the machine that sorts it.
 * `localeCompare` sorts by the collation of the machine, and the collation
 * of a machine is not the same everywhere — so a contract written on one
 * machine could hold a different order than the same contract written on
 * another one.
 */
export function compareNames(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * A copy of a field definition that shares nothing with the original.
 *
 * The options of a selection are copied too, so a caller cannot change
 * the choices of a field by holding on to the array it was given.
 */
function cloneFieldDefinition(def: FieldDefinition): FieldDefinition {
  return {
    ...def,
    ...(def.options ? { options: def.options.map((option) => ({ ...option })) } : {}),
  };
}

/**
 * A copy of a model that shares nothing with the original.
 *
 * The fields and the actions are copied, so a caller that adds a column to
 * the model it was given does not add it to the registry as well.
 */
function cloneModel(model: ModelDefinition): ModelDefinition {
  const fields: Record<string, FieldDefinition> = {};
  for (const [name, def] of Object.entries(model.fields ?? {})) {
    fields[name] = cloneFieldDefinition(def);
  }
  const clone: ModelDefinition = { ...model, fields };
  if (model.actions) {
    clone.actions = model.actions.map((action) => ({ ...action }));
  }
  return clone;
}

export class AddonKernelRegistry {
  private addons = new Map<string, AddonDefinition>();
  private worldAddonIndex = new Map<string, string>();
  private modelWorldIndex = new Map<string, string>();
  /**
   * Who owns each model name, and who owns each world slug.
   *
   * A name that is already owned is refused when the second add-on is
   * registered. It used to be overwritten — so the second add-on won,
   * silently, and which one won depended on the order the add-ons were
   * registered in.
   */
  private modelOwners = new Map<string, string>();
  private worldOwners = new Map<string, string>();
  private resolvedModelsCache: Map<string, ModelDefinition> | null = null;

  public registerAddon(addon: AddonDefinition, opts?: { replace?: boolean }): this {
    if (this.addons.has(addon.id) && !opts?.replace) {
      throw new Error(`Duplicate Add-On registration: ${addon.id}`);
    }
    // The names are checked before anything is changed, so a refused
    // add-on leaves the registry as it was.
    this.assertNamesAreFree(addon);
    if (this.addons.has(addon.id)) {
      this.unregisterAddon(addon.id);
    }
    this.addons.set(addon.id, addon);
    this.rebuildIndexes();
    return this;
  }

  /**
   * Refuses an add-on that takes a model name or a world slug that is
   * already taken.
   *
   * The second add-on used to win silently: the model of the first one
   * was replaced by the model of the second one, and the world of a slug
   * was the world of the add-on that was registered last. So the same
   * add-ons produced a different workspace depending on the order they
   * were registered in, and nothing said so.
   *
   * A world that is claimed by two add-ons is refused for the same
   * reason: the access policy of a world is read from the add-on that
   * owns it, so a slug that two add-ons claim has two owners.
   */
  private assertNamesAreFree(addon: AddonDefinition): void {
    if (addon.worldSlug) {
      const owner = this.worldOwners.get(addon.worldSlug);
      if (owner && owner !== addon.id) {
        throw new Error(
          `Duplicate World slug "${addon.worldSlug}": Add-On "${addon.id}" claims it, but Add-On "${owner}" already claims it.`
        );
      }
    }

    const declaredHere = new Set<string>();
    for (const model of addon.models ?? []) {
      if (declaredHere.has(model.name)) {
        throw new Error(
          `Duplicate model "${model.name}": Add-On "${addon.id}" declares it twice.`
        );
      }
      declaredHere.add(model.name);

      const owner = this.modelOwners.get(model.name);
      if (owner && owner !== addon.id) {
        throw new Error(
          `Duplicate model "${model.name}": Add-On "${addon.id}" declares it, but Add-On "${owner}" already declares it.`
        );
      }
    }
  }

  public hasAddon(id: string): boolean {
    return this.addons.has(id);
  }

  public unregisterAddon(id: string): boolean {
    const removed = this.addons.delete(id);
    if (removed) {
      this.rebuildIndexes();
    }
    return removed;
  }

  private rebuildIndexes(): void {
    this.worldAddonIndex.clear();
    this.modelWorldIndex.clear();
    this.worldOwners.clear();
    this.modelOwners.clear();
    for (const addon of this.addons.values()) {
      if (addon.worldSlug) {
        this.worldAddonIndex.set(addon.worldSlug, addon.id);
        this.worldOwners.set(addon.worldSlug, addon.id);
        for (const m of addon.models ?? []) {
          this.modelWorldIndex.set(m.name, addon.worldSlug);
          this.modelOwners.set(m.name, addon.id);
        }
      } else {
        // A model of an add-on that belongs to no world still owns its
        // name — so a second add-on cannot declare the same one.
        for (const m of addon.models ?? []) {
          this.modelOwners.set(m.name, addon.id);
        }
      }
    }
    this.resolvedModelsCache = null;
  }

  public listAddons(): AddonDefinition[] {
    return Array.from(this.addons.values());
  }

  public getAddon(id: string): AddonDefinition | undefined {
    return this.addons.get(id);
  }

  public getAddonByWorldSlug(slug: string): AddonDefinition | undefined {
    const id = this.worldAddonIndex.get(slug);
    return id ? this.addons.get(id) : undefined;
  }

  public getWorldSlugForModel(modelName: string): string | undefined {
    return this.modelWorldIndex.get(modelName);
  }

  /** Returns all declarative UI slots targeting a given World slug, sorted by `order` */
  public getSlotsForWorld(
    worldSlug: string,
    placement?: PluginSlotPlacement
  ): PluginSlotSpec[] {
    const matched: Array<{ slot: PluginSlotSpec; index: number }> = [];
    let index = 0;

    for (const addon of this.addons.values()) {
      for (const slot of addon.slots ?? []) {
        const targetWorld = slot.worldSlug ?? addon.worldSlug;
        if (targetWorld !== worldSlug) {
          continue;
        }
        if (placement && slot.placement !== placement) {
          continue;
        }
        matched.push({
          slot: { ...slot, worldSlug: targetWorld },
          index: index++,
        });
      }
    }

    matched.sort((a, b) => {
      const orderDiff = (a.slot.order ?? 100) - (b.slot.order ?? 100);
      return orderDiff !== 0 ? orderDiff : a.index - b.index;
    });

    return matched.map((entry) => entry.slot);
  }

  /** Summarizes registered plugin manifests, slots, and backend hook declarations */
  public listPluginManifestSummaries(): PluginManifestSummary[] {
    return Array.from(this.addons.values()).map((addon) => ({
      id: addon.id,
      name: addon.name,
      version: addon.version,
      worldSlug: addon.worldSlug,
      depends: [...addon.depends],
      slots: (addon.slots ?? []).map((slot) => ({
        ...slot,
        worldSlug: slot.worldSlug ?? addon.worldSlug,
      })),
      hooks: addon.hooks,
    }));
  }

  /** Topological dependency check ensuring every declared `depends` exists */
  public verifyDependencies(): string[] {
    const missing: string[] = [];
    for (const addon of this.addons.values()) {
      for (const dep of addon.depends) {
        if (!this.addons.has(dep)) {
          missing.push(`${addon.id} depends on missing add-on "${dep}"`);
        }
      }
    }
    return missing;
  }

  /**
   * Resolves all base models + applies Odoo-style `_inherit` extensions across
   * every registered Add-On in deterministic order.
   *
   * The map it returns is a copy of the cache, so a caller cannot change
   * the registry by holding on to the model it was given.
   */
  public resolveModels(): Map<string, ModelDefinition> {
    const resolved = this.resolveModelsInternal();
    const copy = new Map<string, ModelDefinition>();
    for (const [name, model] of resolved) {
      copy.set(name, cloneModel(model));
    }
    return copy;
  }

  /**
   * The resolved models, held by the registry.
   *
   * The map that is kept is never handed out — the public boundary copies
   * it — so a caller that adds a column to the model it was given does
   * not add it to the registry. It used to: the map was returned as it
   * was kept, and the fields of a model were copied shallowly, so the
   * column stayed in the cache and every later read of the model saw it.
   */
  private resolveModelsInternal(): Map<string, ModelDefinition> {
    if (this.resolvedModelsCache) {
      return this.resolvedModelsCache;
    }

    const map = new Map<string, ModelDefinition>();

    for (const addon of this.addons.values()) {
      for (const model of addon.models ?? []) {
        assertSafeIdentifier(model.tableName, 'table');
        for (const col of Object.keys(model.fields)) {
          assertSafeIdentifier(col, 'column');
        }
        map.set(model.name, cloneModel(model));
      }
    }

    // The extensions are applied in the order of the identifier of the
    // add-on, not in the order they were registered.
    //
    // They used to be applied in the order of the registration, so two
    // add-ons that extend the same model produced a different contract
    // depending on which was registered first — and the contract is what
    // the Rust core server reads its schema from. Registering an add-on
    // again moved it to the end, which changed the contract with it.
    const addonsInOrder = Array.from(this.addons.values()).sort((a, b) =>
      compareNames(a.id, b.id)
    );

    for (const addon of addonsInOrder) {
      for (const ext of addon.extensions ?? []) {
        const target = map.get(ext.inherit);
        if (!target) {
          throw new Error(`Add-On "${addon.id}" cannot extend unknown model "${ext.inherit}"`);
        }
        if (ext.fields) {
          for (const [col, def] of Object.entries(ext.fields)) {
            assertSafeIdentifier(col, 'column');
            // A field that is already there keeps its type.
            //
            // An extension used to change it silently, while the column
            // in the database kept the old type — so the record was read
            // as the new type and written as the old one, and the two
            // never agreed.
            const existing = target.fields[col];
            if (existing && existing.type !== def.type) {
              throw new Error(
                `Add-On "${addon.id}" changes the type of "${ext.inherit}.${col}" from "${existing.type}" to "${def.type}".`
              );
            }
            // A field that is already there keeps its label.
            //
            // The label used to be the label of whichever add-on touched
            // the column last, so the same workspace showed two different
            // labels for the same column depending on the order the
            // add-ons were registered in.
            if (existing && existing.label !== def.label) {
              throw new Error(
                `Add-On "${addon.id}" changes the label of "${ext.inherit}.${col}" from "${existing.label}" to "${def.label}".`
              );
            }
            target.fields[col] = cloneFieldDefinition(def);
          }
        }
        if (ext.actions?.length) {
          const existingActions = new Map(
            (target.actions ?? []).map((a) => [a.name, a] as const)
          );
          const merged: ModelActionDefinition[] = [...(target.actions ?? [])];
          for (const act of ext.actions) {
            const existing = existingActions.get(act.name);
            if (existing) {
              // An action that is already there keeps its label.
              //
              // The extension used to be dropped silently, so the label
              // of the action the workspace showed was the label of the
              // add-on that was registered first — and which one that
              // was depended on the order the add-ons were registered
              // in.
              if (existing.label !== act.label) {
                throw new Error(
                  `Add-On "${addon.id}" changes the label of the action "${ext.inherit}.${act.name}" from "${existing.label}" to "${act.label}".`
                );
              }
              continue;
            }
            existingActions.set(act.name, act);
            merged.push({ ...act });
          }
          target.actions = merged;
        }
      }
    }

    // The models are held in the order of their name, so the order does
    // not depend on the order the add-ons were registered in.
    //
    // They used to be held in the order the add-ons were registered in,
    // so the same add-ons produced a different contract depending on the
    // order they were registered in — and the contract is what the Rust
    // core server reads its schema from.
    const ordered = new Map<string, ModelDefinition>();
    for (const name of Array.from(map.keys()).sort(compareNames)) {
      ordered.set(name, map.get(name)!);
    }

    this.resolvedModelsCache = ordered;
    return ordered;
  }

  public getModel(name: string): ModelDefinition | undefined {
    const model = this.resolveModelsInternal().get(name);
    return model ? cloneModel(model) : undefined;
  }

  public listModels(): ModelDefinition[] {
    return Array.from(this.resolveModelsInternal().values(), (model) => cloneModel(model));
  }

  /** Validates and normalizes create/write field values against declarative FieldDefinitions */
  public validatePayload(
    model: ModelDefinition,
    raw: Record<string, unknown>,
    mode: 'create' | 'write'
  ): Record<string, string | number | boolean> {
    const clean: Record<string, string | number | boolean> = {};

    for (const [fieldName, def] of Object.entries(model.fields)) {
      const provided = raw[fieldName];

      if (provided === undefined || provided === null || provided === '') {
        if (mode === 'create') {
          if (def.default !== undefined) {
            clean[fieldName] = def.default;
          } else if (def.required) {
            throw new Error(`Field "${def.label}" (${fieldName}) is required.`);
          } else {
            clean[fieldName] = defaultZeroValue(def);
          }
        }
        continue;
      }

      clean[fieldName] = coerceFieldValue(fieldName, def, provided);
    }

    return clean;
  }
}

function defaultZeroValue(def: FieldDefinition): string | number | boolean {
  switch (def.type) {
    case 'integer':
      return 0;
    case 'boolean':
      return false;
    default:
      return '';
  }
}

/**
 * Brings a value to the type the field declares.
 *
 * It is used when a record is written, and it is used when a record is
 * looked for, because a filter of "true" has to find a boolean that is
 * stored as one.
 */
export function coerceFieldValue(
  fieldName: string,
  def: FieldDefinition,
  value: unknown
): string | number | boolean {
  switch (def.type) {
    case 'char':
    case 'text':
    case 'currency': {
      const text = String(value).trim();
      if (def.required && !text) {
        throw new Error(`Field "${def.label}" (${fieldName}) cannot be empty.`);
      }
      return text;
    }
    case 'integer': {
      const num = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(num) || !Number.isInteger(num)) {
        throw new Error(`Field "${def.label}" (${fieldName}) must be a valid integer.`);
      }
      if (num < -1_000_000 || num > 1_000_000_000) {
        throw new Error(`Field "${def.label}" (${fieldName}) is out of allowed bounds.`);
      }
      return num;
    }
    case 'boolean': {
      if (typeof value === 'boolean') return value;
      if (value === 1 || value === '1' || value === 'true') return true;
      if (value === 0 || value === '0' || value === 'false') return false;
      throw new Error(`Field "${def.label}" (${fieldName}) must be a boolean.`);
    }
    case 'selection': {
      const str = String(value).trim();
      const allowed = (def.options ?? []).map((o) => o.value);
      if (allowed.length > 0 && !allowed.includes(str)) {
        throw new Error(
          `Invalid value "${str}" for "${def.label}". Expected one of: ${allowed.join(', ')}`
        );
      }
      return str;
    }
    case 'world_ref': {
      const slug = String(value).trim();
      if (!isValid99WorldSlug(slug)) {
        throw new Error(`Invalid World slug "${slug}" for "${def.label}".`);
      }
      return slug;
    }
  }
}
