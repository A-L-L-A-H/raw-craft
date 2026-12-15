import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { craftQueryKeys, useCraftSdk } from '@craft/sdk';

export function useModelRecords(
  model: string | undefined,
  workspaceId: string,
  opts?: { search?: string; filters?: Record<string, string> }
) {
  const sdk = useCraftSdk();
  return useQuery({
    // The filters are part of the key, because they are part of the
    // question — they were left out, so a filter of the group changed
    // nothing on screen.
    queryKey: craftQueryKeys.orm.search(model!, workspaceId, opts?.search, opts?.filters),
    queryFn: () =>
      sdk.orm.search(model!, {
        workspaceId,
        search: opts?.search,
        filters: opts?.filters,
      }),
    enabled: Boolean(model && workspaceId),
  });
}

function invalidateOrmRelated(qc: ReturnType<typeof useQueryClient>, model: string) {
  qc.invalidateQueries({ queryKey: craftQueryKeys.orm.model(model) });
  qc.invalidateQueries({ queryKey: craftQueryKeys.workItems.all });
  qc.invalidateQueries({ queryKey: craftQueryKeys.nexus.all });
  qc.invalidateQueries({ queryKey: craftQueryKeys.notifications.all });
  qc.invalidateQueries({ queryKey: craftQueryKeys.meta() });
}

export function useModelCreate(model: string, workspaceId: string) {
  const sdk = useCraftSdk();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      sdk.orm.create(model, workspaceId, values),
    onSuccess: () => invalidateOrmRelated(qc, model),
  });
}

export function useModelWrite(model: string, workspaceId: string) {
  const sdk = useCraftSdk();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { id: string; values: Record<string, unknown> }) =>
      sdk.orm.write(model, args.id, workspaceId, args.values),
    onSuccess: () => invalidateOrmRelated(qc, model),
  });
}

export function useModelDelete(model: string, workspaceId: string) {
  const sdk = useCraftSdk();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => sdk.orm.unlink(model, id, workspaceId),
    onSuccess: () => invalidateOrmRelated(qc, model),
  });
}

export function useModelAction(model: string, workspaceId: string) {
  const sdk = useCraftSdk();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { id: string; action: string; params?: Record<string, unknown> }) =>
      sdk.orm.action(model, args.id, args.action, {
        workspaceId,
        ...(args.params ?? {}),
      }),
    onSuccess: () => invalidateOrmRelated(qc, model),
  });
}
