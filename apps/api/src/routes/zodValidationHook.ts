import type { FastifyInstance } from 'fastify';
import { getFastifyZodContract } from '@craft/contracts';

interface ZodValidationIssue {
  location: 'params' | 'query' | 'body';
  path: string;
  message: string;
}

/**
 * Registers native Fastify 5 contract validation hooks:
 * 1. `preValidation`: strictly validates every contracted route's params, query, and body
 *    against the SSOT TypeScript Zod schemas in @craft/contracts.
 * 2. `onSend`: verifies JSON 2xx responses against contract.response schemas in dev/test
 *    and stamps `X-Craft-Contract-Checked` for runtime zero-drift telemetry.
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

  // Bidirectional response contract verification in non-production or when CRAFT_STRICT_RESPONSE_CHECK=1
  const verifyResponses =
    process.env.NODE_ENV !== 'production' || process.env.CRAFT_STRICT_RESPONSE_CHECK === '1';

  if (verifyResponses) {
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
        reply.header('X-Craft-Contract-Checked', check.success ? 'pass' : 'drift');
      } catch {
        // Non-JSON payload (e.g., HTML docs) — skip response check
      }
      return payload;
    });
  }
}
