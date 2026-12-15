import crypto from 'node:crypto';

export type CraftRealtimeEventType =
  | 'connected'
  | 'heartbeat'
  | 'work_item:created'
  | 'work_item:updated'
  | 'work_item:deleted'
  | 'work_item:handoff'
  | 'orm:created'
  | 'orm:updated'
  | 'orm:deleted'
  | 'orm:action'
  | 'notification:updated'
  | 'nexus:event'
  | 'sync:applied'
  | 'swarm:updated';

export interface CraftRealtimeEvent {
  eventId: string;
  type: CraftRealtimeEventType;
  workspaceId: string;
  entityId?: string;
  model?: string;
  summary?: string;
  payload?: Record<string, unknown>;
  timestamp: string;
}

type EventListener = (event: CraftRealtimeEvent) => void;

/**
 * Server-authoritative real-time EventBus powering `/api/events/stream`.
 * Broadcasts minimal idempotent delta notifications whenever SQLite state changes.
 */
class CraftRealtimeEventBus {
  private listeners = new Set<EventListener>();
  private recent: CraftRealtimeEvent[] = [];
  private readonly maxRecent = 100;

  publish(input: Omit<CraftRealtimeEvent, 'eventId' | 'timestamp'>): CraftRealtimeEvent {
    // The identity of the event and the moment of it are the ones of the
    // bus.
    //
    // They were written before the rest, so a caller that named them
    // took them over — and two events could carry the same identity.
    const event: CraftRealtimeEvent = {
      ...input,
      eventId: `evt_${crypto.randomBytes(6).toString('hex')}`,
      timestamp: new Date().toISOString(),
    };
    this.recent.push(event);
    if (this.recent.length > this.maxRecent) {
      this.recent.shift();
    }
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // isolate subscriber errors
      }
    }
    return event;
  }

  subscribe(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * The events that were published lately.
   *
   * They may be narrowed to one workspace, because the events of a
   * workspace are the events of that workspace — and a subscriber of one
   * workspace must not see the events of another.
   */
  getRecent(limit = 20, workspaceId?: string): CraftRealtimeEvent[] {
    const wanted = workspaceId?.trim();
    const ofWorkspace = wanted
      ? this.recent.filter((event) => event.workspaceId === wanted)
      : this.recent;
    return ofWorkspace.slice(-limit);
  }

  getSubscriberCount(): number {
    return this.listeners.size;
  }
}

export const craftEventBus = new CraftRealtimeEventBus();
