import type { FastifyInstance } from 'fastify';
import type { SwarmLaneInput } from '../../../../coding-agent/ts-cli/src/index.ts';
import { craftEventBus } from '../../realtime/eventBus.ts';
import { asParams, type ControlPlaneBridgeContext } from './bridgeContext.ts';

export function registerSwarmRoutes(
  fastify: FastifyInstance,
  ctx: ControlPlaneBridgeContext
): void {
  const { swarmOrchestrator, store, resolveCaller } = ctx;

  fastify.get('/api/control-plane/agent/swarm', (req, reply) => {
    // The state of the swarm is the state of the workspace.
    //
    // It used to be served to anybody — so the runs of the swarm and the
    // files they hold were read by anybody who asked.
    if (!resolveCaller(req)) {
      return reply.code(401).send({ error: 'Authentication required to read the swarm status.' });
    }
    return reply.send(swarmOrchestrator.getStatusOverview());
  });

  fastify.post('/api/control-plane/agent/swarm/run', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer', 'SecOps'].includes(caller.role)) {
      return reply.code(403).send({
        error: 'Admin, Director, Engineer, or SecOps role required to launch a Parallel Swarm DAG.',
      });
    }

    const body = req.body as {
      objective: string;
      lanes?: SwarmLaneInput[];
      provider?: string;
      brainTaskId?: string;
    };

    const run = await swarmOrchestrator.executeParallelSwarm({
      objective: body.objective,
      lanes: body.lanes,
      provider: body.provider,
      brainTaskId: body.brainTaskId,
    });

    await store.appendAuditEntry({
      workspaceId: 'ws-studio-zero',
      actorId: caller.id,
      action: 'forge.swarm.executed',
      target: run.id,
      payload: {
        objective: run.objective,
        parallelismFactor: run.parallelismFactor,
        lockConflictsCount: run.lockConflictsCount,
        status: run.status,
      },
    });

    craftEventBus.publish({
      type: 'swarm:updated',
      workspaceId: 'ws-studio-zero',
      entityId: run.id,
      summary: run.summary,
      payload: { status: run.status, parallelismFactor: run.parallelismFactor },
    });

    return reply.code(201).send({ run });
  });

  fastify.get('/api/control-plane/agent/swarm/:id', (req, reply) => {
    // The blackboard of a run is the work of the lanes of it.
    if (!resolveCaller(req)) {
      return reply.code(401).send({ error: 'Authentication required to read the swarm run.' });
    }
    const { id } = asParams(req);
    const details = swarmOrchestrator.getRunDetails(id);
    if (!details.run) {
      return reply.code(404).send({ error: `Swarm DAG run '${id}' not found.` });
    }
    return reply.send(details);
  });
}
