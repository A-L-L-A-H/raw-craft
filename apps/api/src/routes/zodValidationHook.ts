import type { FastifyInstance } from 'fastify';
import { getFastifyZodContract } from '@craft/contracts';

interface ZodValidationIssue {
  location: 'params' | 'query' | 'body';
  path: string;
  message: string;
}

/** How a detected response drift is reported. */
export type ContractDriftMode = 'off' | 'report' | 'enforce';

/**
 * Resolves how strictly the response contract is enforced.
 *
 * The check used to be off in production and, when it was on, it only stamped
 * a header that nothing read. A drift therefore never surfaced. The default
 * reports the drift through the server log, and `enforce` turns it into a
 * failed response.
 */
export function resolveContractDriftMode(): ContractDriftMode {
  const raw = process.env.CRAFT_CONTRACT_DRIFT_MODE?.trim().toLowerCase();
  if (raw === 'enforce') return 'enforce';
  if (raw === 'off') return 'off';
  if (raw === 'report') return 'report';
  // In production the check runs and reports; the test and development
  // environments report as well so a drift is visible while it is introduced.
  return 'report';
}

/**
 * Registers native Fastify 5 contract validation hooks:
 * 1. `preValidation`: strictly validates every contracted route's params, query, and body
 *    against the SSOT TypeScript Zod schemas in @craft/contracts.
 * 2. `onSend`: verifies JSON 2xx responses against contract.response schemas and
 *    reports or enforces a drift.
 */
export function registerZodContractValidation(fastify: FastifyInstance): void {
  fastify.addHook('preValidation', async (request, reply) => {
    const routePattern = request.routeOptions?.url;
    if (!routePattern || !routePattern.startsWith('/api/')) {
      return;
    }

    const method = request.method.toUpperCase();
    if (method === 'HEAD' || method === 'OPTIONS') {
      return;
    }

    const contract = getFastifyZodContract(method, routePattern);
    if (!contract) {
      return;
    }

    const issues: ZodValidationIssue[] = [];

    if (contract.params) {
      const parsed = contract.params.safeParse(request.params ?? {});
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          issues.push({
            location: 'params',
            path: issue.path.join('.') || 'params',
            message: issue.message,
          });
        }
      } else {
        request.params = parsed.data;
      }
    }

    if (contract.query) {
      const parsed = contract.query.safeParse(request.query ?? {});
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          issues.push({
            location: 'query',
            path: issue.path.join('.') || 'query',
            message: issue.message,
          });
        }
      } else {
        request.query = parsed.data;
      }
    }

    if (contract.body) {
      const rawBody = request.body;
      const parsed = contract.body.safeParse(rawBody);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          issues.push({
            location: 'body',
            path: issue.path.join('.') || 'body',
            message: issue.message,
          });
        }
      } else if (!contract.preserveRawBody) {
        request.body = parsed.data;
      }
    }

    if (issues.length > 0) {
      return reply.code(400).send({
        error: 'Contract payload validation failed',
        code: 'ZOD_CONTRACT_VALIDATION_ERROR',
        route: `${method} ${routePattern}`,
        issues,
      });
    }
  });

  // Bidirectional response contract verification. The check runs in every
  // environment; a drift is reported, and can be turned into a failed
  // response with CRAFT_CONTRACT_DRIFT_MODE=enforce.
  const driftMode = resolveContractDriftMode();

  if (driftMode !== 'off') {
    fastify.addHook('onSend', async (request, reply, payload) => {
      const routePattern = request.routeOptions?.url;
      if (!routePattern || !routePattern.startsWith('/api/')) {
        return payload;
      }
      if (reply.statusCode < 200 || reply.statusCode >= 300) {
        return payload;
      }
      const contract = getFastifyZodContract(request.method.toUpperCase(), routePattern);
      if (!contract || contract.isSseStream) {
        return payload;
      }
      if (typeof payload !== 'string' || !payload.trim().startsWith('{')) {
        return payload;
      }
      try {
        const parsedJson = JSON.parse(payload);
        const check = contract.response.safeParse(parsedJson);
        if (check.success) {
          reply.header('X-Craft-Contract-Checked', 'pass');
          return payload;
        }

        const issues = check.error.issues
          .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
          .join('; ');
        const summary = `Response contract drift on ${request.method.toUpperCase()} ${routePattern}: ${issues}`;

        reply.header('X-Craft-Contract-Checked', 'drift');
        fastify.log.error({ err: new Error(summary), route: routePattern }, summary);

        if (driftMode === 'enforce') {
          reply.code(500);
          return JSON.stringify({
            error: 'Response contract drift',
            code: 'ZOD_CONTRACT_RESPONSE_DRIFT',
            route: `${request.method.toUpperCase()} ${routePattern}`,
            issues: check.error.issues.map((issue) => ({
              path: issue.path.join('.'),
              message: issue.message,
            })),
          });
        }
      } catch {
        // Non-JSON payload (e.g., HTML docs) — skip response check
      }
      return payload;
    });
  }
}
