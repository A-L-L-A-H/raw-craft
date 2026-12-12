import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { craftSdk, type CraftRealtimeDeltaEventDto } from '@craft/sdk';

export interface CraftRealtimeState {
  connected: boolean;
  lastEvent: CraftRealtimeDeltaEventDto | null;
  eventsReceived: number;
}

/**
 * Subscribes to CRAFT's server-authoritative `/api/events/stream` SSE EventBus
 * through `@craft/sdk` and invalidates affected React Query caches in real time.
 */
export function useCraftRealtime(workspaceId: string): CraftRealtimeState {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<CraftRealtimeDeltaEventDto | null>(null);
  const [eventsReceived, setEventsReceived] = useState(0);

  useEffect(() => {
    const sub = craftSdk.realtime.subscribeWorkspaceEvents(workspaceId, {
      onConnected: () => setConnected(true),
      onError: () => setConnected(false),
      onEvent: (event) => {
        setConnected(true);
        setLastEvent(event);
        setEventsReceived((c) => c + 1);

        if (event.type.startsWith('work_item:')) {
          void queryClient.invalidateQueries({ queryKey: ['craft', 'work-items'] });
          void queryClient.invalidateQueries({ queryKey: ['craft', 'bootstrap'] });
        } else if (event.type.startsWith('orm:')) {
          void queryClient.invalidateQueries({ queryKey: ['craft', 'orm'] });
          if (event.model) {
            void queryClient.invalidateQueries({ queryKey: ['craft', 'orm', event.model] });
          }
        } else if (event.type === 'notification:updated') {
          void queryClient.invalidateQueries({ queryKey: ['craft', 'notifications'] });
          void queryClient.invalidateQueries({ queryKey: ['craft', 'bootstrap'] });
        } else if (event.type === 'nexus:event') {
          void queryClient.invalidateQueries({ queryKey: ['craft', 'nexus-events'] });
        } else if (event.type === 'sync:applied') {
          void queryClient.invalidateQueries({ queryKey: ['craft', 'bootstrap'] });
          void queryClient.invalidateQueries({ queryKey: ['craft', 'orm'] });
        } else if (event.type === 'swarm:updated') {
          void queryClient.invalidateQueries({ queryKey: ['craft', 'swarm'] });
        }
      },
    });

    return () => {
      sub.close();
      setConnected(false);
    };
  }, [workspaceId, queryClient]);

  return { connected, lastEvent, eventsReceived };
}
