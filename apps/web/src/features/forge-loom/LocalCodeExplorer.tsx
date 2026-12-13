import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileCode2, Folder, GitPullRequest, Pin, Search } from 'lucide-react';
import { craftQueryKeys, craftApi } from '@craft/sdk';
import {
  CraftButton,
  CraftTextarea,
} from '@craft/ui';

interface LocalCodeExplorerProps {
  pinnedFiles: string[];
  onTogglePin: (filePath: string) => void;
  onPatchStaged: () => void;
  onNotify: (msg: string) => void;
}

export function LocalCodeExplorer({
  pinnedFiles,
  onTogglePin,
  onPatchStaged,
  onNotify,
}: LocalCodeExplorerProps) {
  const queryClient = useQueryClient();
  const [currentDir, setCurrentDir] = useState('apps/coding-agent/ts-cli/src');
  const [selectedFile, setSelectedFile] = useState('apps/coding-agent/ts-cli/src/policyGuard.ts');
  const [grepQuery, setGrepQuery] = useState('');
  const [activeGrep, setActiveGrep] = useState('');
  const [showStageForm, setShowStageForm] = useState(false);
  const [oldSnippet, setOldSnippet] = useState('');
  const [newSnippet, setNewSnippet] = useState('');
  const [rationale, setRationale] = useState('Surgical update staged from Code Explorer');

  const treeQuery = useQuery({
    queryKey: craftQueryKeys.forgeLoom.explorerTree(currentDir),
    queryFn: () => craftApi.explorerTree(currentDir),
  });

  const fileQuery = useQuery({
    queryKey: craftQueryKeys.forgeLoom.explorerFile(selectedFile),
    queryFn: () => craftApi.explorerReadFile(selectedFile, 1, 220),
    enabled: Boolean(selectedFile),
  });

  const grepQueryRes = useQuery({
    queryKey: craftQueryKeys.forgeLoom.explorerGrep(activeGrep),
    queryFn: () => craftApi.explorerGrep(activeGrep, '.'),
    enabled: Boolean(activeGrep),
  });

  const stageMutation = useMutation({
    mutationFn: () =>
      craftApi.stageCodingAgentPatch({
        filePath: selectedFile,
        oldSnippet,
        newSnippet,
        rationale,
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.controlPlane.all });
      setShowStageForm(false);
      setOldSnippet('');
      setNewSnippet('');
      onNotify(`Staged patch ${res.patch.id} on ${res.patch.filePath} (Policy: ${res.patch.policyEval?.allowed ? 'SEALED' : 'BLOCKED'}).`);
      onPatchStaged();
    },
    onError: (err: Error) => onNotify(`Patch staging failed: ${err.message}`),
  });

  const isPinned = pinnedFiles.includes(selectedFile);
  const lines = fileQuery.data?.content ? fileQuery.data.content.split('\n') : [];

  const goParentDir = () => {
    if (currentDir === '.' || !currentDir.includes('/')) {
      setCurrentDir('.');
      return;
    }
    const parts = currentDir.split('/');
    parts.pop();
    setCurrentDir(parts.join('/') || '.');
  };

  return (
    <div data-testid="forge-code-explorer" className="space-y-4">
      {/* Workspace Grep Bar & Quick Directories */}
      <div className="border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] p-3 flex flex-wrap items-center justify-between gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setActiveGrep(grepQuery.trim());
          }}
          className="flex items-center gap-2 flex-1 min-w-[260px]"
        >
          <Search className="w-3.5 h-3.5 text-[var(--craft-muted)] shrink-0" aria-hidden="true" />
          <input
            type="text"
            value={grepQuery}
            onChange={(e) => setGrepQuery(e.target.value)}
            placeholder="Search symbol or text across workspace (sandboxed grep)…"
            className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)] focus:outline-none focus:border-signal"
          />
          <CraftButton type="submit" variant="primary" size="sm">
            Search
          </CraftButton>
          {activeGrep && (
            <CraftButton
              type="button"
              variant="paper"
              size="sm"
              onClick={() => {
                setGrepQuery('');
                setActiveGrep('');
              }}
            >
              Clear
            </CraftButton>
          )}
        </form>

        <div className="flex items-center gap-1.5 font-mono text-[10.5px]">
          {['.', 'apps/coding-agent/ts-cli/src', 'packages/brain-engine/src', 'brain/tasks', 'contracts'].map((dir) => (
            <button
              key={dir}
              type="button"
              onClick={() => setCurrentDir(dir)}
              className={`px-2 py-1 border cursor-pointer transition-colors ${
                currentDir === dir
                  ? 'border-signal text-signal font-bold bg-[var(--craft-surface)]'
                  : 'border-[var(--craft-hairline)] text-[var(--craft-muted)] hover:text-[var(--craft-text)]'
              }`}
            >
              {dir === '.' ? 'root' : dir.split('/')[0]}
            </button>
          ))}
        </div>
      </div>

      {/* Grep Results Drawer */}
      {activeGrep && (
        <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)]">
          <div className="px-3.5 py-2 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-hairline)] font-mono text-[10.5px] font-bold uppercase text-signal">
            Grep Matches for "{activeGrep}" ({grepQueryRes.data?.matches.length ?? 0})
          </div>
          <div className="divide-y divide-[var(--craft-hairline)] max-h-44 overflow-y-auto font-mono text-[11px]">
            {(grepQueryRes.data?.matches ?? []).length === 0 ? (
              <div className="p-3 text-[var(--craft-muted)]">No matches found.</div>
            ) : (
              (grepQueryRes.data?.matches ?? []).map((m, idx) => (
                <button
                  key={`${m.filePath}-${m.line}-${idx}`}
                  type="button"
                  onClick={() => setSelectedFile(m.filePath)}
                  className="w-full text-left px-3 py-1.5 hover:bg-[var(--craft-surface-alt)] flex items-center justify-between gap-3 cursor-pointer"
                >
                  <span className="truncate">
                    <strong className="text-signal">{m.filePath}:{m.line}</strong>{' '}
                    <span className="text-[var(--craft-muted)]">{m.preview}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Main Split: Tree + Line-Numbered Reader */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 border border-[var(--craft-border)] bg-[var(--craft-surface)]">
          <div className="px-3 py-2 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-border)] flex items-center justify-between gap-2 font-mono text-[10.5px]">
            <span className="font-bold text-[var(--craft-text)] truncate">{currentDir}</span>
            {currentDir !== '.' && (
              <button
                type="button"
                onClick={goParentDir}
                className="text-signal font-bold hover:underline cursor-pointer shrink-0"
              >
                .. Up
              </button>
            )}
          </div>
          <ul className="divide-y divide-[var(--craft-hairline)] max-h-[480px] overflow-y-auto font-mono text-[11.5px]">
            {(treeQuery.data?.entries ?? []).map((entry) => {
              const isFileSelected = entry.kind === 'file' && entry.path === selectedFile;
              return (
                <li key={entry.path}>
                  <button
                    type="button"
                    onClick={() => {
                      if (entry.kind === 'dir') {
                        setCurrentDir(entry.path);
                      } else {
                        setSelectedFile(entry.path);
                      }
                    }}
                    className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 cursor-pointer ${
                      isFileSelected
                        ? 'bg-[var(--craft-surface-alt)] text-signal font-bold'
                        : 'hover:bg-[var(--craft-surface-alt)]/60 text-[var(--craft-text)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0 truncate">
                      {entry.kind === 'dir' ? (
                        <Folder className="w-3.5 h-3.5 text-signal shrink-0" aria-hidden="true" />
                      ) : (
                        <FileCode2 className="w-3.5 h-3.5 text-[var(--craft-muted)] shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate">{entry.path.split('/').pop()}</span>
                    </span>
                    {entry.sizeBytes !== undefined && (
                      <span className="text-[10px] text-[var(--craft-muted)] tabular-nums shrink-0">
                        {(entry.sizeBytes / 1024).toFixed(1)}KB
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="lg:col-span-8 border border-[var(--craft-border)] bg-[var(--craft-surface)] flex flex-col">
          <div className="px-3.5 py-2.5 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-border)] flex flex-wrap items-center justify-between gap-2">
            <div className="font-mono text-xs font-bold text-[var(--craft-text)] truncate">
              {selectedFile}
              {fileQuery.data && (
                <span className="text-[10.5px] font-normal text-[var(--craft-muted)] ml-2 tabular-nums">
                  ({fileQuery.data.totalLines} lines)
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <CraftButton
                variant={isPinned ? 'acid' : 'paper'}
                size="sm"
                onClick={() => onTogglePin(selectedFile)}
              >
                <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isPinned ? 'Pinned to Context' : 'Pin to Context'}</span>
              </CraftButton>
              <CraftButton
                variant="primary"
                size="sm"
                onClick={() => setShowStageForm((v) => !v)}
              >
                <GitPullRequest className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Stage Surgical Patch</span>
              </CraftButton>
            </div>
          </div>

          {showStageForm && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                stageMutation.mutate();
              }}
              className="p-3.5 border-b border-[var(--craft-border)] bg-[var(--craft-surface-alt)] space-y-2.5"
            >
              <div className="font-mono text-[10.5px] font-bold uppercase text-signal">
                Stage Surgical Patch on {selectedFile} (Evaluated by Policy Guard → Split Diff Queue)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[var(--craft-muted)]">
                    Exact Existing Snippet
                  </span>
                  <CraftTextarea
                    rows={3}
                    required
                    value={oldSnippet}
                    onChange={(e) => setOldSnippet(e.target.value)}
                    placeholder="Paste exact lines from file below…"
                    className="w-full p-2 font-mono text-[11px] bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[var(--craft-muted)]">
                    Replacement Snippet
                  </span>
                  <CraftTextarea
                    rows={3}
                    required
                    value={newSnippet}
                    onChange={(e) => setNewSnippet(e.target.value)}
                    placeholder="Replacement lines…"
                    className="w-full p-2 font-mono text-[11px] bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)]"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={rationale}
                  onChange={(e) => setRationale(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)]"
                />
                <CraftButton type="submit" variant="primary" size="sm" disabled={stageMutation.isPending}>
                  {stageMutation.isPending ? 'Staging…' : 'Stage Patch'}
                </CraftButton>
              </div>
            </form>
          )}

          <div className="overflow-auto max-h-[480px] font-mono text-[11.5px] leading-relaxed">
            {fileQuery.isLoading ? (
              <div className="p-4 text-[var(--craft-muted)]">Loading file…</div>
            ) : fileQuery.error ? (
              <div className="p-4 text-red-500">{(fileQuery.error as Error).message}</div>
            ) : (
              <table className="w-full border-collapse">
                <tbody>
                  {lines.map((line, idx) => (
                    <tr key={idx} className="hover:bg-[var(--craft-surface-alt)]/50">
                      <td className="px-2.5 py-0.5 w-11 text-right text-[var(--craft-muted)] select-none tabular-nums border-r border-[var(--craft-hairline)]">
                        {(fileQuery.data?.startLine ?? 1) + idx}
                      </td>
                      <td className="px-3 py-0.5 whitespace-pre text-[var(--craft-text)]">
                        {line}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
