import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GitBranch, Play, Plus, Save, ShieldAlert, Trash2 } from 'lucide-react';
import { craftQueryKeys, craftApi, type BrainTaskDto } from '@craft/sdk';
import {
  AccessibleSvgNode,
  CraftButton,
  CraftTextarea,
} from '@craft/ui';

interface VisualBrainDagEditorProps {
  onNotify: (msg: string) => void;
  onDispatchTask?: (task: BrainTaskDto) => void;
}

export function VisualBrainDagEditor({ onNotify, onDispatchTask }: VisualBrainDagEditorProps) {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string>('');
  const [taskId, setTaskId] = useState('TASK-007');
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState<BrainTaskDto['status']>('ready');
  const [priority, setPriority] = useState<BrainTaskDto['priority']>('P1');
  const [domain, setDomain] = useState('platform');
  const [worldSlug, setWorldSlug] = useState('crew-district');
  const [owner, setOwner] = useState('coding-agent');
  const [dependsOn, setDependsOn] = useState<string[]>([]);
  const [tagsText, setTagsText] = useState('forge-loom, local-first');
  const [bodyMarkdown, setBodyMarkdown] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const dagQuery = useQuery({
    queryKey: craftQueryKeys.controlPlane.brainDag(),
    queryFn: () => craftApi.getBrainDag(),
  });

  // The tasks are kept as they are, so the memo that reads them is not
  // rebuilt on every render.
  const tasks = useMemo(
    () => dagQuery.data?.index.tasks ?? [],
    [dagQuery.data?.index.tasks]
  );
  const graph = dagQuery.data?.graph;
  const readySet = new Set(graph?.readyQueue ?? []);

  // Compute topological column layout for SVG DAG
  const layout = useMemo(() => {
    const taskMap = new Map(tasks.map((t) => [t.id, t]));
    const depthMemo = new Map<string, number>();

    const getDepth = (id: string, stack = new Set<string>()): number => {
      if (depthMemo.has(id)) return depthMemo.get(id)!;
      if (stack.has(id)) return 0;
      stack.add(id);
      const t = taskMap.get(id);
      if (!t || t.dependsOn.length === 0) {
        depthMemo.set(id, 0);
        return 0;
      }
      const d = 1 + Math.max(...t.dependsOn.map((dep) => getDepth(dep, new Set(stack))));
      depthMemo.set(id, d);
      return d;
    };

    const columns = new Map<number, BrainTaskDto[]>();
    for (const t of tasks) {
      const col = getDepth(t.id);
      const arr = columns.get(col) ?? [];
      arr.push(t);
      columns.set(col, arr);
    }

    const positions = new Map<string, { x: number; y: number }>();
    const sortedCols = Array.from(columns.keys()).sort((a, b) => a - b);
    let maxY = 180;
    sortedCols.forEach((col, colIdx) => {
      const colTasks = columns.get(col) ?? [];
      colTasks.forEach((t, rowIdx) => {
        const x = 24 + colIdx * 230;
        const y = 26 + rowIdx * 78;
        positions.set(t.id, { x, y });
        maxY = Math.max(maxY, y + 72);
      });
    });

    const width = Math.max(700, 48 + Math.max(1, sortedCols.length) * 230);
    return { positions, width, height: maxY };
  }, [tasks]);

  const loadTaskIntoForm = (t: BrainTaskDto) => {
    setSelectedId(t.id);
    setTaskId(t.id);
    setTitle(t.title);
    setStatus(t.status);
    setPriority(t.priority);
    setDomain(t.domain);
    setWorldSlug(t.worldSlug);
    setOwner(t.owner);
    setDependsOn(t.dependsOn);
    setTagsText(t.tags.join(', '));
    setBodyMarkdown(t.bodySummary);
    setFormError(null);
  };

  const resetForNewTask = () => {
    const nextNum = tasks.length + 1;
    const nextId = `TASK-${String(nextNum).padStart(3, '0')}`;
    setSelectedId('');
    setTaskId(nextId);
    setTitle('');
    setStatus('ready');
    setPriority('P1');
    setDomain('platform');
    setWorldSlug('crew-district');
    setOwner('coding-agent');
    setDependsOn([]);
    setTagsText('forge-loom');
    setBodyMarkdown('');
    setFormError(null);
  };

  const upsertMutation = useMutation({
    mutationFn: () =>
      craftApi.upsertBrainTask({
        id: taskId.trim().toUpperCase(),
        title: title.trim(),
        status,
        priority,
        domain: domain.trim() || 'platform',
        worldSlug: worldSlug.trim() || 'mission-yard',
        owner: owner.trim() || 'coding-agent',
        dependsOn,
        tags: tagsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        bodyMarkdown: bodyMarkdown.trim() || undefined,
      }),
    onSuccess: (res) => {
      setFormError(null);
      setSelectedId(res.task.id);
      // The graph of the brain is read under the key of the control plane,
      // so the key of the forge loom did not reach it — and the graph kept
      // showing what it showed before the save.
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.controlPlane.brainDag() });
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      onNotify(`Saved /brain/tasks/${res.task.id}.md & recompiled DAG (checksum ${res.index.checksum.slice(0, 10)}).`);
    },
    onError: (err: Error) => {
      setFormError(err.message);
      onNotify(`Brain DAG rejected save: ${err.message}`);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => craftApi.deleteBrainTask(id),
    onSuccess: (res) => {
      setFormError(null);
      resetForNewTask();
      // The graph of the brain is read under the key of the control plane,
      // so the key of the forge loom did not reach it.
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.controlPlane.brainDag() });
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      onNotify(`Deleted /brain/tasks/${res.deletedId}.md and recompiled DAG.`);
    },
    onError: (err: Error) => {
      setFormError(err.message);
      onNotify(`Delete failed: ${err.message}`);
    },
  });

  const toggleDep = (depId: string) => {
    if (depId === taskId.trim().toUpperCase()) return;
    setDependsOn((prev) =>
      prev.includes(depId) ? prev.filter((d) => d !== depId) : [...prev, depId]
    );
  };

  const selectedTaskObj = tasks.find((t) => t.id === selectedId) ?? null;

  return (
    <div data-testid="forge-brain-dag-editor" className="space-y-5">
      {/* Header Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[var(--craft-border)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--craft-hairline)] bg-[var(--craft-surface-alt)] font-mono">
        <div className="p-3">
          <div className="text-[10px] uppercase text-[var(--craft-muted)]">Markdown Tasks</div>
          <div className="text-lg font-extrabold tabular-nums text-[var(--craft-text)]">
            {dagQuery.data?.index.stats.totalTasks ?? 0}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[10px] uppercase text-[var(--craft-muted)]">Ready Queue</div>
          <div className="text-xs font-bold text-[var(--craft-status-pass)] mt-1 truncate">
            {graph?.readyQueue.join(', ') || 'All done / blocked'}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[10px] uppercase text-[var(--craft-muted)]">Dependency Cycles</div>
          <div className="text-lg font-extrabold tabular-nums text-[var(--craft-text)]">
            {graph?.cycles.length ?? 0}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[10px] uppercase text-[var(--craft-muted)]">Brain Checksum</div>
          <div className="text-xs font-bold text-signal mt-1 truncate">
            {dagQuery.data?.index.checksum.slice(0, 14) ?? '—'}
          </div>
        </div>
      </div>

      {/* Visual Interactive DAG Canvas */}
      <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)]">
        <div className="px-3.5 py-2 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-hairline)] flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px]">
          <span className="font-bold uppercase tracking-wider text-[var(--craft-text)] inline-flex items-center gap-1.5">
            <GitBranch className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
            <span>Interactive Brain Dependency DAG (Click Any Node to Edit / Dispatch)</span>
          </span>
          <CraftButton variant="paper" size="sm" onClick={resetForNewTask}>
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Markdown Task</span>
          </CraftButton>
        </div>

        <div className="p-2.5">
          <svg
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            className="w-full h-auto block"
            role="img"
            aria-label="Internal Brain Task Dependency DAG"
          >
            <defs>
              <marker id="dagArrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
                <polygon points="0 0, 7 3.5, 0 7" fill="var(--craft-accent)" />
              </marker>
            </defs>

            {/* Directed Dependency Edges: dep -> task */}
            {(graph?.edges ?? []).map((edge, idx) => {
              const depPos = layout.positions.get(edge.to);
              const taskPos = layout.positions.get(edge.from);
              if (!depPos || !taskPos) return null;
              const x1 = depPos.x + 190;
              const y1 = depPos.y + 28;
              const x2 = taskPos.x;
              const y2 = taskPos.y + 28;
              const midX = (x1 + x2) / 2;
              return (
                <path
                  key={`${edge.from}-${edge.to}-${idx}`}
                  d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke="var(--craft-accent)"
                  strokeWidth="1.5"
                  opacity="0.75"
                  markerEnd="url(#dagArrow)"
                />
              );
            })}

            {/* Task Nodes */}
            {tasks.map((t) => {
              const pos = layout.positions.get(t.id);
              if (!pos) return null;
              const isSelected = selectedId === t.id;
              const isReady = readySet.has(t.id);
              const stroke = isSelected
                ? 'var(--craft-accent)'
                : t.status === 'done'
                  ? 'var(--craft-status-pass)'
                  : isReady
                    ? 'var(--craft-accent)'
                    : 'var(--craft-border)';
              return (
                <AccessibleSvgNode
                  key={t.id}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  label={`${t.id} task`}
                  onActivate={() => loadTaskIntoForm(t)}
                >
                  <rect
                    width="190"
                    height="56"
                    fill={isSelected ? 'var(--craft-surface-alt)' : 'var(--craft-surface)'}
                    stroke={stroke}
                    strokeWidth={isSelected ? 2.2 : 1.3}
                  />
                  <text
                    x="10"
                    y="18"
                    fill={t.status === 'done' ? 'var(--craft-status-pass)' : 'var(--craft-accent)'}
                    fontSize="10"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    [{t.priority}] {t.id}
                  </text>
                  <text
                    x="180"
                    y="18"
                    textAnchor="end"
                    fill="var(--craft-muted)"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {t.status.toUpperCase()}
                  </text>
                  <text
                    x="10"
                    y="38"
                    fill="var(--craft-text)"
                    fontSize="11"
                    fontWeight="600"
                    fontFamily="Public Sans, sans-serif"
                  >
                    {t.title.length > 24 ? `${t.title.slice(0, 23)}…` : t.title}
                  </text>
                </AccessibleSvgNode>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Direct Markdown CRUD Editor */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          upsertMutation.mutate();
        }}
        className="border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] p-4 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--craft-hairline)] pb-2.5">
          <div className="font-mono text-[11px] font-bold uppercase text-[var(--craft-text)]">
            {selectedId ? `Editing /brain/tasks/${selectedId}.md` : 'Create New Brain Task Markdown'}
          </div>
          <div className="flex items-center gap-2">
            {selectedTaskObj && onDispatchTask && (
              <CraftButton
                type="button"
                variant="acid"
                size="sm"
                onClick={() => onDispatchTask(selectedTaskObj)}
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Dispatch to Forge Loom</span>
              </CraftButton>
            )}
            {selectedId && (
              <CraftButton
                type="button"
                variant="paper"
                size="sm"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(selectedId)}
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Delete Task</span>
              </CraftButton>
            )}
            <CraftButton
              type="submit"
              variant="primary"
              size="sm"
              disabled={upsertMutation.isPending || !title.trim()}
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{upsertMutation.isPending ? 'Compiling…' : 'Save Markdown & Recompile DAG'}</span>
            </CraftButton>
          </div>
        </div>

        {formError && (
          <div
            data-testid="brain-dag-error"
            className="border border-red-500/50 bg-red-500/10 px-3 py-2 font-mono text-xs text-red-500 flex items-center gap-2"
          >
            <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 font-mono text-xs">
          <label className="md:col-span-2 space-y-1 block">
            <span className="text-[10px] uppercase text-[var(--craft-muted)]">Task ID</span>
            <input
              type="text"
              required
              value={taskId}
              onChange={(e) => setTaskId(e.target.value)}
              placeholder="TASK-007"
              className="w-full px-2.5 py-1.5 bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)]"
            />
          </label>
          <label className="md:col-span-5 space-y-1 block">
            <span className="text-[10px] uppercase text-[var(--craft-muted)]">Task Title</span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Harden Rust Ratatui patch rollback shortcut"
              className="w-full px-2.5 py-1.5 bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)] font-sans"
            />
          </label>
          <label className="md:col-span-2 space-y-1 block">
            <span className="text-[10px] uppercase text-[var(--craft-muted)]">Status</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as BrainTaskDto['status'])}
              className="w-full px-2.5 py-1.5 bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)]"
            >
              <option value="backlog">backlog</option>
              <option value="ready">ready</option>
              <option value="in_progress">in_progress</option>
              <option value="review">review</option>
              <option value="blocked">blocked</option>
              <option value="done">done</option>
            </select>
          </label>
          <label className="md:col-span-1 space-y-1 block">
            <span className="text-[10px] uppercase text-[var(--craft-muted)]">Prio</span>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as BrainTaskDto['priority'])}
              className="w-full px-2 py-1.5 bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)]"
            >
              <option value="P0">P0</option>
              <option value="P1">P1</option>
              <option value="P2">P2</option>
              <option value="P3">P3</option>
            </select>
          </label>
          <label className="md:col-span-2 space-y-1 block">
            <span className="text-[10px] uppercase text-[var(--craft-muted)]">World Slug</span>
            <input
              type="text"
              value={worldSlug}
              onChange={(e) => setWorldSlug(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)]"
            />
          </label>
        </div>

        {/* Actionable Dependency Toggle Buttons (Cycle-Validated on Save) */}
        <div className="space-y-1.5">
          <div className="font-mono text-[10px] uppercase text-[var(--craft-muted)]">
            Depends On (Toggle Upstream Dependencies — Cycles Automatically Rejected)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {tasks
              .filter((t) => t.id !== taskId.trim().toUpperCase())
              .map((t) => {
                const active = dependsOn.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleDep(t.id)}
                    className={`px-2.5 py-1 font-mono text-[11px] border cursor-pointer transition-colors ${
                      active
                        ? 'border-signal bg-signal text-ink font-bold'
                        : 'border-[var(--craft-border)] bg-[var(--craft-surface)] text-[var(--craft-text)] hover:border-signal'
                    }`}
                  >
                    {t.id}
                  </button>
                );
              })}
          </div>
        </div>

        <label className="block space-y-1 font-mono text-xs">
          <span className="text-[10px] uppercase text-[var(--craft-muted)]">
            Objective / Markdown Notes
          </span>
          <CraftTextarea
            rows={2}
            value={bodyMarkdown}
            onChange={(e) => setBodyMarkdown(e.target.value)}
            placeholder="Write acceptance criteria or architectural notes stored verbatim in /brain/tasks/*.md…"
            className="w-full p-2.5 bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)] font-sans text-xs"
          />
        </label>
      </form>
    </div>
  );
}
