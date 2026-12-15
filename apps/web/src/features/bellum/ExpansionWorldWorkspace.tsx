import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  Download,
  GitBranch,
  Layers,
  Lock,
  Network,
  Plus,
  Power,
  Send,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import {
  NEXUS_CAPABILITIES,
  getContinentById,
  getWorkflowByCode,
  getWorldBySlug,
  type ContinentId,
  type WorldSlug,
} from '@craft/kernel';
import {
  getAnyBellumWorldBySlug,
  getSubWorldsForParent,
  type BellumExpansionWorldMeta,
} from '@craft/kernel';
import { craftQueryKeys, craftApi } from '@craft/sdk';
import { useModelRecords } from '@craft/blocks';
import { craftKernel } from '@craft/addons';
import {
  canRoleAccessWorld,
  getDomainAuthorityNote,
  getWorldAccessPolicy,
} from '@craft/kernel';
import type {
  AuthUserRecord,
  NexusEventRecord,
  ViewSpec,
  WorkItemRecord,
} from '@craft/kernel';
import { CraftButton, SegmentedTabs, WorkItemRow, WorldKpiStrip } from '@craft/ui';
import { BlueprintArchetypeBanner } from './BlueprintArchetypeBanner';
import { AddonViewRenderer } from '../addons/AddonViewRenderer';
import { OidcControlPlanePanel } from '../control-plane/ControlPlanePanels';

interface ExpansionWorldWorkspaceProps {
  subWorld: BellumExpansionWorldMeta;
  workspaceId: string;
  workspaceName: string;
  isParentActive: boolean;
  focusMode: boolean;
  currentUser: AuthUserRecord | null;
  allWorkItems: WorkItemRecord[];
  nexusEvents: NexusEventRecord[];
  onNavigateAnyWorld: (slug: string) => void;
  onNavigateGraph?: (focusSlug?: string) => void;
  onActivateParentWorld?: (parentSlug: WorldSlug) => void;
  onOpenProfile?: () => void;
  onReturnToContinent: (continentId: ContinentId) => void;
  onReturnToUniverse: () => void;
  onTraceWorkflow: (code: string) => void;
  onNotify: (msg: string) => void;
  onEmitNexusEvent: (payload: {
    fromWorldSlug: WorldSlug;
    toWorldSlug: WorldSlug;
    workflowCode?: string;
    eventType: string;
    summary: string;
  }) => Promise<void>;
}

function slugToModelName(slug: string): string {
  const safe = slug.replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').toLowerCase();
  return `bellum.${safe}`;
}

function downloadBlob(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsv(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function ExpansionWorldWorkspace({
  subWorld,
  workspaceId,
  workspaceName,
  isParentActive,
  focusMode,
  currentUser,
  allWorkItems,
  nexusEvents,
  onNavigateAnyWorld,
  onNavigateGraph,
  onActivateParentWorld,
  onOpenProfile,
  onReturnToContinent,
  onReturnToUniverse,
  onTraceWorkflow,
  onNotify,
  onEmitNexusEvent,
}: ExpansionWorldWorkspaceProps) {
  const queryClient = useQueryClient();

  const parentWorld = getWorldBySlug(subWorld.parentWorldSlug);
  const continent = getContinentById(subWorld.continent);
  const siblings = getSubWorldsForParent(subWorld.parentWorldSlug);

  const modelName = slugToModelName(subWorld.slug);
  const modelDef = craftKernel.getModel(modelName);
  const stageOptions = modelDef?.fields.stage?.options ?? [
    { value: 'Draft', label: 'Draft' },
    { value: 'Active', label: 'Active' },
    { value: 'Completed', label: 'Completed' },
  ];

  const role = currentUser?.role ?? 'Operator';
  const accessPolicy = getWorldAccessPolicy(subWorld.slug);
  const readCheck = canRoleAccessWorld(role, subWorld.slug, 'read');
  const writeCheck = canRoleAccessWorld(role, subWorld.slug, 'write');
  const canRead = readCheck.allowed;
  const canWrite = writeCheck.allowed;
  const authorityNote = getDomainAuthorityNote(subWorld);

  /**
   * The views the world declares.
   *
   * The schema of the world decides what it keeps and how that is shown. The
   * workspace renders those views rather than building a table of its own, so
   * a world that owns different records shows a different screen without the
   * screen having to know anything about the world.
   */
  const declaredViews = useMemo<readonly ViewSpec[]>(
    () => craftKernel.getAddonByWorldSlug(subWorld.slug)?.views ?? [],
    [subWorld.slug]
  );

  const isIdentityKeep = subWorld.slug === 'identity-keep';
  const [activeTab, setActiveTab] = useState<string>(isIdentityKeep ? 'oidc' : 'ledger');

  // A tab that shows records keeps the export controls, whichever view it
  // happens to be.
  const isRecordTab = declaredViews.some((view) => (view.wingId ?? view.id) === activeTab);
  useEffect(() => {
    setActiveTab(subWorld.slug === 'identity-keep' ? 'oidc' : 'ledger');
  }, [subWorld.slug]);

  // Queue form state
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<WorkItemRecord['priority']>('high');
  const [emittingPulse, setEmittingPulse] = useState(false);

  // The records are read through the shared hook, so the export of this
  // workspace and the model views of the package see the same records.
  const ledgerQuery = useModelRecords(
    canRead && modelDef ? modelName : undefined,
    workspaceId
  );

  const ledgerRecords = ledgerQuery.data?.records ?? [];

  // The export covers every record of the world. The view that lists them
  // does the searching and the filtering, so the export does not repeat it.
  const exportRecords = ledgerRecords;

  const subWorldItems = useMemo(
    () => allWorkItems.filter((item) => item.destinationSlug === subWorld.slug),
    [allWorkItems, subWorld.slug]
  );

  const openQueueCount = useMemo(
    () => subWorldItems.filter((item) => item.status !== 'done').length,
    [subWorldItems]
  );

  const relatedPulses = useMemo(
    () =>
      nexusEvents
        .filter(
          (ev) =>
            ev.fromWorldSlug === subWorld.slug ||
            ev.toWorldSlug === subWorld.slug ||
            ev.fromWorldSlug === subWorld.parentWorldSlug ||
            ev.toWorldSlug === subWorld.parentWorldSlug
        )
        .slice(0, 6),
    [nexusEvents, subWorld.slug, subWorld.parentWorldSlug]
  );

  const connectedWorlds = useMemo(
    () =>
      subWorld.neighborSlugs
        .map((s) => getAnyBellumWorldBySlug(s))
        .filter((w): w is NonNullable<typeof w> => Boolean(w)),
    [subWorld.neighborSlugs]
  );

  const createTaskMutation = useMutation({
    mutationFn: (title: string) =>
      craftApi.createWorkItem({
        workspaceId,
        destinationSlug: subWorld.slug,
        title,
        kind: 'task',
        priority: newTaskPriority,
        assignee: currentUser?.name ?? 'Mina K.',
      }),
    onSuccess: (res) => {
      setNewTaskTitle('');
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.workItems.all });
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.meta() });
      onNotify(`Queued "${res.item.title}" inside ${subWorld.number} ${subWorld.name}.`);
    },
    onError: (err: Error) => onNotify(`Could not create item: ${err.message}`),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: WorkItemRecord['status'] }) =>
      // The workspace is named, because the server refuses a change that
      // does not say which workspace it changes.
      craftApi.updateWorkItemStatus(id, status, workspaceId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.workItems.all });
    },
    // A refused move is told to the operator, the way every other change
    // of the workspace is.
    onError: (err: Error) => onNotify(`Stage update failed: ${err.message}`),
  });

  const handoffMutation = useMutation({
    mutationFn: ({ id, toSlug }: { id: string; toSlug: string }) =>
      craftApi.handoffWorkItem(id, {
        workspaceId,
        toWorldSlug: toSlug,
        workflowCode: subWorld.workflowCodes[0] ?? 'A',
        note: `Escalated from ${subWorld.number} ${subWorld.name}`,
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.workItems.all });
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.nexus.all });
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.notifications.all });
      onNotify(`Handed off "${res.item.title}" → ${res.item.destinationSlug}`);
    },
    onError: (err: Error) => onNotify(`Handoff failed: ${err.message}`),
  });

  const handleEmitPulse = async () => {
    if (!parentWorld || emittingPulse) return;
    setEmittingPulse(true);
    try {
      const targetPrimary = parentWorld.neighborRelationships[0] ?? 'headquarters';
      await onEmitNexusEvent({
        fromWorldSlug: parentWorld.slug,
        toWorldSlug: targetPrimary,
        workflowCode: subWorld.workflowCodes[0] ?? 'A',
        eventType: 'bellum.subworld.sync',
        summary: `${subWorld.number} ${subWorld.name} (${subWorld.enterpriseDiscipline}) synced operational state via ${parentWorld.number} ${parentWorld.name}`,
      });
    } finally {
      setEmittingPulse(false);
    }
  };

  const handleExportCsv = () => {
    const headers = ['id', 'ref_code', 'title', 'owner', 'metric', 'stage', 'linked_world', 'notes'];
    const lines = [
      headers.join(','),
      ...exportRecords.map((r) => headers.map((h) => escapeCsv(r[h])).join(',')),
    ];
    downloadBlob(`${subWorld.slug}-ledger.csv`, lines.join('\n'), 'text/csv;charset=utf-8;');
    onNotify(`Exported ${exportRecords.length} rows to ${subWorld.slug}-ledger.csv`);
  };

  const handleExportJson = () => {
    const payload = {
      worldNumber: subWorld.number,
      worldSlug: subWorld.slug,
      worldName: subWorld.name,
      modelName,
      exportedAt: new Date().toISOString(),
      records: exportRecords,
    };
    downloadBlob(
      `${subWorld.slug}-ledger.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8;'
    );
    onNotify(`Exported ${exportRecords.length} rows to ${subWorld.slug}-ledger.json`);
  };

  const resolvedNexusServices = useMemo(() => {
    const aliasMap: Record<string, string> = {
      'identity-access': 'nexus-identity-core',
      'search-indexing': 'nexus-universal-search',
      'event-bus': 'nexus-event-system',
      'analytics-telemetry': 'nexus-data-foundation',
      'audit-governance': 'nexus-audit-observability',
      'notifications-inbox': 'nexus-notification-foundation',
      'artifact-storage': 'nexus-memory-layer',
      'document-storage': 'nexus-memory-layer',
    };
    const seen = new Set<string>();
    const out: Array<(typeof NEXUS_CAPABILITIES)[number]> = [];
    for (const rawId of subWorld.sharedServices) {
      const canonicalId = aliasMap[rawId] ?? rawId;
      if (seen.has(canonicalId)) continue;
      const cap = NEXUS_CAPABILITIES.find((c) => c.id === canonicalId);
      if (cap) {
        seen.add(canonicalId);
        out.push(cap);
      }
    }
    return out;
  }, [subWorld.sharedServices]);

  const terminalStageValue = stageOptions[stageOptions.length - 1]?.value ?? 'Completed';
  const activeRecordsCount = ledgerRecords.filter((r) => String(r.stage) !== terminalStageValue).length;

  return (
    <main
      data-testid={`bellum-world-${subWorld.slug}`}
      data-focus-mode={focusMode ? 'true' : 'false'}
      className="min-h-[calc(100dvh-50px)] bg-[var(--craft-canvas)] text-[var(--craft-text)] flex flex-col xl:flex-row"
    >
      {/* LEFT EDITORIAL SPINE — Compact Architectural Index */}
      <aside
        aria-label={`${subWorld.name} architectural index`}
        className="w-full xl:w-[292px] xl:shrink-0 xl:sticky xl:top-[50px] xl:h-[calc(100dvh-50px)] xl:overflow-y-auto bg-[var(--craft-surface-alt)] border-b xl:border-b-0 xl:border-r border-[var(--craft-border)] flex flex-col justify-between"
      >
        <div>
          {/* Return to Parent Primary World */}
          <div className="px-4 py-3 border-b border-[var(--craft-hairline)] flex items-center justify-between gap-2">
            {parentWorld ? (
              <button
                type="button"
                onClick={() => onNavigateAnyWorld(parentWorld.slug)}
                className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-text)] hover:text-signal inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                <span>
                  {parentWorld.number} {parentWorld.name.replace(/^The\s+/i, '')}
                </span>
              </button>
            ) : null}

            <span className="font-mono text-[10px] font-bold text-[var(--craft-muted)] uppercase tracking-wider">
              99 BELLUM
            </span>
          </div>

          {/* Issue Stamp & Governance Metadata (Zero-Pill Text Hierarchy) */}
          <div className="p-4 space-y-2.5 border-b border-[var(--craft-hairline)]">
            <div className="flex items-baseline gap-2.5">
              <span
                className="font-mono text-2xl font-extrabold tabular-nums leading-none"
                style={{ color: continent?.accentCue ?? 'var(--craft-accent)' }}
              >
                {subWorld.number}
              </span>
              <h1 className="font-display text-lg font-extrabold tracking-tight leading-tight text-[var(--craft-text)]">
                {subWorld.name}
              </h1>
            </div>

            <div className="font-mono text-[10.5px] text-[var(--craft-muted)] leading-relaxed">
              <span>{subWorld.category}</span>
              <span aria-hidden="true"> · </span>
              <span>{isParentActive ? 'Active District' : 'Blueprint'}</span>
              <span aria-hidden="true"> · </span>
              <span className={accessPolicy.sensitivity !== 'standard' ? 'text-signal font-bold uppercase' : ''}>
                RBAC: {accessPolicy.sensitivity}
              </span>
            </div>
          </div>

          {/* Sibling Sub-Worlds under Same Parent */}
          <div className="p-4 border-b border-[var(--craft-hairline)] space-y-2">
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--craft-muted)]">
              {parentWorld
                ? `${parentWorld.number} ${parentWorld.name.replace(/^The\s+/i, '')} Sub-Worlds (${siblings.length})`
                : 'Sibling Worlds'}
            </div>
            <div className="divide-y divide-[var(--craft-hairline)] border-t border-b border-[var(--craft-hairline)]">
              {siblings.map((sib) => {
                const isCurrent = sib.slug === subWorld.slug;
                return (
                  <button
                    key={sib.slug}
                    type="button"
                    onClick={() => onNavigateAnyWorld(sib.slug)}
                    className={`w-full text-left px-2.5 py-2 font-mono text-[11px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isCurrent
                        ? 'bg-signal text-ink font-extrabold'
                        : 'text-[var(--craft-text)] hover:bg-[var(--craft-surface)]'
                    }`}
                  >
                    <span className="truncate">
                      <span className={isCurrent ? 'text-ink mr-1.5' : 'text-signal mr-1.5 font-bold'}>
                        {sib.number}
                      </span>
                      {sib.name.replace(/^The\s+/i, '')}
                    </span>
                    <ArrowRight className="w-3 h-3 shrink-0 opacity-60" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Connected 99-Bellum Bridges */}
          <div className="hidden xl:block p-4 space-y-2">
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--craft-muted)]">
              Connected Ecosystem Bridges
            </div>
            <div className="space-y-1">
              {connectedWorlds.map((neighbor) => (
                <button
                  key={neighbor.slug}
                  type="button"
                  onClick={() => onNavigateAnyWorld(neighbor.slug)}
                  className="w-full text-left px-2 py-1.5 hover:bg-[var(--craft-surface)] border border-transparent hover:border-[var(--craft-hairline)] font-mono text-[11px] text-[var(--craft-text)] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <span className="truncate">
                    <span className="font-bold text-signal mr-1.5">{neighbor.number}</span>
                    <span>{neighbor.name.replace(/^The\s+/i, '')}</span>
                  </span>
                  <ArrowRight className="w-3 h-3 text-[var(--craft-muted)] shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="hidden xl:flex items-center justify-between px-4 py-3 border-t border-[var(--craft-hairline)] font-mono text-[10.5px]">
          <button
            type="button"
            onClick={() => continent && onReturnToContinent(continent.id)}
            className="text-[var(--craft-muted)] hover:text-signal cursor-pointer"
          >
            {continent ? `${continent.roman} · ${continent.name}` : 'Continent'}
          </button>
          <button
            type="button"
            onClick={onReturnToUniverse}
            className="text-[var(--craft-accent-ink)] hover:underline font-bold cursor-pointer inline-flex items-center gap-1"
          >
            <Compass className="w-3 h-3" aria-hidden="true" />
            <span>Universe</span>
          </button>
        </div>
      </aside>

      {/* RIGHT OPERATIONAL BROADSHEET */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Breadcrumb & Action Bar */}
        <header className="px-5 sm:px-7 py-2.5 bg-[var(--craft-surface)] border-b border-[var(--craft-border)] flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="99 Bellum hierarchy breadcrumb"
            className="flex items-center gap-1.5 font-mono text-[11px] min-w-0 flex-wrap"
          >
            <button
              type="button"
              onClick={onReturnToUniverse}
              className="text-[var(--craft-muted)] hover:text-signal cursor-pointer whitespace-nowrap"
            >
              {workspaceName}
            </button>
            <span className="text-[var(--craft-muted)]">/</span>
            {continent && (
              <>
                <button
                  type="button"
                  onClick={() => onReturnToContinent(continent.id)}
                  className="text-[var(--craft-muted)] hover:text-signal cursor-pointer whitespace-nowrap"
                >
                  {continent.name}
                </button>
                <span className="text-[var(--craft-muted)]">/</span>
              </>
            )}
            {parentWorld && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigateAnyWorld(parentWorld.slug)}
                  className="text-[var(--craft-muted)] hover:text-signal cursor-pointer whitespace-nowrap"
                >
                  {parentWorld.number} {parentWorld.name}
                </button>
                <span className="text-[var(--craft-muted)]">/</span>
              </>
            )}
            <span className="font-bold text-[var(--craft-text)] whitespace-nowrap">
              {subWorld.number} {subWorld.name}
            </span>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {onNavigateGraph && (
              <CraftButton
                variant="paper"
                size="sm"
                onClick={() => onNavigateGraph(subWorld.slug)}
              >
                <Network className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                <span>Ecosystem Graph</span>
              </CraftButton>
            )}
            <CraftButton
              variant="paper"
              size="sm"
              disabled={emittingPulse || !canWrite}
              onClick={() => void handleEmitPulse()}
            >
              <Zap className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
              <span>{emittingPulse ? 'Syncing…' : 'Emit Pulse'}</span>
            </CraftButton>
          </div>
        </header>

        {/* Bespoke Archetype Editorial Blueprint Masthead */}
        <BlueprintArchetypeBanner
          subWorld={subWorld}
          parentNumber={parentWorld?.number ?? '00'}
          parentName={parentWorld?.name ?? subWorld.parentWorldSlug}
          parentSvgAssetPath={parentWorld?.svgAssetPath}
          accentCue={continent?.accentCue ?? 'var(--craft-accent)'}
          recordCount={ledgerRecords.length}
        />

        {/* One-Click Activate Parent World Strip (when Dormant Blueprint) */}
        {!isParentActive && parentWorld && onActivateParentWorld && (
          <div className="px-5 sm:px-7 py-2.5 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-hairline)] flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
            <div className="text-[var(--craft-text)]">
              <span className="text-signal font-bold uppercase mr-2">Blueprint Mode</span>
              Parent district <strong>{parentWorld.number} {parentWorld.name}</strong> is outside your current Focused Pack. You can still inspect or activate it now.
            </div>
            <CraftButton
              variant="primary"
              size="sm"
              onClick={() => onActivateParentWorld(parentWorld.slug)}
            >
              <Power className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Activate {parentWorld.name}</span>
            </CraftButton>
          </div>
        )}

        {/* RBAC GOVERNANCE GATE — BLOCKS PRIVILEGED READS HONESTLY */}
        {!canRead ? (
          <section
            data-testid="rbac-access-gate"
            className="flex-1 p-6 sm:p-10 bg-[var(--craft-surface)] flex items-center justify-center"
          >
            <div className="max-w-xl w-full border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] p-6 sm:p-8 space-y-5 craft-crop-marks">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 border border-signal flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5 text-signal" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <div className="font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-signal">
                    RBAC GOVERNANCE GATE · TIER: {accessPolicy.sensitivity.toUpperCase()}
                  </div>
                  <h2 className="font-display text-2xl font-extrabold text-[var(--craft-text)]">
                    Access Restricted to Authorized Roles
                  </h2>
                </div>
              </div>

              <p className="text-sm text-[var(--craft-muted)] leading-relaxed">
                {readCheck.reason ?? accessPolicy.rationale}
              </p>

              <div className="border-t border-b border-[var(--craft-hairline)] py-3 font-mono text-xs grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="text-[10px] uppercase text-[var(--craft-muted)]">Active Session Role</div>
                  <div className="font-bold text-[var(--craft-text)] mt-0.5">
                    {currentUser ? `${currentUser.name} (${role})` : 'Unauthenticated Operator'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-[var(--craft-muted)]">Required Read Roles</div>
                  <div className="font-bold text-signal mt-0.5">
                    {accessPolicy.allowedReadRoles.join(' · ')}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {onOpenProfile && (
                  <CraftButton variant="primary" size="md" onClick={onOpenProfile}>
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Switch Operator Persona</span>
                  </CraftButton>
                )}
                {parentWorld && (
                  <CraftButton
                    variant="paper"
                    size="md"
                    onClick={() => onNavigateAnyWorld(parentWorld.slug)}
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span>Return to {parentWorld.name}</span>
                  </CraftButton>
                )}
              </div>
            </div>
          </section>
        ) : (
          <>
            {/* Read-Only Governance Strip for Restricted Worlds */}
            {!canWrite && (
              <div
                data-testid="rbac-readonly-banner"
                className="px-5 sm:px-7 py-2 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-hairline)] flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]"
              >
                <span className="text-[var(--craft-text)] inline-flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                  <span>
                    <strong>Read-Only Audit View ({role})</strong> · Write permissions require{' '}
                    {accessPolicy.allowedWriteRoles.join(' / ')}.
                  </span>
                </span>
                {onOpenProfile && (
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className="text-signal font-bold hover:underline cursor-pointer"
                  >
                    Switch Persona →
                  </button>
                )}
              </div>
            )}

            {/* 4-Column Tabular KPI Strip */}
            <WorldKpiStrip
              metrics={[
                {
                  label: 'SQLite Ledger Rows',
                  value: ledgerRecords.length,
                  detail: `${activeRecordsCount} in flight · ${modelName}`,
                  accent: true,
                },
                {
                  label: 'Open Queue',
                  value: openQueueCount,
                  detail: `${subWorldItems.length} work items linked`,
                },
                {
                  label: 'Ecosystem Bridges',
                  value: connectedWorlds.length,
                  detail: `Parent: ${parentWorld?.number ?? ''} ${parentWorld?.name.replace(/^The\s+/i, '') ?? ''}`,
                },
                {
                  label: 'Access Governance',
                  value: accessPolicy.sensitivity.toUpperCase(),
                  detail: canWrite ? `Write enabled (${role})` : `Read-only (${role})`,
                },
              ]}
            />

            {/* L3 OPERATIONAL WORKSPACE BODY */}
            <div className="p-5 sm:p-7 bg-[var(--craft-surface)] flex-1 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <SegmentedTabs
                  ariaLabel={`${subWorld.name} operational sections`}
                  activeId={activeTab}
                  onChange={(id) => setActiveTab(id)}
                  items={[
                    ...(isIdentityKeep ? [{ id: 'oidc', label: 'OIDC Authority & PKCE' }] : []),
                    // The views the world declares decide what it shows.
                    ...declaredViews.map((view) => ({
                      id: view.wingId ?? view.id,
                      label: view.title,
                      count: view.id === declaredViews[0]?.id ? ledgerRecords.length : undefined,
                    })),
                    { id: 'queue', label: 'Live Queue', count: subWorldItems.length },
                    { id: 'charter', label: 'Domain Charter & Boundaries' },
                  ]}
                />

                {isRecordTab && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <CraftButton variant="paper" size="sm" onClick={handleExportCsv}>
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Export CSV</span>
                    </CraftButton>
                    <CraftButton variant="paper" size="sm" onClick={handleExportJson}>
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>JSON</span>
                    </CraftButton>
                  </div>
                )}
              </div>

              {/* TAB 0 (85 Identity Keep): LIVE CENTRALIZED OIDC & PKCE CONTROL PLANE */}
              {activeTab === 'oidc' && isIdentityKeep && (
                <OidcControlPlanePanel onNotify={onNotify} />
              )}

              {/* THE VIEWS THE WORLD DECLARES */}
              {declaredViews
                .filter((view) => (view.wingId ?? view.id) === activeTab)
                .map((view) => (
                  <AddonViewRenderer
                    key={view.id}
                    view={view}
                    workspaceId={workspaceId}
                    onNotify={onNotify}
                  />
                ))}

              {/* TAB 2: LIVE WORK ITEM QUEUE & HANDOFF */}
              {activeTab === 'queue' && (
                <section className="space-y-4 max-w-4xl">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = newTaskTitle.trim();
                      if (!trimmed || !canWrite) return;
                      createTaskMutation.mutate(trimmed);
                    }}
                    className="flex flex-col sm:flex-row gap-2"
                  >
                    <label htmlFor="subworld-new-task" className="sr-only">
                      Dispatch operational work item in {subWorld.name}
                    </label>
                    <input
                      id="subworld-new-task"
                      type="text"
                      disabled={!canWrite}
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder={`Dispatch operational work item in ${subWorld.number} ${subWorld.name}…`}
                      className="flex-1 px-3 py-2 text-sm bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border border-[var(--craft-border)] focus:outline-none focus:border-signal disabled:opacity-50"
                    />
                    <select
                      aria-label="Work item priority"
                      disabled={!canWrite}
                      value={newTaskPriority}
                      onChange={(e) => setNewTaskPriority(e.target.value as WorkItemRecord['priority'])}
                      className="px-2.5 py-2 text-xs font-mono bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border border-[var(--craft-border)] disabled:opacity-50"
                    >
                      <option value="urgent">Urgent</option>
                      <option value="high">High</option>
                      <option value="normal">Normal</option>
                      <option value="low">Low</option>
                    </select>
                    <CraftButton
                      type="submit"
                      variant="primary"
                      size="md"
                      disabled={!canWrite || createTaskMutation.isPending || !newTaskTitle.trim()}
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>{createTaskMutation.isPending ? 'Saving…' : 'Dispatch Task'}</span>
                    </CraftButton>
                  </form>

                  <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)]">
                    {subWorldItems.length === 0 ? (
                      <div className="p-6 text-center space-y-1.5">
                        <p className="font-mono text-xs text-[var(--craft-muted)]">
                          No operational tasks queued in {subWorld.number} {subWorld.name} yet.
                        </p>
                        <p className="text-xs text-[var(--craft-muted)]">
                          Primary entities ({subWorld.ownedEntities.slice(0, 3).join(', ')}) are tracked in the Domain Ledger tab.
                        </p>
                      </div>
                    ) : (
                      subWorldItems.map((item) => {
                        const nextStatus: WorkItemRecord['status'] =
                          item.status === 'open'
                            ? 'in_progress'
                            : item.status === 'in_progress'
                              ? 'done'
                              : 'open';
                        return (
                          <div key={item.id} className="border-b border-[var(--craft-hairline)] last:border-b-0">
                            <WorkItemRow
                              id={item.id}
                              title={item.title}
                              kind={item.kind}
                              status={item.status}
                              priority={item.priority}
                              assignee={item.assignee}
                              onCycleStatus={() => {
                                if (canWrite) statusMutation.mutate({ id: item.id, status: nextStatus });
                              }}
                            />
                            {parentWorld && canWrite && (
                              <div className="px-3 pb-2.5 flex justify-end">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handoffMutation.mutate({ id: item.id, toSlug: parentWorld.slug })
                                  }
                                  className="px-2.5 py-1 text-[10.5px] font-mono font-bold border border-[var(--craft-hairline)] hover:border-signal hover:text-signal text-[var(--craft-text)] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Send className="w-3 h-3" aria-hidden="true" />
                                  <span>
                                    Hand off → {parentWorld.number}{' '}
                                    {parentWorld.name.replace(/^The\s+/i, '')}
                                  </span>
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              )}

              {/* TAB 3: DOMAIN CHARTER, AUTHORITY DISAMBIGUATION & NEXUS BOUNDARIES */}
              {activeTab === 'charter' && (
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Left 7 cols — Responsibilities & Disambiguation */}
                  <div className="lg:col-span-7 space-y-6">
                    <div className="space-y-3 border-b border-[var(--craft-hairline)] pb-5">
                      <h3 className="font-display text-sm font-extrabold uppercase tracking-wider flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-signal" aria-hidden="true" />
                        <span>Primary Operational Responsibilities</span>
                      </h3>
                      <ul className="space-y-1.5 text-[13px] text-[var(--craft-text)] leading-relaxed list-disc pl-5">
                        {subWorld.primaryResponsibilities.map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                      <div className="pt-2 font-mono text-xs text-[var(--craft-muted)]">
                        <strong className="text-[var(--craft-text)]">Owned Entities:</strong>{' '}
                        {subWorld.ownedEntities.join(' · ')}
                      </div>
                    </div>

                    <div className="space-y-3 border-b border-[var(--craft-hairline)] pb-5">
                      <h3 className="font-display text-sm font-extrabold uppercase tracking-wider flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-signal" aria-hidden="true" />
                        <span>Explicit Authority Boundary &amp; Exclusions</span>
                      </h3>
                      <div className="bg-[var(--craft-surface-alt)] border-l-2 border-signal px-3.5 py-2.5 space-y-1">
                        <div className="font-mono text-[10.5px] font-bold uppercase text-signal">
                          {authorityNote.cluster} · {authorityNote.authorityTier}
                        </div>
                        <p className="text-[13px] text-[var(--craft-text)] leading-relaxed">
                          {authorityNote.boundaryRule}
                        </p>
                      </div>
                      <ul className="space-y-1.5 text-xs text-[var(--craft-muted)] leading-relaxed list-disc pl-5">
                        {subWorld.explicitExclusions.map((ex) => (
                          <li key={ex}>{ex}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-2 font-mono text-xs">
                      <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-muted)]">
                        Reference Enterprise Lineage
                      </div>
                      <div className="text-[var(--craft-text)]">
                        {subWorld.referenceEcosystems.join(' · ')}
                      </div>
                    </div>
                  </div>

                  {/* Right 5 cols — Shared Nexus & Live Workflow Pulses */}
                  <div className="lg:col-span-5 space-y-6 lg:border-l lg:border-[var(--craft-hairline)] lg:pl-6">
                    <div className="space-y-3">
                      <h3 className="font-display text-sm font-extrabold uppercase tracking-wider flex items-center gap-2">
                        <Layers className="w-4 h-4 text-signal" aria-hidden="true" />
                        <span>Shared Nexus Capabilities</span>
                      </h3>
                      <div className="divide-y divide-[var(--craft-hairline)]">
                        {resolvedNexusServices.map((svc) => (
                          <div key={svc.id} className="py-2 text-xs">
                            <div className="font-mono font-bold text-[var(--craft-text)]">
                              {svc.number} · {svc.name}
                            </div>
                            <p className="text-[var(--craft-muted)] text-[11px] mt-0.5">{svc.summary}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-3 pt-4 border-t border-[var(--craft-hairline)]">
                      <h3 className="font-display text-sm font-extrabold uppercase tracking-wider flex items-center gap-2">
                        <GitBranch className="w-4 h-4 text-signal" aria-hidden="true" />
                        <span>Participating Workflows &amp; Recent Pulses</span>
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {subWorld.workflowCodes.map((code) => {
                          const wf = getWorkflowByCode(code);
                          return (
                            <button
                              key={code}
                              type="button"
                              onClick={() => onTraceWorkflow(code)}
                              className="px-2.5 py-1 border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] hover:bg-signal hover:text-ink font-mono text-[11px] font-bold cursor-pointer transition-colors"
                            >
                              WF-{code} · {wf?.name ?? code}
                            </button>
                          );
                        })}
                      </div>
                      {relatedPulses.length > 0 && (
                        <div className="space-y-1.5 pt-2">
                          {relatedPulses.map((p) => (
                            <div
                              key={p.id}
                              className="font-mono text-[10.5px] text-[var(--craft-muted)] leading-snug"
                            >
                              <span className="text-signal font-bold mr-1.5">WF-{p.workflowCode}</span>
                              {p.summary}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </section>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
