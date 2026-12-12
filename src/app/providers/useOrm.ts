import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { craftApi } from './apiClient';

export function useModelRecords(
  model: string | undefined,
  workspaceId: string,
  opts?: { search?: string; filters?: Record<string, string> }
) {
  return useQuery({
    queryKey: ['orm', model, workspaceId, opts?.search ?? '', opts?.filters ?? {}],
    queryFn: () =>
      craftApi.ormSearch(model!, {
        workspaceId,
        search: opts?.search,
        filters: opts?.filters,
      }),
    enabled: Boolean(model && workspaceId),
  });
}

function invalidateOrmRelated(qc: ReturnType<typeof useQueryClient>, model: string) {
  qc.invalidateQueries({ queryKey: ['orm', model] });
  qc.invalidateQueries({ queryKey: ['work-items'] });
  qc.invalidateQueries({ queryKey: ['nexus-events'] });
  qc.invalidateQueries({ queryKey: ['notifications'] });
  qc.invalidateQueries({ queryKey: ['meta'] });
}

export function useModelCreate(model: string, workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      craftApi.ormCreate(model, workspaceId, values),
    onSuccess: () => invalidateOrmRelated(qc, model),
  });
}

export function useModelWrite(model: string, workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { id: string; values: Record<string, unknown> }) =>
      craftApi.ormWrite(model, args.id, workspaceId, args.values),
    onSuccess: () => invalidateOrmRelated(qc, model),
  });
}

export function useModelDelete(model: string, workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => craftApi.ormUnlink(model, id, workspaceId),
    onSuccess: () => invalidateOrmRelated(qc, model),
  });
}

export function useModelAction(model: string, workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { id: string; action: string; params?: Record<string, unknown> }) =>
      craftApi.ormAction(model, args.id, args.action, {
        workspaceId,
        ...(args.params ?? {}),
      }),
    onSuccess: () => invalidateOrmRelated(qc, model),
  });
}
