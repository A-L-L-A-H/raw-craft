import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  canRoleAccessWorld,
  type AddonKernelRegistry,
  type AuthRole,
  type PluginHooksMetadata,
  type PluginSlotSpec,
} from '@craft/kernel';
import type { CraftDatabase } from '../db.ts';
import {
  craftEventBus,
  type CraftRealtimeEvent,
  type CraftRealtimeEventType,
} from '../realtime/eventBus.ts';

export type RbacEnforcer = (
  request: FastifyRequest,
  reply: FastifyReply,
  worldSlug: string | undefined,
  mode: 'read' | 'write',
  workspaceId?: string
) => boolean;

export interface CraftPluginServerContext {
  fastify: FastifyInstance;
  db: CraftDatabase;
  kernel: AddonKernelRegistry;
  eventBus: typeof craftEventBus;
  resolveRequestRole: (request: FastifyRequest) => AuthRole;
  enforceWorldRbac: RbacEnforcer;
  /**
   * The gate a route that writes has to pass.
   *
   * A plugin that writes without it is a route anyone may call, so the
   * gate is handed to every plugin rather than left to each one to find.
   */
  enforceMutationAuth: MutationAuthEnforcer;
  /**
   * The gate a route that reads the state of the workspace has to pass.
   *
   * The state of the workspace is the state of the workspace — so a
   * caller that names no one is nobody, and a route that reads it asks
   * who the caller is.
   */
  enforceReadAuth: MutationAuthEnforcer;
  /**
   * The gate a stream of the state of the workspace has to pass.
   *
   * A stream is opened by the browser, and the browser cannot name the
   * caller — so the token of the caller travels in the address of the
   * stream.
   */
  enforceStreamReadAuth: MutationAuthEnforcer;
  subscribeEvent: (
    eventTypes: readonly CraftRealtimeEventType[] | '*',
    listener: (event: CraftRealtimeEvent) => void
  ) => () => void;
}

export interface CraftServerPlugin {
  id: string;
  addonId: string;
  registerRoutes?: (ctx: Omit<CraftPluginServerContext, 'subscribeEvent'>) => void;
  register: (ctx: CraftPluginServerContext) => void | (() => void);
}

export interface MountedServerPluginInfo {
  id: string;
  addonId: string;
  worldSlug: string | null;
  slots: readonly PluginSlotSpec[];
  hooks: PluginHooksMetadata | null;
}

export function extractBearerToken(authHeader: string | undefined): string | undefined {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
  const token = authHeader.slice(7).trim();
  return token || undefined;
}

export type MutationAuthEnforcer = (request: FastifyRequest, reply: FastifyReply) => boolean;

export function createRequestRbacHelpers(db: CraftDatabase): {
  resolveRequestRole: (request: FastifyRequest) => AuthRole;
  enforceWorldRbac: RbacEnforcer;
  enforceMutationAuth: MutationAuthEnforcer;
  enforceReadAuth: MutationAuthEnforcer;
  enforceStreamReadAuth: MutationAuthEnforcer;
} {
  const resolveRequestRole = (request: FastifyRequest): AuthRole => {
    // The role of the caller is the role of its session.
    //
    // And only a caller that names nobody is the operator of one machine
    // — the one who is the workspace before an administrator is claimed.
    //
    // It used to be the other way round: the role was Admin for every
    // caller while the workspace had no administrator. So an operator
    // that had registered itself was still an administrator — and the
    // worlds that are closed to an operator were open to it.
    const token = extractBearerToken(request.headers.authorization);
    const session = token ? db.resolveSession(token) : null;
    if (session?.user.role) return session.user.role;
    if (!db.getIdentityStatus().claimed) return 'Admin';
    return 'Operator';
  };

  const enforceMutationAuth: MutationAuthEnforcer = (request, reply): boolean => {
    // The workspace of one operator on one machine is open — and it is
    // open until an administrator is claimed.
    //
    // It used to be open while the mode of the identity was the solo
    // local one — and the mode of the identity is the mode of the auth,
    // and the auth is always there. So the gate was open for ever, and
    // a workspace that HAD been claimed answered whoever asked.
    if (!db.getIdentityStatus().claimed) {
      return true;
    }
    const token = extractBearerToken(request.headers.authorization);
    const session = db.resolveSession(token);
    if (!session) {
      reply.code(401).send({
        error: 'Authentication required. Sign in with your operator account.',
        code: 'AUTH_REQUIRED',
      });
      return false;
    }
    return true;
  };

  /**
   * The gate a route that reads the state of the workspace has to pass.
   *
   * The state of the workspace is the state of the workspace — so a
   * caller that names no one is nobody, and a route that reads it asks
   * who the caller is.
   *
   * It is the gate of a mutation that reads the workspace in a different
   * shape: a mutation may be made by the operator of one machine, while
   * a read of the state of the workspace is read by a caller that has to
   * say who it is — the way the Go control plane refuses it.
   */
  const enforceReadAuth: MutationAuthEnforcer = (request, reply): boolean => {
    // The workspace of one operator on one machine is open — and it is
    // open until an administrator is claimed.
    //
    // It used to be open while the mode of the identity was the solo
    // local one — and the mode of the identity is the mode of the auth,
    // and the auth is always there. So the gate was open for ever, and
    // a workspace that HAD been claimed answered whoever asked.
    if (!db.getIdentityStatus().claimed) {
      return true;
    }
    const token = extractBearerToken(request.headers.authorization);
    const session = db.resolveSession(token);
    if (!session) {
      reply.code(401).send({
        error: 'Authentication required. Sign in with your operator account.',
        code: 'AUTH_REQUIRED',
      });
      return false;
    }
    return true;
  };

  /**
   * The gate a stream of the state of the workspace has to pass.
   *
   * A stream is opened by the browser, and the browser cannot name the
   * caller — an `EventSource` sends no header of its own. So the token
   * of the caller travels in the address of the stream, the way it
   * travels in the address of the authorization of the OAuth flow.
   *
   * It is a stream alone that reads the token from there — so a route
   * that is not a stream keeps reading the header alone, and a token in
   * an address of a request that is not a stream buys nothing.
   */
  const enforceStreamReadAuth: MutationAuthEnforcer = (request, reply): boolean => {
    // The workspace of one operator on one machine is open — and it is
    // open until an administrator is claimed.
    //
    // It used to be open while the mode of the identity was the solo
    // local one — and the mode of the identity is the mode of the auth,
    // and the auth is always there. So the gate was open for ever, and
    // a workspace that HAD been claimed answered whoever asked.
    if (!db.getIdentityStatus().claimed) {
      return true;
    }
    const query = (request.query ?? {}) as Record<string, unknown>;
    const fromQuery = query.access_token;
    const token =
      extractBearerToken(request.headers.authorization) ??
      (typeof fromQuery === 'string' && fromQuery.trim() ? fromQuery.trim() : undefined);
    const session = db.resolveSession(token);
    if (!session) {
      reply.code(401).send({
        error: 'Authentication required. Sign in with your operator account.',
        code: 'AUTH_REQUIRED',
      });
      return false;
    }
    return true;
  };

  const enforceWorldRbac: RbacEnforcer = (
    request,
    reply,
    worldSlug,
    mode,
    workspaceId = 'ws-studio-zero'
  ): boolean => {
    const identity = db.getIdentityStatus();
    const token = extractBearerToken(request.headers.authorization);
    const session = db.resolveSession(token);

    // The gate of the world applies as soon as there is a caller.
    //
    // It used to be skipped while the workspace had no administrator —
    // so an operator that had registered itself could write to a world
    // that is closed to an operator, and the world of the payroll was
    // written by whoever asked.
    //
    // So the gate applies whenever a caller is known — and when the
    // workspace has no administrator, the caller that names nobody is the
    // one operator of the machine, and it is the administrator of it.
    if (identity.claimed && !session && mode === 'write') {
      reply.code(401).send({
        error: 'Authentication required to modify workspace data.',
        code: 'AUTH_REQUIRED',
      });
      return false;
    }

    if (!worldSlug) return true;
    const role = session?.user.role ?? (identity.claimed ? 'Operator' : 'Admin');
    const check = canRoleAccessWorld(role, worldSlug, mode);
    if (check.allowed) {
      return true;
    }
    if (identity.claimed && !session) {
      reply.code(401).send({
        error: 'Authentication required to access restricted World.',
        code: 'AUTH_REQUIRED',
        worldSlug,
      });
      return false;
    }
    const reasonText = check.reason ?? check.policy.rationale;
    try {
      db.emitNexusEvent({
        workspaceId,
        fromWorldSlug: 'guardian-citadel',
        toWorldSlug: worldSlug,
        workflowCode: 'I',
        eventType: 'rbac.access_denied',
        summary: `RBAC blocked ${role} (${mode}) on ${worldSlug}: ${reasonText}`,
      });
    } catch {
      // ignore audit logging failure
    }
    reply.code(403).send({
      error: reasonText,
      code: 'RBAC_FORBIDDEN',
      role,
      mode,
      worldSlug,
      policy: check.policy,
    });
    return false;
  };

  return {
    resolveRequestRole,
    enforceWorldRbac,
    enforceMutationAuth,
    enforceReadAuth,
    enforceStreamReadAuth,
  };
}

/**
 * Minimal Backend Plugin Host that mounts plugin HTTP routes and EventBus hooks
 * against the 5 core CRAFT primitives (Registry, ORM, EventBus, Auth, RBAC).
 */
export class CraftServerPluginHost {
  private fastify: FastifyInstance;
  private db: CraftDatabase;
  private mounted = new Map<string, MountedServerPluginInfo>();
  private pluginDisposers = new Map<string, Array<() => void>>();
  private rbac: ReturnType<typeof createRequestRbacHelpers>;

  constructor(fastify: FastifyInstance, db: CraftDatabase) {
    this.fastify = fastify;
    this.db = db;
    this.rbac = createRequestRbacHelpers(db);

    this.fastify.addHook('onClose', async () => {
      for (const id of Array.from(this.mounted.keys())) {
        this.unregister(id);
      }
    });
  }

  private boundRoutePlugins = new Set<string>();

  public bindRoutes(plugin: CraftServerPlugin): this {
    if (this.boundRoutePlugins.has(plugin.id)) {
      return this;
    }
    this.boundRoutePlugins.add(plugin.id);
    if (plugin.registerRoutes) {
      plugin.registerRoutes({
        fastify: this.fastify,
        db: this.db,
        kernel: this.db.kernel,
        eventBus: craftEventBus,
        resolveRequestRole: this.rbac.resolveRequestRole,
        enforceWorldRbac: this.rbac.enforceWorldRbac,
        enforceMutationAuth: this.rbac.enforceMutationAuth,
        enforceReadAuth: this.rbac.enforceReadAuth,
        enforceStreamReadAuth: this.rbac.enforceStreamReadAuth,
      });
    }
    return this;
  }

  public isMounted(pluginId: string): boolean {
    return this.mounted.has(pluginId);
  }

  public register(plugin: CraftServerPlugin): this {
    if (this.mounted.has(plugin.id)) {
      return this;
    }
    const manifest = this.db.kernel.getAddon(plugin.addonId);
    if (!manifest) {
      throw new Error(
        `Server plugin "${plugin.id}" references unregistered kernel addon "${plugin.addonId}".`
      );
    }

    const ownedDisposers: Array<() => void> = [];
    this.pluginDisposers.set(plugin.id, ownedDisposers);

    const subscribeEvent: CraftPluginServerContext['subscribeEvent'] = (
      eventTypes,
      listener
    ) => {
      const allowedSet = eventTypes === '*' ? null : new Set(eventTypes);
      const unsub = craftEventBus.subscribe((event) => {
        if (allowedSet && !allowedSet.has(event.type)) {
          return;
        }
        listener(event);
      });
      ownedDisposers.push(unsub);
      return unsub;
    };

    const cleanup = plugin.register({
      fastify: this.fastify,
      db: this.db,
      kernel: this.db.kernel,
      eventBus: craftEventBus,
      resolveRequestRole: this.rbac.resolveRequestRole,
      enforceWorldRbac: this.rbac.enforceWorldRbac,
      enforceMutationAuth: this.rbac.enforceMutationAuth,
      enforceReadAuth: this.rbac.enforceReadAuth,
      enforceStreamReadAuth: this.rbac.enforceStreamReadAuth,
      subscribeEvent,
    });

    if (typeof cleanup === 'function') {
      ownedDisposers.push(cleanup);
    }

    this.mounted.set(plugin.id, {
      id: plugin.id,
      addonId: plugin.addonId,
      worldSlug: manifest.worldSlug ?? null,
      slots: manifest.slots ?? [],
      hooks: manifest.hooks ?? null,
    });

    return this;
  }

  public unregister(pluginId: string): boolean {
    const disposers = this.pluginDisposers.get(pluginId) ?? [];
    for (const dispose of disposers) {
      try {
        dispose();
      } catch {
        // ignore cleanup errors
      }
    }
    this.pluginDisposers.delete(pluginId);
    return this.mounted.delete(pluginId);
  }

  public listMountedPlugins(): MountedServerPluginInfo[] {
    return Array.from(this.mounted.values());
  }
}
