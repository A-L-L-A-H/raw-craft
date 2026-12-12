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
    const event: CraftRealtimeEvent = {
      eventId: `evt_${crypto.randomBytes(6).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...input,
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

  getRecent(limit = 20): CraftRealtimeEvent[] {
    return this.recent.slice(-limit);
  }

  getSubscriberCount(): number {
    return this.listeners.size;
  }
}

export const craftEventBus = new CraftRealtimeEventBus();
