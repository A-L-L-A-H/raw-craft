import type { CraftServerPlugin } from './pluginHost.ts';

const eventCounters: Record<string, number> = {};
let lastEventAt: string | null = null;

export const observatoryServerPlugin: CraftServerPlugin = {
  id: 'plugin.observatory',
  addonId: 'addon.observatory',
  registerRoutes: ({ fastify, db, kernel, enforceReadAuth }) => {
    if (!fastify.hasRoute({ method: 'GET', url: '/api/plugins/observatory/summary' })) {
      fastify.get('/api/plugins/observatory/summary', (request, reply) => {
        if (!kernel.hasAddon('addon.observatory')) {
          return reply.code(404).send({
            error: 'Observatory plugin is not installed.',
            code: 'PLUGIN_NOT_INSTALLED',
          });
        }
        // The summary is the state of the workspace — so a caller that
        // names no one is nobody, and the route asks who the caller is.
        if (!enforceReadAuth(request, reply)) return;
        const query = (request.query ?? {}) as { workspaceId?: unknown };
        const workspaceId =
          typeof query.workspaceId === 'string' && query.workspaceId.trim()
            ? query.workspaceId.trim()
            : 'ws-studio-zero';

        const metricsCount = db.orm.count('obs.metric', workspaceId);
        const pipelinesCount = db.orm.count('obs.pipeline', workspaceId);
        const declaredSlots = kernel.getSlotsForWorld('observatory');

        return reply.send({
          pluginId: 'plugin.observatory',
          addonId: 'addon.observatory',
          workspaceId,
          declaredSlots: declaredSlots.map((s) => s.id),
          ormCounts: {
            metrics: metricsCount,
            pipelines: pipelinesCount,
          },
          liveEventCounters: { ...eventCounters },
          lastEventAt,
        });
      });
    }
  },
  register: ({ subscribeEvent }) => {
    subscribeEvent('*', (event) => {
      eventCounters[event.type] = (eventCounters[event.type] ?? 0) + 1;
      lastEventAt = event.timestamp;
    });
  },
};
