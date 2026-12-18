import { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Compass,
  GitBranch,
  Layers,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import { useTheme } from '@craft/theme';
import { craftQueryKeys, craftApi } from '@craft/sdk';
import { AccessibleSvgNode } from '@craft/ui';
import {
  buildEcosystemGraph,
  getSubWorldWorkflowByCode,
  GRAPH_HEIGHT,
  GRAPH_WIDTH,
  NEXUS_CENTER,
  SUBWORLD_WORKFLOW_CHAINS,
  type EcosystemNode,
} from '../ecosystemGraph';
import {
  getAnyBellumWorldBySlug,
  getExpansionWorldBySlug,
  getSubWorldsForParent,
} from '@craft/kernel';
import {
  CONTINENTS,
  getWorldBySlug,
  type ContinentId,
  type WorldSlug,
} from '@craft/kernel';
import { getWorldAccessPolicy } from '@craft/kernel';
import type { NexusEventRecord } from '@craft/kernel';
import { CraftButton } from '@craft/ui';

interface EcosystemGraphSceneProps {
  workspaceId: string;
  workspaceName: string;
  enabledWorlds: string[];
  progressiveMode: 'focused' | 'full-99';
  nexusEvents: NexusEventRecord[];
  initialFocusSlug?: string;
  onSelectWorld: (slug: string) => void;
  onSelectContinent: (id: ContinentId) => void;
  onToggleProgressiveMode: (mode: 'focused' | 'full-99') => void;
  onOpenNexus: () => void;
  onReturnUniverse: () => void;
}

export function EcosystemGraphScene({
  workspaceId,
  workspaceName,
  enabledWorlds,
  progressiveMode,
  nexusEvents,
  initialFocusSlug,
  onSelectWorld,
  onSelectContinent,
  onToggleProgressiveMode,
  onOpenNexus,
  onReturnUniverse,
}: EcosystemGraphSceneProps) {
  const { resolved } = useTheme();
  const isLight = resolved === 'light';
  const graph = useMemo(() => buildEcosystemGraph(), []);

  const bellumOverviewQuery = useQuery({
    queryKey: craftQueryKeys.bellum.overview(workspaceId),
    queryFn: () => craftApi.getBellumOverview(workspaceId),
    staleTime: 15_000,
  });

  const recordCounts = bellumOverviewQuery.data?.recordCounts ?? {};
  const itemCounts = bellumOverviewQuery.data?.itemCounts ?? {};

  const [continentFilter, setContinentFilter] = useState<'all' | ContinentId>('all');
  const [workflowCode, setWorkflowCode] = useState<string>('B');
  const [sensitivityOnly, setSensitivityOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSlug, setSelectedSlug] = useState<string>(
    initialFocusSlug && graph.nodeMap.has(initialFocusSlug) ? initialFocusSlug : 'billing-mint'
  );
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);

  // Pan & Zoom state
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragState = useRef<{ dragging: boolean; sx: number; sy: number; ox: number; oy: number }>({
    dragging: false,
    sx: 0,
    sy: 0,
    ox: 0,
    oy: 0,
  });

  const enabledSet = useMemo(() => new Set(enabledWorlds), [enabledWorlds]);
  const activeWorkflow = useMemo(
    () => (workflowCode ? getSubWorldWorkflowByCode(workflowCode) : undefined),
    [workflowCode]
  );

  const workflowNodeSet = useMemo(() => {
    const s = new Set<string>();
    if (activeWorkflow) {
      for (const step of activeWorkflow.steps) s.add(step.worldSlug);
    }
    return s;
  }, [activeWorkflow]);

  const workflowEdges = useMemo(() => {
    if (!activeWorkflow) return [];
    const pairs: Array<{ from: EcosystemNode; to: EcosystemNode; stepIdx: number }> = [];
    for (let i = 0; i < activeWorkflow.steps.length - 1; i += 1) {
      const a = graph.nodeMap.get(activeWorkflow.steps[i].worldSlug);
      const b = graph.nodeMap.get(activeWorkflow.steps[i + 1].worldSlug);
      if (a && b) pairs.push({ from: a, to: b, stepIdx: i });
    }
    return pairs;
  }, [activeWorkflow, graph.nodeMap]);

  const pulseEdges = useMemo(() => {
    const out: Array<{ id: string; from: EcosystemNode; to: EcosystemNode; summary: string }> = [];
    for (const ev of nexusEvents.slice(0, 6)) {
      const a = graph.nodeMap.get(ev.fromWorldSlug);
      const b = graph.nodeMap.get(ev.toWorldSlug);
      if (a && b && a.slug !== b.slug) {
        out.push({ id: ev.id, from: a, to: b, summary: ev.summary });
      }
    }
    return out;
  }, [nexusEvents, graph.nodeMap]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return new Set<string>();
    const s = new Set<string>();
    for (const n of graph.nodes) {
      if (
        n.name.toLowerCase().includes(q) ||
        n.number.includes(q) ||
        n.slug.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q)
      ) {
        s.add(n.slug);
      }
    }
    return s;
  }, [graph.nodes, searchQuery]);

  const selectedNode = graph.nodeMap.get(selectedSlug) ?? graph.nodes[0];
  const selectedExpansion = getExpansionWorldBySlug(selectedNode.slug);
  const selectedPrimary = getWorldBySlug(selectedNode.slug);
  const selectedParent = selectedNode.parentSlug ? getWorldBySlug(selectedNode.parentSlug) : null;
  const selectedChildren =
    selectedNode.tier === 'primary' ? getSubWorldsForParent(selectedNode.slug as WorldSlug) : [];
  const selectedPolicy = getWorldAccessPolicy(selectedNode.slug);

  const selectedConnected = useMemo(() => {
    const slugs = selectedExpansion
      ? selectedExpansion.neighborSlugs
      : selectedPrimary
        ? selectedPrimary.neighborRelationships
        : [];
    return slugs
      .map((s) => getAnyBellumWorldBySlug(s))
      .filter((w): w is NonNullable<typeof w> => Boolean(w));
  }, [selectedExpansion, selectedPrimary]);

  const isNodeActiveInPack = (node: EcosystemNode): boolean => {
    if (progressiveMode === 'full-99') return true;
    const targetPrimary = node.tier === 'primary' ? node.slug : node.parentSlug;
    return targetPrimary ? enabledSet.has(targetPrimary) : true;
  };

  const isNodeHighlighted = (node: EcosystemNode): boolean => {
    if (continentFilter !== 'all' && node.continent !== continentFilter) return false;
    if (sensitivityOnly && node.accessTier === 'standard') return false;
    if (searchQuery.trim() && !searchMatches.has(node.slug)) return false;
    return true;
  };

  const resetCamera = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  const zoomBy = (delta: number) => {
    setScale((prev) => Math.max(0.6, Math.min(2.4, Number((prev + delta).toFixed(2)))));
  };

  const bgCanvas = isLight ? '#F3EFE6' : '#101217';
  const inkStroke = isLight ? '#181A20' : '#ECEBE4';
  const subtleStroke = isLight ? '#D4CCBC' : '#262B37';

  return (
    <main
      data-testid="ecosystem-graph-scene"
      className="h-[calc(100dvh-50px)] min-h-0 bg-[var(--craft-canvas)] text-[var(--craft-text)] flex flex-col overflow-hidden"
    >
      {/* TOP EDITORIAL BLUEPRINT CONTROL STRIP */}
      <header className="px-4 sm:px-6 py-2.5 bg-[var(--craft-surface)] border-b border-[var(--craft-border)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#FF6A24]">
              99 BELLUM
            </span>
            <h1 className="font-display text-base sm:text-lg font-extrabold tracking-tight">
              Living Ecosystem Constellation
            </h1>
          </div>

          <span className="hidden lg:inline font-mono text-[11px] text-[var(--craft-muted)]">
            {workspaceName} · 27 Primary · 72 Expansion · 1 Nexus
          </span>
        </div>

        {/* Interactive Graph Filters */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Continent Filter */}
          <div
            role="group"
            aria-label="Filter constellation by continent"
            className="inline-flex border border-[var(--craft-border)] font-mono text-[10.5px]"
          >
            <button
              type="button"
              onClick={() => setContinentFilter('all')}
              className={`px-2 py-1 cursor-pointer ${
                continentFilter === 'all'
                  ? 'bg-[var(--craft-text)] text-[var(--craft-surface)] font-bold'
                  : 'text-[var(--craft-muted)] hover:text-[var(--craft-text)]'
              }`}
            >
              All 99
            </button>
            {CONTINENTS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setContinentFilter(c.id)}
                className={`px-2 py-1 border-l border-[var(--craft-hairline)] cursor-pointer ${
                  continentFilter === c.id
                    ? 'bg-[#FF6A24] text-[#101217] font-bold'
                    : 'text-[var(--craft-muted)] hover:text-[var(--craft-text)]'
                }`}
              >
                {c.roman}
              </button>
            ))}
          </div>

          {/* Workflow A–J Cable Tracer */}
          <label className="inline-flex items-center gap-1.5 font-mono text-[10.5px] max-w-full min-w-0">
            <GitBranch className="w-3.5 h-3.5 text-[#FF6A24] shrink-0" aria-hidden="true" />
            <select
              aria-label="Trace Sub-World Workflow A-J"
              value={workflowCode}
              onChange={(e) => setWorkflowCode(e.target.value)}
              className="px-2 py-1 max-w-full min-w-0 truncate bg-[var(--craft-surface-alt)] border border-[var(--craft-border)] text-[var(--craft-text)] font-mono text-[10.5px]"
            >
              <option value="">No Workflow Trace</option>
              {SUBWORLD_WORKFLOW_CHAINS.map((wf) => (
                <option key={wf.code} value={wf.code}>
                  WF-{wf.code}: {wf.name}
                </option>
              ))}
            </select>
          </label>

          {/* Sensitivity RBAC Toggle */}
          <button
            type="button"
            onClick={() => setSensitivityOnly((v) => !v)}
            className={`px-2.5 py-1 border font-mono text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
              sensitivityOnly
                ? 'border-[#FF6A24] bg-[#FF6A24] text-[#101217]'
                : 'border-[var(--craft-border)] text-[var(--craft-text)] hover:border-[#FF6A24]'
            }`}
          >
            <Lock className="w-3 h-3" aria-hidden="true" />
            <span>Sensitive RBAC</span>
          </button>

          {/* Progressive Mode Toggle */}
          <div
            role="group"
            aria-label="Progressive Expansion Mode"
            className="inline-flex border border-[var(--craft-border)] font-mono text-[10.5px]"
          >
            <button
              type="button"
              onClick={() => onToggleProgressiveMode('focused')}
              className={`px-2 py-1 cursor-pointer ${
                progressiveMode === 'focused'
                  ? 'bg-[#D9F04A] text-[#101217] font-bold'
                  : 'text-[var(--craft-muted)] hover:text-[var(--craft-text)]'
              }`}
            >
              Focused Pack
            </button>
            <button
              type="button"
              onClick={() => onToggleProgressiveMode('full-99')}
              className={`px-2 py-1 border-l border-[var(--craft-hairline)] cursor-pointer ${
                progressiveMode === 'full-99'
                  ? 'bg-[#D9F04A] text-[#101217] font-bold'
                  : 'text-[var(--craft-muted)] hover:text-[var(--craft-text)]'
              }`}
            >
              Full 99
            </button>
          </div>

          {/* Search Jump */}
          <div className="relative w-full sm:w-auto">
            <Search
              className="w-3.5 h-3.5 text-[var(--craft-muted)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                const q = e.target.value.trim().toLowerCase();
                if (q.length >= 2) {
                  const first = graph.nodes.find(
                    (n) =>
                      n.name.toLowerCase().includes(q) ||
                      n.number === q ||
                      n.slug.toLowerCase().includes(q)
                  );
                  if (first) setSelectedSlug(first.slug);
                }
              }}
              placeholder="Find world 01–99…"
              className="w-full sm:w-44 pl-7 pr-2 py-1 text-xs font-mono bg-[var(--craft-surface-alt)] border border-[var(--craft-hairline)] text-[var(--craft-text)] focus:outline-none focus:border-[#FF6A24]"
            />
          </div>
        </div>
      </header>

      {/* MAIN ASYMMETRIC SPLIT: 72% LIVE CONSTELLATION CANVAS + 28% INSPECTOR DRAWER */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* INTERACTIVE SVG CONSTELLATION VIEWPORT */}
        <section
          aria-label="Interactive 99-World Constellation Canvas"
          className="relative flex-1 min-h-0 overflow-hidden craft-blueprint-grid select-none"
          style={{ backgroundColor: bgCanvas }}
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button, g[data-node="true"]')) return;
            dragState.current = {
              dragging: true,
              sx: e.clientX,
              sy: e.clientY,
              ox: offset.x,
              oy: offset.y,
            };
          }}
          onPointerMove={(e) => {
            if (!dragState.current.dragging) return;
            setOffset({
              x: dragState.current.ox + (e.clientX - dragState.current.sx),
              y: dragState.current.oy + (e.clientY - dragState.current.sy),
            });
          }}
          onPointerUp={() => {
            dragState.current.dragging = false;
          }}
          onPointerLeave={() => {
            dragState.current.dragging = false;
          }}
          onWheel={(e) => {
            e.preventDefault();
            zoomBy(e.deltaY > 0 ? -0.1 : 0.1);
          }}
        >
          {/* Floating Camera Controls (Bottom Left) */}
          <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1 bg-[var(--craft-surface)] border border-[var(--craft-border)] p-1 font-mono text-xs">
            <button
              type="button"
              onClick={() => zoomBy(0.2)}
              aria-label="Zoom in constellation"
              className="p-1.5 hover:bg-[var(--craft-surface-alt)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 tabular-nums text-[11px] text-[var(--craft-muted)]">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => zoomBy(-0.2)}
              aria-label="Zoom out constellation"
              className="p-1.5 hover:bg-[var(--craft-surface-alt)] cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={resetCamera}
              aria-label="Reset camera"
              className="p-1.5 border-l border-[var(--craft-hairline)] hover:bg-[var(--craft-surface-alt)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Workflow Active Legend Strip (Top Left) */}
          {activeWorkflow && (
            <div className="absolute top-3 left-4 z-20 max-w-md bg-[var(--craft-surface)]/95 border border-[var(--craft-border)] px-3 py-2 font-mono text-[10.5px] space-y-1">
              <div className="text-[#FF6A24] font-bold uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                <span>WF-{activeWorkflow.code} · {activeWorkflow.name}</span>
              </div>
              <div className="text-[var(--craft-muted)] leading-snug">
                {activeWorkflow.steps
                  .map((s) => {
                    const n = graph.nodeMap.get(s.worldSlug);
                    return n ? `${n.number} ${n.shortName}` : s.worldSlug;
                  })
                  .join(' → ')}
              </div>
            </div>
          )}

          {/* SVG CONSTELLATION MAP */}
          <svg
            viewBox={`0 0 ${GRAPH_WIDTH} ${GRAPH_HEIGHT}`}
            className="w-full h-full block cursor-grab active:cursor-grabbing"
            role="img"
            aria-label="CRAFT 99 Bellum Living Ecosystem Graph"
          >
            <g transform={`translate(${offset.x}, ${offset.y}) translate(${NEXUS_CENTER.x}, ${NEXUS_CENTER.y}) scale(${scale}) translate(${-NEXUS_CENTER.x}, ${-NEXUS_CENTER.y})`}>
              {/* Architectural Orbital Reference Rings */}
              <circle
                cx={NEXUS_CENTER.x}
                cy={NEXUS_CENTER.y}
                r={248}
                fill="none"
                stroke={subtleStroke}
                strokeWidth="1.2"
                strokeDasharray="6 6"
              />
              <circle
                cx={NEXUS_CENTER.x}
                cy={NEXUS_CENTER.y}
                r={398}
                fill="none"
                stroke={subtleStroke}
                strokeWidth="0.9"
                strokeDasharray="3 7"
              />
              <circle
                cx={NEXUS_CENTER.x}
                cy={NEXUS_CENTER.y}
                r={468}
                fill="none"
                stroke={subtleStroke}
                strokeWidth="0.9"
                strokeDasharray="2 8"
              />

              {/* Continent Sector Labels */}
              {graph.continentLabels.map((lbl) => (
                <AccessibleSvgNode
                  key={lbl.id}
                  label={`${lbl.id} continent`}
                  onActivate={() => onSelectContinent(lbl.id)}
                >
                  <text
                    x={lbl.x}
                    y={lbl.y}
                    textAnchor="middle"
                    fill={lbl.color}
                    fontFamily="JetBrains Mono, monospace"
                    fontSize="11"
                    fontWeight="800"
                    letterSpacing="0.14em"
                  >
                    {lbl.roman} · {lbl.name.toUpperCase()}
                  </text>
                </AccessibleSvgNode>
              ))}

              {/* Structural Spokes: Nexus Spine + Parent-Child + Subtle Bridges */}
              {graph.edges.map((edge) => {
                if (edge.kind === 'nexus-spine') {
                  const target = graph.nodeMap.get(edge.to);
                  if (!target) return null;
                  const dimmed = continentFilter !== 'all' && edge.continent !== continentFilter;
                  return (
                    <line
                      key={edge.id}
                      x1={NEXUS_CENTER.x}
                      y1={NEXUS_CENTER.y}
                      x2={target.x}
                      y2={target.y}
                      stroke={subtleStroke}
                      strokeWidth="1.15"
                      opacity={dimmed ? 0.15 : 0.7}
                    />
                  );
                }

                const from = graph.nodeMap.get(edge.from);
                const to = graph.nodeMap.get(edge.to);
                if (!from || !to) return null;

                if (edge.kind === 'parent-child') {
                  const isSelectedSpoke =
                    from.slug === selectedSlug || to.slug === selectedSlug;
                  const dimmed = continentFilter !== 'all' && edge.continent !== continentFilter;
                  return (
                    <line
                      key={edge.id}
                      x1={from.x}
                      y1={from.y}
                      x2={to.x}
                      y2={to.y}
                      stroke={isSelectedSpoke ? '#FF6A24' : subtleStroke}
                      strokeWidth={isSelectedSpoke ? 2.2 : 1}
                      opacity={dimmed ? 0.12 : isSelectedSpoke ? 0.95 : 0.65}
                    />
                  );
                }

                // Cross-world neighbor bridges: show strongly when connected to selected/hovered node
                const activeBridge =
                  from.slug === selectedSlug ||
                  to.slug === selectedSlug ||
                  from.slug === hoveredSlug ||
                  to.slug === hoveredSlug;
                if (!activeBridge) return null;

                const midX = (from.x + to.x) / 2 + (NEXUS_CENTER.x - (from.x + to.x) / 2) * 0.25;
                const midY = (from.y + to.y) / 2 + (NEXUS_CENTER.y - (from.y + to.y) / 2) * 0.25;
                return (
                  <path
                    key={edge.id}
                    d={`M ${from.x} ${from.y} Q ${midX} ${midY} ${to.x} ${to.y}`}
                    fill="none"
                    stroke="#D9F04A"
                    strokeWidth="1.8"
                    strokeDasharray="6 4"
                    opacity="0.9"
                  />
                );
              })}

              {/* Active Workflow A–J Operational Cable Trace */}
              {workflowEdges.map(({ from, to, stepIdx }) => {
                const mx = (from.x + to.x) / 2 + (NEXUS_CENTER.x - (from.x + to.x) / 2) * 0.3;
                const my = (from.y + to.y) / 2 + (NEXUS_CENTER.y - (from.y + to.y) / 2) * 0.3;
                return (
                  <g key={`wf-${from.slug}-${to.slug}-${stepIdx}`}>
                    <path
                      d={`M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`}
                      fill="none"
                      stroke="#FF6A24"
                      strokeWidth="3.2"
                      strokeDasharray="10 6"
                      opacity="0.95"
                    />
                    <circle cx={mx} cy={my} r="8" fill="#101217" stroke="#FF6A24" strokeWidth="1.5" />
                    <text
                      x={mx}
                      y={my + 3.5}
                      textAnchor="middle"
                      fill="#D9F04A"
                      fontFamily="JetBrains Mono, monospace"
                      fontSize="9"
                      fontWeight="800"
                    >
                      {stepIdx + 1}
                    </text>
                  </g>
                );
              })}

              {/* Recent Live Nexus Transaction Pulses */}
              {pulseEdges.map((p) => (
                <path
                  key={`pulse-${p.id}`}
                  d={`M ${p.from.x} ${p.from.y} Q ${NEXUS_CENTER.x} ${NEXUS_CENTER.y} ${p.to.x} ${p.to.y}`}
                  fill="none"
                  stroke="#D9F04A"
                  strokeWidth="1.4"
                  opacity="0.55"
                />
              ))}

              {/* CENTER: THE NEXUS CORE */}
              <AccessibleSvgNode
                data-node="true"
                label="Open the Nexus core"
                onActivate={onOpenNexus}
              >
                <circle
                  cx={NEXUS_CENTER.x}
                  cy={NEXUS_CENTER.y}
                  r="48"
                  fill={isLight ? '#181A20' : '#181B22'}
                  stroke="#FF6A24"
                  strokeWidth="3"
                />
                <circle
                  cx={NEXUS_CENTER.x}
                  cy={NEXUS_CENTER.y}
                  r="38"
                  fill="none"
                  stroke="#D9F04A"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                />
                <text
                  x={NEXUS_CENTER.x}
                  y={NEXUS_CENTER.y - 3}
                  textAnchor="middle"
                  fill="#FAF8F2"
                  fontFamily="Bricolage Grotesque, sans-serif"
                  fontSize="13"
                  fontWeight="800"
                >
                  NEXUS
                </text>
                <text
                  x={NEXUS_CENTER.x}
                  y={NEXUS_CENTER.y + 13}
                  textAnchor="middle"
                  fill="#D9F04A"
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="8.5"
                  fontWeight="700"
                >
                  99 WORLDS
                </text>
              </AccessibleSvgNode>

              {/* ALL 99 WORLD NODES (27 Primary Hubs + 72 Expansion Satellites) */}
              {graph.nodes.map((node) => {
                const isSelected = node.slug === selectedSlug;
                const isWfNode = workflowNodeSet.has(node.slug);
                const isHighlighted = isNodeHighlighted(node);
                const isPackActive = isNodeActiveInPack(node);
                const isPrimary = node.tier === 'primary';
                const radius = isPrimary ? 16 : 11;

                const opacity = !isHighlighted ? 0.16 : isPackActive || isSelected || isWfNode ? 1 : 0.42;
                const fill = isSelected
                  ? '#FF6A24'
                  : isWfNode
                    ? '#D9F04A'
                    : isPrimary
                      ? isLight
                        ? '#FAF8F2'
                        : '#1E222C'
                      : isLight
                        ? '#EFEAE0'
                        : '#151821';
                const stroke = isSelected
                  ? inkStroke
                  : isWfNode
                    ? '#101217'
                    : node.accessTier === 'privileged'
                      ? '#FF6A24'
                      : isPrimary
                        ? node.accentColor
                        : subtleStroke;

                return (
                  <AccessibleSvgNode
                    key={node.slug}
                    data-node="true"
                    data-testid={`graph-node-${node.slug}`}
                    transform={`translate(${node.x}, ${node.y})`}
                    opacity={opacity}
                    label={`${node.slug} world`}
                    onActivate={() => setSelectedSlug(node.slug)}
                    onDoubleClick={() => onSelectWorld(node.slug)}
                    onMouseEnter={() => setHoveredSlug(node.slug)}
                    onMouseLeave={() => setHoveredSlug(null)}
                  >
                    {isSelected && (
                      <circle
                        r={radius + 6}
                        fill="none"
                        stroke="#FF6A24"
                        strokeWidth="2"
                        strokeDasharray="4 3"
                      />
                    )}
                    <circle
                      r={radius}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isSelected || isPrimary ? 2.2 : 1.3}
                    />
                    <text
                      y={3.5}
                      textAnchor="middle"
                      fill={isSelected || isWfNode ? '#101217' : inkStroke}
                      fontFamily="JetBrains Mono, monospace"
                      fontSize={isPrimary ? '10' : '8.5'}
                      fontWeight="800"
                    >
                      {node.number}
                    </text>

                    {/* Show crisp world name label for Primary, Selected, Hovered, or Active Workflow nodes */}
                    {(isPrimary || isSelected || hoveredSlug === node.slug || isWfNode) && (
                      <text
                        y={radius + 12}
                        textAnchor="middle"
                        fill={isSelected ? '#FF6A24' : inkStroke}
                        fontFamily="JetBrains Mono, monospace"
                        fontSize={isSelected ? '10' : '8.5'}
                        fontWeight={isSelected ? '800' : '700'}
                      >
                        {node.shortName}
                      </text>
                    )}
                  </AccessibleSvgNode>
                );
              })}
            </g>
          </svg>
        </section>

        {/* RIGHT ASYMMETRIC WORLD INSPECTOR DRAWER */}
        <aside
          data-testid="graph-inspector-drawer"
          aria-label="Selected world ecosystem inspector"
          className="w-full lg:w-[368px] shrink-0 bg-[var(--craft-surface)] border-t lg:border-t-0 lg:border-l border-[var(--craft-border)] p-5 flex flex-col justify-between gap-5 overflow-y-auto"
        >
          <div className="space-y-4">
            {/* Accession & Tier */}
            <div className="space-y-1.5 border-b border-[var(--craft-hairline)] pb-4">
              <div className="font-mono text-[10.5px] font-bold uppercase tracking-[0.12em] text-[var(--craft-muted)]">
                <span>WORLD {selectedNode.number} / 99</span>
                <span aria-hidden="true"> · </span>
                <span className="uppercase">{selectedNode.tier}</span>
                <span aria-hidden="true"> · </span>
                <span className={selectedPolicy.sensitivity !== 'standard' ? 'text-[#FF6A24]' : ''}>
                  RBAC: {selectedPolicy.sensitivity}
                </span>
              </div>

              <h2 className="font-display text-2xl font-extrabold tracking-tight text-[var(--craft-text)]">
                {selectedNode.name}
              </h2>

              <p className="text-xs text-[var(--craft-muted)] leading-relaxed">
                {selectedExpansion?.description ?? selectedPrimary?.description}
              </p>
            </div>

            {/* Live SQLite Telemetry (Zero-Pill Tabular Grid) */}
            <div className="grid grid-cols-2 gap-3 border-b border-[var(--craft-hairline)] pb-4 font-mono">
              <div>
                <div className="text-[10px] uppercase text-[var(--craft-muted)]">SQLite Ledger Rows</div>
                <div className="text-xl font-extrabold tabular-nums text-[#FF6A24] mt-0.5">
                  {/* The count is only shown when it was read. */}
                  {recordCounts[selectedNode.slug] ?? 0}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-[var(--craft-muted)]">Queued Work Items</div>
                <div className="text-xl font-extrabold tabular-nums text-[var(--craft-text)] mt-0.5">
                  {itemCounts[selectedNode.slug] ?? 0}
                </div>
              </div>
            </div>

            {/* Hierarchy Links: Parent or Child Sub-Worlds */}
            {selectedParent && (
              <div className="space-y-1.5">
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--craft-muted)]">
                  Canonical Parent Primary World
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSlug(selectedParent.slug)}
                  className="w-full text-left px-3 py-2 border border-[var(--craft-hairline)] hover:border-[#FF6A24] font-mono text-xs flex items-center justify-between cursor-pointer"
                >
                  <span>
                    <strong className="text-[#FF6A24] mr-1.5">{selectedParent.number}</strong>
                    {selectedParent.name}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--craft-muted)]" />
                </button>
              </div>
            )}

            {selectedChildren.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--craft-muted)]">
                  99-Bellum Satellite Sub-Worlds ({selectedChildren.length})
                </div>
                <div className="divide-y divide-[var(--craft-hairline)] border border-[var(--craft-hairline)]">
                  {selectedChildren.map((ch) => (
                    <button
                      key={ch.slug}
                      type="button"
                      onClick={() => setSelectedSlug(ch.slug)}
                      className="w-full text-left px-3 py-2 hover:bg-[var(--craft-surface-alt)] font-mono text-xs flex items-center justify-between cursor-pointer"
                    >
                      <span>
                        <strong className="text-[#FF6A24] mr-1.5">{ch.number}</strong>
                        {ch.name.replace(/^The\s+/i, '')}
                      </span>
                      <span className="text-[10px] text-[var(--craft-muted)] tabular-nums">
                        {recordCounts[ch.slug] ?? 0} rows
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Connected Ecosystem Bridges */}
            {selectedConnected.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--craft-muted)]">
                  Connected 99-Bellum Bridges
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedConnected.map((nb) => (
                    <button
                      key={nb.slug}
                      type="button"
                      onClick={() => setSelectedSlug(nb.slug)}
                      className="px-2 py-1 border border-[var(--craft-hairline)] hover:border-[#FF6A24] font-mono text-[11px] cursor-pointer"
                    >
                      <span className="text-[#FF6A24] font-bold mr-1">{nb.number}</span>
                      {nb.name.replace(/^The\s+/i, '')}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* RBAC Access Policy Summary */}
            <div className="pt-2 border-t border-[var(--craft-hairline)] font-mono text-[11px] text-[var(--craft-muted)] space-y-1">
              <div className="uppercase text-[10px] font-bold text-[var(--craft-text)]">
                Access Governance ({selectedPolicy.sensitivity})
              </div>
              <div>Read: {selectedPolicy.allowedReadRoles.join(' · ')}</div>
              <div>Write: {selectedPolicy.allowedWriteRoles.join(' · ')}</div>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="space-y-2 pt-3 border-t border-[var(--craft-hairline)]">
            <CraftButton
              variant="primary"
              size="md"
              className="w-full justify-center"
              onClick={() => onSelectWorld(selectedNode.slug)}
            >
              <Layers className="w-4 h-4" aria-hidden="true" />
              <span>Enter {selectedNode.number} {selectedNode.shortName}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </CraftButton>

            <CraftButton
              variant="paper"
              size="sm"
              className="w-full justify-center"
              onClick={onReturnUniverse}
            >
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Return to 3-Continent Spatial Map</span>
            </CraftButton>
          </div>
        </aside>
      </div>
    </main>
  );
}
