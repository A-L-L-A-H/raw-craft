/**
 * The scope of a workspace.
 *
 * The workspace names the records it holds, so a caller that names a
 * workspace reaches only the records of that workspace. But the name of
 * a workspace is only a name — a caller may write any name at all.
 *
 * So the name is checked against the workspaces that exist, and a name
 * that is of no workspace is refused. Without that check a caller could
 * put a record into a workspace of its own making — a workspace where
 * nothing else reaches, so the record was written and nobody ever saw
 * it, and the body of the deliveries of that workspace was a secret
 * nobody had to keep.
 *
 * The rule was written out again in every one of those places, and the
 * copies did not agree about what a workspace of no workspace is: some
 * of them refused it and some of them did not. So the rule lives here,
 * and every route that names a workspace is held to it.
 */

/**
 * The outcome of naming a workspace.
 *
 * `ok` carries the workspace that was named. `refused` carries the reason
 * it was refused, and the code that says what kind of refusal it was.
 */
export type WorkspaceScope =
  | { ok: true; workspaceId: string }
  | {
      ok: false;
      reason: string;
      code: 'WORKSPACE_FORBIDDEN' | 'SYNC_TENANT_FORBIDDEN';
    };

/**
 * The workspace every plane writes to when no other is named.
 *
 * It is the workspace of the machine — the one that is there before
 * anybody says which one they mean.
 */
export const DEFAULT_WORKSPACE_ID = 'ws-studio-zero';

/**
 * Names the workspace a request means.
 *
 * An empty name is the workspace of the machine. A name that is of no
 * workspace is refused — so a caller cannot write into a workspace of
 * its own making.
 *
 * The known workspaces are the ones the caller passes in, because the
 * kernel does not know the database of the data plane.
 */
export function scopeWorkspace(
  requested: unknown,
  knownWorkspaceIds: readonly string[],
  options?: {
    defaultWorkspaceId?: string;
    refusalCode?: 'WORKSPACE_FORBIDDEN' | 'SYNC_TENANT_FORBIDDEN';
  }
): WorkspaceScope {
  const defaultWorkspaceId = options?.defaultWorkspaceId ?? DEFAULT_WORKSPACE_ID;
  const refusalCode = options?.refusalCode ?? 'WORKSPACE_FORBIDDEN';

  const asked = typeof requested === 'string' ? requested.trim() : '';
  if (!asked) {
    return { ok: true, workspaceId: defaultWorkspaceId };
  }
  if (!knownWorkspaceIds.includes(asked)) {
    return {
      ok: false,
      reason: `The workspace "${asked}" is not one of this workspace.`,
      code: refusalCode,
    };
  }
  return { ok: true, workspaceId: asked };
}
