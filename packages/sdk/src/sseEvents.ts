import type { LiveAgentStreamEvent } from './types.ts';

/**
 * The names of the events the server broadcasts.
 *
 * The server names every frame it writes, and a browser only hands a frame to
 * a listener registered under that name. A name the client does not listen
 * for is a frame that never arrives, so the names live here and both sides
 * are held to them.
 */
export const AGENT_STREAM_EVENT_NAMES = [
  'forge.event',
  'agent.session',
  'swarm.event',
  'brain.synced',
  'otel.traces',
  'webhook.dispatched',
] as const;

/** The names of the events the sync stream broadcasts. */
export const SYNC_STREAM_EVENT_NAMES = ['sync.delta'] as const;

/** The event that tells the client the stream is open. */
export const STREAM_OPEN_EVENT_NAME = 'connected';

/**
 * The names of the events the server broadcasts.
 *
 * This list is derived from the places the server writes a frame, and the
 * gate in `tests/contracts/sse-event-names.test.ts` compares the two, so a
 * new event the server names is a new event the client hears.
 */
export type AgentStreamEventName = (typeof AGENT_STREAM_EVENT_NAMES)[number];

/**
 * Normalises a frame into the shape the interface reads.
 *
 * The frames do not all carry the same fields: a forge event names its type
 * and its session, while a session event names its session and its status.
 * The interface reads one shape, so the difference is settled here rather
 * than in every place that listens.
 */
export function normalizeAgentStreamEvent(
  eventName: string,
  payload: unknown
): LiveAgentStreamEvent {
  const raw = (payload ?? {}) as Record<string, unknown>;

  // A frame that already names its type is taken as it is.
  if (typeof raw.type === 'string' && raw.type.length > 0) {
    return raw as LiveAgentStreamEvent;
  }

  // A session frame names the session and its status.
  if (eventName === 'agent.session') {
    return {
      type: 'session.status',
      sessionId: typeof raw.id === 'string' ? raw.id : '',
      timestamp: typeof raw.timestamp === 'string' ? raw.timestamp : new Date().toISOString(),
      data: raw,
    };
  }

  // A brain frame names the task it synced.
  if (eventName === 'brain.synced') {
    return {
      type: 'brain.synced',
      timestamp: typeof raw.timestamp === 'string' ? raw.timestamp : new Date().toISOString(),
      data: raw,
    };
  }

  // Every other frame keeps its payload and names the frame it came from.
  return {
    type: eventName,
    timestamp: typeof raw.timestamp === 'string' ? raw.timestamp : new Date().toISOString(),
    data: raw,
  };
}
