import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  CheckCircle2,
  GitCompare,
  Layers,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { CraftButton, CraftTextarea } from '@craft/ui';
import { craftQueryKeys, craftApi,
  type PatchBatchDto,
  type StagedPatchDto, } from '@craft/sdk';

interface SplitDiffRow {
  leftNum: number | null;
  leftText: string;
  leftKind: 'same' | 'removed' | 'empty';
  rightNum: number | null;
  rightText: string;
  rightKind: 'same' | 'added' | 'empty';
}

interface BatchEditDraft {
  /**
   * The identity of the draft.
   *
   * The list is keyed by the number of the draft — so when one draft was
   * removed, the one after it took its place, and the text that was typed
   * into the one that was removed stayed on the screen in the one that
   * took its place.
   */
  id: string;
  filePath: string;
  oldSnippet: string;
  newSnippet: string;
  rationale: string;
}

function buildSideBySideRows(beforeContent: string, afterContent: string): SplitDiffRow[] {
  const beforeLines = beforeContent ? beforeContent.split('\n') : [];
  const afterLines = afterContent ? afterContent.split('\n') : [];
  const maxLen = Math.max(beforeLines.length, afterLines.length);
  const rows: SplitDiffRow[] = [];

  for (let i = 0; i < Math.min(maxLen, 220); i += 1) {
    const left = beforeLines[i];
    const right = afterLines[i];
    if (left === right) {
      rows.push({
        leftNum: i + 1,
        leftText: left ?? '',
        leftKind: 'same',
        rightNum: i + 1,
        rightText: right ?? '',
        rightKind: 'same',
      });
    } else {
      rows.push({
        leftNum: left !== undefined ? i + 1 : null,
        leftText: left ?? '',
        leftKind: left !== undefined ? 'removed' : 'empty',
        rightNum: right !== undefined ? i + 1 : null,
        rightText: right ?? '',
        rightKind: right !== undefined ? 'added' : 'empty',
      });
    }
  }
  return rows;
}

const createEmptyDraft = (): BatchEditDraft => ({
  id: `draft-${Math.random().toString(36).slice(2, 10)}`,
  filePath: '',
  oldSnippet: '',
  newSnippet: '',
  rationale: '',
});

export function SplitDiffTimeTravel({
  patches,
  batches = [],
  onNotify,
}: {
  patches: StagedPatchDto[];
  batches?: PatchBatchDto[];
  onNotify: (msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);

  const [showBatchComposer, setShowBatchComposer] = useState(false);
  const [batchTitle, setBatchTitle] = useState('');
  const [draftEdits, setDraftEdits] = useState<BatchEditDraft[]>([
    createEmptyDraft(),
    createEmptyDraft(),
  ]);

  const selectedPatch = useMemo(() => {
    if (!patches.length) return null;
    return patches.find((p) => p.id === selectedId) ?? patches[0];
  }, [patches, selectedId]);

  const splitRows = useMemo(() => {
    if (!selectedPatch) return [];
    if (selectedPatch.beforeContent !== undefined || selectedPatch.afterContent !== undefined) {
      return buildSideBySideRows(selectedPatch.beforeContent ?? '', selectedPatch.afterContent ?? '');
    }
    return [];
  }, [selectedPatch]);

  const approveMutation = useMutation({
    mutationFn: (id: string) => craftApi.approveCodingAgentPatch(id),
    onSuccess: (res) => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      if (res.autoRolledBack) {
        onNotify(`Auto-Verify failed — ${res.patch.filePath} automatically rolled back to exact pre-apply snapshot.`);
      } else {
        onNotify(`Patch ${res.patch.id} approved, applied, and passed Auto-Verify gates.`);
      }
    },
    onError: (err: Error) => {
      setActionError(err.message);
      onNotify(`Approval blocked: ${err.message}`);
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) => craftApi.rejectCodingAgentPatch(id),
    onSuccess: (res) => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      onNotify(`Patch ${res.patch.id} rejected.`);
    },
    onError: (err: Error) => {
      setActionError(err.message);
      onNotify(`Reject failed: ${err.message}`);
    },
  });

  const rollbackMutation = useMutation({
    mutationFn: (id: string) =>
      craftApi.rollbackCodingAgentPatch(id, '1-click time-travel rollback from Forge Loom workbench'),
    onSuccess: (res) => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      onNotify(`Restored ${res.patch.filePath} from SQLite snapshot (${res.patch.beforeHash ?? 'sealed'}).`);
    },
    onError: (err: Error) => {
      setActionError(err.message);
      onNotify(`Rollback failed: ${err.message}`);
    },
  });

  const stageBatchMutation = useMutation({
    mutationFn: () => {
      const validEdits = draftEdits
        .filter((e) => e.filePath.trim())
        .map((e) => ({
          filePath: e.filePath.trim(),
          oldSnippet: e.oldSnippet,
          newSnippet: e.newSnippet,
          rationale: e.rationale.trim() || batchTitle.trim() || 'Atomic multi-file refactor edit',
        }));
      return craftApi.stagePatchBatch({
        title: batchTitle.trim() || 'Atomic multi-file refactor batch',
        subAgent: 'coder',
        edits: validEdits,
      });
    },
    onSuccess: (res) => {
      setBatchError(null);
      setShowBatchComposer(false);
      setBatchTitle('');
      setDraftEdits([createEmptyDraft(), createEmptyDraft()]);
      if (res.patches[0]?.id) {
        setSelectedId(res.patches[0].id);
      }
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      onNotify(
        `Staged atomic batch ${res.batch.id} (${res.batch.filePaths.length} files) awaiting collective approval.`
      );
    },
    onError: (err: Error) => {
      setBatchError(err.message);
      onNotify(`Stage batch failed: ${err.message}`);
    },
  });

  const approveBatchMutation = useMutation({
    mutationFn: (batchId: string) => craftApi.approvePatchBatch(batchId),
    onSuccess: (res) => {
      setBatchError(null);
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      if (res.autoRolledBack) {
        onNotify(
          `Batch ${res.batch.id} failed Auto-Verify — all ${res.batch.filePaths.length} files rolled back collectively.`
        );
      } else {
        onNotify(
          `Batch ${res.batch.id} (${res.batch.filePaths.length} files) applied atomically and passed all verify gates.`
        );
      }
    },
    onError: (err: Error) => {
      setBatchError(err.message);
      onNotify(`Atomic batch approval blocked: ${err.message}`);
    },
  });

  const rejectBatchMutation = useMutation({
    mutationFn: (batchId: string) => craftApi.rejectPatchBatch(batchId),
    onSuccess: (res) => {
      setBatchError(null);
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      onNotify(`Batch ${res.batch.id} rejected (${res.batch.filePaths.length} child patches).`);
    },
    onError: (err: Error) => {
      setBatchError(err.message);
      onNotify(`Batch reject failed: ${err.message}`);
    },
  });

  const rollbackBatchMutation = useMutation({
    mutationFn: (batchId: string) =>
      craftApi.rollbackPatchBatch(batchId, '1-click collective rollback from Forge Loom workbench'),
    onSuccess: (res) => {
      setBatchError(null);
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      onNotify(
        `Collective rollback restored all ${res.batch.filePaths.length} files from batch ${res.batch.id}.`
      );
    },
    onError: (err: Error) => {
      setBatchError(err.message);
      onNotify(`Batch rollback failed: ${err.message}`);
    },
  });

  const statusColor = (status: StagedPatchDto['status']) => {
    if (status === 'applied') return 'text-[var(--craft-status-pass)]';
    if (status === 'pending_approval') return 'text-signal';
    if (status === 'rolled_back_auto' || status === 'rejected') return 'text-[var(--craft-status-fail)]';
    return 'text-[var(--craft-muted)]';
  };

  const updateDraft = (index: number, patch: Partial<BatchEditDraft>) => {
    setDraftEdits((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  return (
    <div data-testid="forge-diff-time-travel" className="space-y-5">
      {/* TOP STRIP: ATOMIC MULTI-FILE PATCH BATCHES */}
      <div
        data-testid="forge-atomic-batches"
        className="border border-[var(--craft-border)] bg-[var(--craft-surface)]"
      >
        <div className="px-3.5 py-2.5 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-border)] flex flex-wrap items-center justify-between gap-2">
          <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-text)] inline-flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
            <span>
              Atomic Multi-File Patch Batches ({batches.length}) · All-or-Nothing Policy Guard &amp; Collective Rollback
            </span>
          </div>
          <CraftButton
            variant="primary"
            size="sm"
            data-testid="toggle-batch-composer-btn"
            onClick={() => {
              setShowBatchComposer((v) => !v);
              setBatchError(null);
            }}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showBatchComposer ? 'Close Batch Composer' : 'Stage Multi-File Batch'}</span>
          </CraftButton>
        </div>

        {batchError && (
          <div className="px-4 py-2.5 border-b border-red-500/40 bg-red-500/10 font-mono text-xs text-red-500 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{batchError}</span>
          </div>
        )}

        {showBatchComposer && (
          <form
            data-testid="atomic-batch-composer"
            onSubmit={(e) => {
              e.preventDefault();
              stageBatchMutation.mutate();
            }}
            className="p-4 border-b border-[var(--craft-border)] bg-[var(--craft-surface-alt)] space-y-3"
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <label className="flex-1 min-w-[240px] block space-y-1 font-mono text-xs">
                <span className="text-[10px] uppercase text-[var(--craft-muted)]">
                  Atomic Batch Title
                </span>
                <input
                  type="text"
                  required
                  value={batchTitle}
                  onChange={(e) => setBatchTitle(e.target.value)}
                  placeholder="e.g. Sync DTO contract across gateway and client"
                  className="w-full px-2.5 py-1.5 bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)] font-sans"
                />
              </label>

              <CraftButton
                type="button"
                variant="paper"
                size="sm"
                onClick={() => setDraftEdits((prev) => [...prev, createEmptyDraft()])}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add File Edit</span>
              </CraftButton>
            </div>

            <div className="space-y-2.5">
              {draftEdits.map((draft, idx) => (
                <div
                  key={draft.id}
                  className="border border-[var(--craft-hairline)] bg-[var(--craft-surface)] p-3 space-y-2 font-mono text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase text-signal">
                      File Edit #{idx + 1}
                    </span>
                    {draftEdits.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraftEdits((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-[var(--craft-muted)] hover:text-red-500 cursor-pointer p-0.5"
                        aria-label={`Remove edit ${idx + 1}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <input
                      type="text"
                      required={idx === 0}
                      value={draft.filePath}
                      onChange={(e) => updateDraft(idx, { filePath: e.target.value })}
                      placeholder="Relative file path (e.g. docs/notes.md)"
                      className="px-2.5 py-1.5 bg-[var(--craft-surface-alt)] border border-[var(--craft-border)] text-[var(--craft-text)]"
                    />
                    <input
                      type="text"
                      value={draft.rationale}
                      onChange={(e) => updateDraft(idx, { rationale: e.target.value })}
                      placeholder="Surgical edit rationale"
                      className="px-2.5 py-1.5 bg-[var(--craft-surface-alt)] border border-[var(--craft-border)] text-[var(--craft-text)] font-sans"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <CraftTextarea
                      rows={2}
                      value={draft.oldSnippet}
                      onChange={(e) => updateDraft(idx, { oldSnippet: e.target.value })}
                      placeholder="Exact old snippet to replace (leave empty to overwrite/create)"
                      className="p-2 bg-[var(--craft-surface-alt)] border border-[var(--craft-border)] text-[var(--craft-text)] text-[11px]"
                    />
                    <CraftTextarea
                      rows={2}
                      value={draft.newSnippet}
                      onChange={(e) => updateDraft(idx, { newSnippet: e.target.value })}
                      placeholder="Replacement snippet"
                      className="p-2 bg-[var(--craft-surface-alt)] border border-[var(--craft-border)] text-[var(--craft-text)] text-[11px]"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="font-mono text-[10.5px] text-[var(--craft-muted)]">
                Pre-flight Policy Guard validates every file before any byte is written.
              </span>
              <CraftButton
                type="submit"
                variant="primary"
                size="sm"
                disabled={stageBatchMutation.isPending}
              >
                {stageBatchMutation.isPending ? 'Staging Batch…' : 'Stage Atomic Batch'}
              </CraftButton>
            </div>
          </form>
        )}

        {batches.length === 0 ? (
          <div className="px-4 py-3 font-mono text-xs text-[var(--craft-muted)]">
            No multi-file atomic batches staged yet. Use{' '}
            <strong className="text-[var(--craft-text)]">Stage Multi-File Batch</strong> or invoke the Coder Sub-Agent&apos;s{' '}
            <code className="text-signal">propose_batch_edits</code> tool to group cross-file refactors under a single transaction.
          </div>
        ) : (
          <div className="divide-y divide-[var(--craft-hairline)]">
            {batches.map((batch) => (
              <div
                key={batch.id}
                data-testid={`atomic-batch-row-${batch.id}`}
                className="px-4 py-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-mono text-xs font-bold text-[var(--craft-text)] flex flex-wrap items-center gap-2">
                      <span>{batch.title}</span>
                      <span className={`uppercase ${statusColor(batch.status)}`}>
                        [{batch.status.replace(/_/g, ' ')}]
                      </span>
                    </div>
                    <div className="font-mono text-[10.5px] text-[var(--craft-muted)]">
                      {batch.id} · {batch.filePaths.length} file(s) · sub-agent {batch.subAgent}
                      {batch.verifyResults.length > 0
                        ? ` · ${batch.verifyResults.filter((v) => v.ok).length}/${batch.verifyResults.length} gates passed`
                        : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {batch.status === 'pending_approval' && (
                      <>
                        <CraftButton
                          variant="primary"
                          size="sm"
                          disabled={approveBatchMutation.isPending}
                          onClick={() => approveBatchMutation.mutate(batch.id)}
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {approveBatchMutation.isPending
                              ? 'Applying Atomically…'
                              : 'Approve Batch'}
                          </span>
                        </CraftButton>
                        <CraftButton
                          variant="paper"
                          size="sm"
                          disabled={rejectBatchMutation.isPending}
                          onClick={() => rejectBatchMutation.mutate(batch.id)}
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Reject</span>
                        </CraftButton>
                      </>
                    )}
                    {batch.status === 'applied' && (
                      <CraftButton
                        variant="acid"
                        size="sm"
                        disabled={rollbackBatchMutation.isPending}
                        onClick={() => rollbackBatchMutation.mutate(batch.id)}
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {rollbackBatchMutation.isPending
                            ? 'Rolling Back All…'
                            : 'Collective Rollback'}
                        </span>
                      </CraftButton>
                    )}
                  </div>
                </div>

                {/* Clickable child file jump buttons */}
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px]">
                  {batch.filePaths.map((fp, idx) => {
                    const childPatchId = batch.patchIds[idx];
                    const active = childPatchId && selectedPatch?.id === childPatchId;
                    return (
                      <button
                        key={`${batch.id}-${fp}-${idx}`}
                        type="button"
                        onClick={() => {
                          if (childPatchId) setSelectedId(childPatchId);
                        }}
                        className={`px-2 py-0.5 border cursor-pointer transition-colors ${
                          active
                            ? 'border-signal bg-signal text-ink font-bold'
                            : 'border-[var(--craft-border)] bg-[var(--craft-surface-alt)] text-[var(--craft-text)] hover:border-signal'
                        }`}
                      >
                        {fp}
                      </button>
                    );
                  })}
                </div>

                {batch.rollbackReason && (
                  <div className="font-mono text-[11px] text-signal">
                    COLLECTIVE ROLLBACK RECEIPT: {batch.rollbackReason}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MAIN 12-COLUMN SPLIT DIFF LEDGER & VIEWER */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Persistent SQLite Patch Ledger */}
        <div className="lg:col-span-4 border border-[var(--craft-border)] bg-[var(--craft-surface)]">
          <div className="px-3.5 py-2.5 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-border)] font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-muted)] flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5">
              <GitCompare className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
              <span>SQLite Patch Ledger ({patches.length})</span>
            </span>
          </div>

          {patches.length === 0 ? (
            <div className="p-4 space-y-2 font-mono text-xs text-[var(--craft-muted)]">
              <p className="text-[var(--craft-text)] font-semibold">No patches staged yet.</p>
              <p>
                Launch a Coding Agent session, stage an Atomic Batch above, or open{' '}
                <strong>Code Explorer</strong> to stage a surgical diff and test Policy Guard, Auto-Verify, and 1-Click Rollback.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--craft-hairline)] max-h-[540px] overflow-y-auto">
              {patches.map((p) => {
                const active = selectedPatch?.id === p.id;
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(p.id);
                        setActionError(null);
                      }}
                      className={`w-full text-left px-3.5 py-3 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--craft-surface-alt)]'
                          : 'hover:bg-[var(--craft-surface-alt)]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                        <span className="font-bold text-[var(--craft-text)] truncate">
                          {p.filePath}
                        </span>
                        <span className={`font-bold uppercase shrink-0 ${statusColor(p.status)}`}>
                          {p.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--craft-muted)] truncate mt-1">
                        {p.rationale}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--craft-muted)] mt-1 flex items-center justify-between gap-2">
                        <span className="truncate">
                          {p.subAgent} · {p.id}
                          {p.batchId ? ` · ${p.batchId}` : ''}
                        </span>
                        <span className="shrink-0">
                          {p.policyEval ? (p.policyEval.allowed ? 'SEALED' : 'BLOCKED') : 'UNCHECKED'}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Right: Side-by-Side Split Diff Viewer & Time-Travel Actions */}
        <div className="lg:col-span-8 border border-[var(--craft-border)] bg-[var(--craft-surface)] flex flex-col">
          {!selectedPatch ? (
            <div className="p-8 text-center font-mono text-xs text-[var(--craft-muted)]">
              Select a staged, applied, or rolled-back patch on the left to inspect its side-by-side split diff and verification receipts.
            </div>
          ) : (
            <>
              <div className="px-4 py-3 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-border)] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="font-mono text-xs font-bold text-[var(--craft-text)] break-all">
                    {selectedPatch.filePath}
                  </div>
                  <div className="font-mono text-[10.5px] text-[var(--craft-muted)]">
                    Patch {selectedPatch.id}
                    {selectedPatch.batchId ? ` · Batch ${selectedPatch.batchId}` : ''} · Snapshot SHA{' '}
                    {selectedPatch.beforeHash ?? 'n/a'} ·{' '}
                    <strong className={statusColor(selectedPatch.status)}>
                      {selectedPatch.status.toUpperCase()}
                    </strong>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {selectedPatch.status === 'pending_approval' && (
                    <>
                      <CraftButton
                        variant="primary"
                        size="sm"
                        disabled={approveMutation.isPending}
                        onClick={() => approveMutation.mutate(selectedPatch.id)}
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {approveMutation.isPending ? 'Verifying…' : 'Approve & Auto-Verify'}
                        </span>
                      </CraftButton>
                      <CraftButton
                        variant="paper"
                        size="sm"
                        disabled={rejectMutation.isPending}
                        onClick={() => rejectMutation.mutate(selectedPatch.id)}
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </CraftButton>
                    </>
                  )}

                  {selectedPatch.status === 'applied' && (
                    <CraftButton
                      variant="acid"
                      size="sm"
                      disabled={rollbackMutation.isPending}
                      onClick={() => rollbackMutation.mutate(selectedPatch.id)}
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {rollbackMutation.isPending ? 'Restoring…' : 'Rollback Patch'}
                      </span>
                    </CraftButton>
                  )}
                </div>
              </div>

              {actionError && (
                <div className="px-4 py-2.5 border-b border-red-500/40 bg-red-500/10 font-mono text-xs text-red-500 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{actionError}</span>
                </div>
              )}

              {/* Policy Guard Seal + Rollback Reason */}
              {selectedPatch.policyEval && (
                <div className="px-4 py-2.5 border-b border-[var(--craft-hairline)] font-mono text-[11px] flex flex-wrap items-center justify-between gap-2 bg-[var(--craft-surface)]">
                  <span className="inline-flex items-center gap-1.5">
                    {selectedPatch.policyEval.allowed ? (
                      <ShieldCheck className="w-3.5 h-3.5 text-[var(--craft-status-pass)]" aria-hidden="true" />
                    ) : (
                      <ShieldAlert className="w-3.5 h-3.5 text-[var(--craft-status-fail)]" aria-hidden="true" />
                    )}
                    <strong className={selectedPatch.policyEval.allowed ? 'text-[var(--craft-status-pass)]' : 'text-[var(--craft-status-fail)]'}>
                      POLICY {selectedPatch.policyEval.allowed ? 'SEALED' : 'BLOCKED'}
                    </strong>
                    <span className="text-[var(--craft-muted)]">
                      · {selectedPatch.policyEval.diffLineCount} diff lines · evaluation {selectedPatch.policyEval.evaluationHash}
                    </span>
                  </span>
                  {selectedPatch.policyEval.violations.length > 0 && (
                    <span className="text-[var(--craft-status-fail)]">{selectedPatch.policyEval.violations.join(' | ')}</span>
                  )}
                  {selectedPatch.policyEval.warnings.length > 0 && selectedPatch.policyEval.violations.length === 0 && (
                    <span className="text-signal">{selectedPatch.policyEval.warnings[0]}</span>
                  )}
                </div>
              )}

              {selectedPatch.rollbackReason && (
                <div className="px-4 py-2 border-b border-[var(--craft-hairline)] bg-signal/10 font-mono text-[11px] text-signal">
                  TIME-TRAVEL RECEIPT: {selectedPatch.rollbackReason}
                </div>
              )}

              {/* Side-by-Side Split Diff Table */}
              <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
                {splitRows.length > 0 ? (
                  <table className="w-full border-collapse font-mono text-[11px] leading-relaxed">
                    <thead>
                      <tr className="border-b border-[var(--craft-hairline)] bg-[var(--craft-surface-alt)] text-[10px] uppercase text-[var(--craft-muted)]">
                        <th className="px-2 py-1.5 w-10 text-right border-r border-[var(--craft-hairline)]">#</th>
                        <th className="px-2.5 py-1.5 w-1/2 text-left border-r border-[var(--craft-border)]">
                          Before (SQLite Snapshot)
                        </th>
                        <th className="px-2 py-1.5 w-10 text-right border-r border-[var(--craft-hairline)]">#</th>
                        <th className="px-2.5 py-1.5 w-1/2 text-left">After (Proposed / Applied)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {splitRows.map((row, idx) => (
                        <tr key={idx} className="border-b border-[var(--craft-hairline)]/40">
                          <td className="px-2 py-0.5 text-right text-[var(--craft-muted)] select-none tabular-nums border-r border-[var(--craft-hairline)]">
                            {row.leftNum ?? ''}
                          </td>
                          <td
                            className={`px-2.5 py-0.5 whitespace-pre-wrap break-all border-r border-[var(--craft-border)] ${
                              row.leftKind === 'removed'
                                ? 'bg-red-500/15 text-red-700 dark:text-red-300'
                                : 'text-[var(--craft-text)]'
                            }`}
                          >
                            {row.leftText}
                          </td>
                          <td className="px-2 py-0.5 text-right text-[var(--craft-muted)] select-none tabular-nums border-r border-[var(--craft-hairline)]">
                            {row.rightNum ?? ''}
                          </td>
                          <td
                            className={`px-2.5 py-0.5 whitespace-pre-wrap break-all ${
                              row.rightKind === 'added'
                                ? 'bg-[var(--craft-status-pass-bg)] text-[var(--craft-status-pass)]'
                                : 'text-[var(--craft-text)]'
                            }`}
                          >
                            {row.rightText}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <pre className="p-4 font-mono text-[11px] overflow-x-auto text-[var(--craft-text)]">
                    {selectedPatch.unifiedDiff}
                  </pre>
                )}
              </div>

              {/* Auto-Verify Gate Receipts */}
              {selectedPatch.verifyResults && selectedPatch.verifyResults.length > 0 && (
                <div className="border-t border-[var(--craft-border)] bg-[var(--craft-surface-alt)] px-4 py-3 space-y-2">
                  <div className="font-mono text-[10px] font-bold uppercase text-[var(--craft-muted)]">
                    Auto-Verify Gate Receipts ({selectedPatch.verifyResults.length})
                  </div>
                  <div className="divide-y divide-[var(--craft-hairline)] border border-[var(--craft-hairline)] bg-[var(--craft-surface)] font-mono text-[11px]">
                    {selectedPatch.verifyResults.map((vr, idx) => (
                      <div key={idx} className="px-3 py-2 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5">
                          <CheckCircle2
                            className={`w-3.5 h-3.5 ${vr.ok ? 'text-[var(--craft-status-pass)]' : 'text-[var(--craft-status-fail)]'}`}
                            aria-hidden="true"
                          />
                          <strong className="text-[var(--craft-text)]">{vr.check}</strong>
                          <span className="text-[var(--craft-muted)]">· {vr.label}</span>
                        </span>
                        <span className="tabular-nums text-[var(--craft-muted)]">
                          {vr.ok ? 'PASS' : `FAIL (exit ${vr.exitCode})`} · {vr.durationMs}ms
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
