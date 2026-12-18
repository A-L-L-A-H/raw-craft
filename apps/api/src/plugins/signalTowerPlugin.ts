import type { FastifyRequest } from 'fastify';
import { CraftAiService, GEMINI_SIGNAL_MODEL } from '../aiService.ts';
import type { CraftServerPlugin } from './pluginHost.ts';

type QueryRecord = Record<string, unknown>;
type BodyRecord = Record<string, unknown>;
type ParamsRecord = Record<string, string>;

function defaultWs(val: unknown): string {
  return typeof val === 'string' && val.trim() ? val.trim() : 'ws-studio-zero';
}

function asQuery(request: FastifyRequest): QueryRecord {
  return (request.query ?? {}) as QueryRecord;
}

function asBody(request: FastifyRequest): BodyRecord {
  return request.body && typeof request.body === 'object' ? (request.body as BodyRecord) : {};
}

function asParams(request: FastifyRequest): ParamsRecord {
  return (request.params ?? {}) as ParamsRecord;
}

export const signalTowerServerPlugin: CraftServerPlugin = {
  id: 'plugin.signal_tower',
  addonId: 'addon.signal_tower',
  registerRoutes: ({
    fastify,
    db,
    kernel,
    eventBus,
    enforceWorldRbac,
    enforceMutationAuth,
    enforceReadAuth,
  }) => {
    const aiService = new CraftAiService(db);

    const ensureMounted = (reply: import('fastify').FastifyReply): boolean => {
      if (!kernel.hasAddon('addon.signal_tower')) {
        // The capability is missing — and the whole capability is missing,
        // not one record of it.
        //
        // It used to be a 404, which says "the record is not there" — but
        // no record was asked for: this workspace does not have the
        // Signal Tower at all. So the answer is a 501, and the code stays,
        // so a client can still tell which capability is missing.
        reply.code(501).send({
          error: 'Signal Tower plugin is not installed.',
          code: 'PLUGIN_NOT_INSTALLED',
        });
        return false;
      }
      return true;
    };

    if (!fastify.hasRoute({ method: 'GET', url: '/api/ai/status' })) {
      fastify.get('/api/ai/status', (_request, reply) => {
        if (!ensureMounted(reply)) return;
        return reply.send({
          configured: aiService.isConfigured(),
          model: GEMINI_SIGNAL_MODEL,
        });
      });

      fastify.get('/api/ai/sessions', (request, reply) => {
        if (!ensureMounted(reply)) return;
        // The sessions carry the words the people of the workspace said.
        //
        // The route asked nobody — so anybody who could reach the server
        // read them: the whole of every conversation of the workspace.
        if (!enforceReadAuth(request, reply)) return;
        const query = asQuery(request);
        const workspaceId = defaultWs(query.workspaceId);
        return reply.send({ sessions: aiService.listSessions(workspaceId) });
      });

      fastify.post('/api/ai/stream', async (request, reply) => {
        if (!ensureMounted(reply)) return;
        // The route calls the model, so it costs something. It is a route
        // that acts, and it passes the gate every route that acts passes.
        if (!enforceMutationAuth(request, reply)) return;
        const body = asBody(request);
        const workspaceId = defaultWs(body.workspaceId);
        const worldSlug = typeof body.worldSlug === 'string' ? body.worldSlug : 'signal-tower';
        const prompt = String(body.prompt ?? '');
        const sessionId = typeof body.sessionId === 'string' ? body.sessionId : undefined;

        if (!prompt.trim()) {
          return reply.code(400).send({ error: 'Prompt cannot be empty.' });
        }

        reply.hijack();
        reply.raw.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        });

        const writeEvent = (event: string, data: Record<string, unknown>) => {
          reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        };

        try {
          const result = await aiService.streamSignalTowerPrompt(
            { workspaceId, worldSlug, prompt, sessionId },
            (chunkText) => writeEvent('chunk', { text: chunkText })
          );
          eventBus.publish({
            type: 'nexus:event',
            workspaceId,
            summary: `Signal Tower Gemini stream completed (${result.model})`,
            payload: { worldSlug, sessionId: result.sessionId },
          });
          writeEvent('done', { sessionId: result.sessionId, model: result.model });
          reply.raw.end();
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Gemini streaming failed.';
          writeEvent('error', { error: message });
          reply.raw.end();
        }
      });

      fastify.get('/api/ai/proposals', (request, reply) => {
        if (!ensureMounted(reply)) return;
        // The proposals carry the task the agent was given and the
        // arguments of the tool it asked for — so they carry the work of
        // the workspace, and what was read for it.
        //
        // The route asked nobody — so anybody who could reach the server
        // read them.
        if (!enforceReadAuth(request, reply)) return;
        const query = asQuery(request);
        const workspaceId = defaultWs(query.workspaceId);
        return reply.send({ proposals: aiService.listProposals(workspaceId) });
      });

      fastify.post('/api/ai/agent-plan', async (request, reply) => {
        if (!ensureMounted(reply)) return;
        if (!enforceMutationAuth(request, reply)) return;
        try {
          const body = asBody(request);
          const workspaceId = defaultWs(body.workspaceId);
          const agentPersona =
            typeof body.agentPersona === 'string' && body.agentPersona.trim()
              ? body.agentPersona.trim().slice(0, 60)
              : 'CRAFT Dispatch Bot';
          const missionPrompt = String(body.missionPrompt ?? '');
          const result = await aiService.planCrewAgentMission({
            workspaceId,
            agentPersona,
            missionPrompt,
          });
          return reply.code(201).send(result);
        } catch (err) {
          return reply.code(400).send({
            error: err instanceof Error ? err.message : 'Agent mission planning failed.',
          });
        }
      });

      fastify.post('/api/ai/proposals/:id/approve', (request, reply) => {
        if (!ensureMounted(reply)) return;
        // The approval executes the tool of the proposal — so it is a
        // change of the workspace, and it passes the gate every change
        // passes.
        //
        // The route did not ask — so a caller that was not signed in at
        // all could approve a proposal, and the tool of it was carried
        // out.
        if (!enforceMutationAuth(request, reply)) return;
        try {
          const params = asParams(request);
          const body = asBody(request);
          const propRow = db
            .getRawDb()
            .prepare(`SELECT workspace_id, tool_args_json FROM agent_proposals WHERE id = ?`)
            .get(params.id) as { workspace_id: string; tool_args_json: string } | undefined;
          if (!propRow) {
            return reply.code(404).send({ error: 'Proposal not found.' });
          }
          // The proposal belongs to one workspace, and the approval is
          // made in that workspace.
          //
          // The workspace was not asked about — so an approval that named
          // no workspace approved the proposal of whichever workspace
          // the proposal was of.
          const namedWorkspace = typeof body.workspaceId === 'string' ? body.workspaceId.trim() : '';
          if (!namedWorkspace) {
            return reply.code(400).send({
              error: 'workspaceId is required to approve a proposal.',
              code: 'WORKSPACE_REQUIRED',
            });
          }
          if (namedWorkspace !== propRow.workspace_id) {
            return reply.code(403).send({
              error: `The proposal belongs to the workspace "${propRow.workspace_id}".`,
              code: 'WORKSPACE_FORBIDDEN',
            });
          }
          const parsedArgs = JSON.parse(propRow.tool_args_json) as Record<string, unknown>;
          const targetSlug =
            typeof parsedArgs.destinationSlug === 'string'
              ? parsedArgs.destinationSlug
              : typeof parsedArgs.toWorldSlug === 'string'
                ? parsedArgs.toWorldSlug
                : typeof parsedArgs.worldSlug === 'string'
                  ? parsedArgs.worldSlug
                  : undefined;
          if (!enforceWorldRbac(request, reply, targetSlug, 'write', propRow.workspace_id)) {
            return;
          }
          const proposal = aiService.approveProposal(params.id, propRow.workspace_id);          return reply.send({ proposal });
        } catch (err) {
          return reply.code(400).send({
            error: err instanceof Error ? err.message : 'Proposal execution failed.',
          });
        }
      });

      fastify.post('/api/ai/proposals/:id/reject', (request, reply) => {
        if (!ensureMounted(reply)) return;
        if (!enforceMutationAuth(request, reply)) return;
        try {
          const params = asParams(request);
          const body = asBody(request);
          const namedWorkspace = typeof body.workspaceId === 'string' ? body.workspaceId : undefined;
          const proposal = aiService.rejectProposal(params.id, namedWorkspace);
          return reply.send({ proposal });
        } catch (err) {
          return reply.code(400).send({
            error: err instanceof Error ? err.message : 'Proposal rejection failed.',
          });
        }
      });
    }
  },
  register: ({ subscribeEvent }) => {
    let _observedEventsCount = 0;
    subscribeEvent(['work_item:created', 'nexus:event'], () => {
      _observedEventsCount += 1;
    });
  },
};
