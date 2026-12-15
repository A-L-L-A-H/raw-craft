import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { craftQueryKeys, craftSdk, type CraftRealtimeDeltaEventDto } from '@craft/sdk';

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
  // The cursor of the changes the client has seen.
  //
  // It was made inside the effect — so it was made after the effect had
  // already been given the cursor to send, and it was made anew every
  // time the effect ran. So the cursor was never held: the stream always
  // began from the beginning, and a change that had been made while the
  // client was away was never sent to it.
  const cursorRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    const sub = craftSdk.realtime.subscribeWorkspaceEvents(workspaceId, {
      onConnected: () => setConnected(true),
      onError: () => setConnected(false),
      onEvent: (event) => {
        setConnected(true);
        setLastEvent(event);
        setEventsReceived((c) => c + 1);

        if (event.type.startsWith('work_item:')) {
          void queryClient.invalidateQueries({ queryKey: craftQueryKeys.workItems.all });
          void queryClient.invalidateQueries({
            queryKey: craftQueryKeys.bootstrap(workspaceId),
          });
        } else if (event.type.startsWith('orm:')) {
          void queryClient.invalidateQueries({ queryKey: craftQueryKeys.orm.all });
          if (event.model) {
            void queryClient.invalidateQueries({
              queryKey: craftQueryKeys.orm.model(event.model),
            });
          }
        } else if (event.type === 'notification:updated') {
          void queryClient.invalidateQueries({ queryKey: craftQueryKeys.notifications.all });
          void queryClient.invalidateQueries({
            queryKey: craftQueryKeys.bootstrap(workspaceId),
          });
        } else if (event.type === 'nexus:event') {
          void queryClient.invalidateQueries({ queryKey: craftQueryKeys.nexus.all });
        } else if (event.type === 'sync:applied') {
          void queryClient.invalidateQueries({
            queryKey: craftQueryKeys.bootstrap(workspaceId),
          });
          void queryClient.invalidateQueries({ queryKey: craftQueryKeys.orm.all });
        } else if (event.type === 'swarm:updated') {
          void queryClient.invalidateQueries({ queryKey: craftQueryKeys.swarm.all });
        }
      },
    });

    // The stream of the sync carries the deltas of the local-first outbox.
    //
    // It is a stream of its own, and nothing listened for it: the deltas
    // were written by the server and read by nobody, so a change that came
    // from another device never showed up on the screen.
    const syncSub = craftSdk.streams.subscribeSyncEvents(
      workspaceId,
      {
        onOpen: () => setConnected(true),
        onError: () => setConnected(false),
        onEvent: (event) => {
          setEventsReceived((c) => c + 1);
          const cursor = event?.cursorHlc;
          if (typeof cursor === 'string' && cursor) {
            cursorRef.current = cursor;
          }
          void queryClient.invalidateQueries({
            queryKey: craftQueryKeys.bootstrap(workspaceId),
          });
          void queryClient.invalidateQueries({ queryKey: craftQueryKeys.orm.all });
        },
      },
      cursorRef.current
    );

    return () => {
      sub.close();
      syncSub.close();
      setConnected(false);
    };
  }, [workspaceId, queryClient]);

  return { connected, lastEvent, eventsReceived };
}
