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

export class AddonKernelRegistry {
  private addons = new Map<string, AddonDefinition>();
  private worldAddonIndex = new Map<string, string>();
  private modelWorldIndex = new Map<string, string>();
  private resolvedModelsCache: Map<string, ModelDefinition> | null = null;

  public registerAddon(addon: AddonDefinition, opts?: { replace?: boolean }): this {
    if (this.addons.has(addon.id)) {
      if (!opts?.replace) {
        throw new Error(`Duplicate Add-On registration: ${addon.id}`);
      }
      this.unregisterAddon(addon.id);
    }
    this.addons.set(addon.id, addon);
    this.rebuildIndexes();
    return this;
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
    for (const addon of this.addons.values()) {
      if (addon.worldSlug) {
        this.worldAddonIndex.set(addon.worldSlug, addon.id);
        for (const m of addon.models ?? []) {
          this.modelWorldIndex.set(m.name, addon.worldSlug);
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
   */
  public resolveModels(): Map<string, ModelDefinition> {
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
        map.set(model.name, {
          ...model,
          fields: { ...model.fields },
          actions: [...(model.actions ?? [])],
        });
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
      a.id.localeCompare(b.id)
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
            target.fields[col] = def;
          }
        }
        if (ext.actions?.length) {
          const existingNames = new Set((target.actions ?? []).map((a) => a.name));
          const merged: ModelActionDefinition[] = [...(target.actions ?? [])];
          for (const act of ext.actions) {
            if (!existingNames.has(act.name)) {
              merged.push(act);
            }
          }
          target.actions = merged;
        }
      }
    }

    this.resolvedModelsCache = map;
    return map;
  }

  public getModel(name: string): ModelDefinition | undefined {
    return this.resolveModels().get(name);
  }

  public listModels(): ModelDefinition[] {
    return Array.from(this.resolveModels().values());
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
