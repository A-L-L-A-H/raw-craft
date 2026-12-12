import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
  Pencil,
  Plus,
  Power,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  NEXUS_CAPABILITIES,
  getContinentById,
  getWorkflowByCode,
  getWorldBySlug,
  type ContinentId,
  type WorldSlug,
} from '../../app/world/universeRegistry';
import {
  getAnyBellumWorldBySlug,
  getSubWorldsForParent,
  type BellumExpansionWorldMeta,
} from '../../app/world/bellumRegistry';
import { craftApi } from '../../app/providers/apiClient';
import { craftKernel } from '../../kernel/addons';
import {
  canRoleAccessWorld,
  getDomainAuthorityNote,
  getWorldAccessPolicy,
} from '../../kernel/rbac';
import type {
  AuthUserRecord,
  NexusEventRecord,
  OrmRecord,
  WorkItemRecord,
} from '../../kernel/types';
import { CraftButton, SegmentedTabs, WorkItemRow, WorldKpiStrip } from '@craft/ui';
import { BlueprintArchetypeBanner } from './BlueprintArchetypeBanner';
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
  const metricField = modelDef?.fields.metric;
  const isCurrencyMetric = metricField?.type === 'currency';

  const role = currentUser?.role ?? 'Operator';
  const accessPolicy = getWorldAccessPolicy(subWorld.slug);
  const readCheck = canRoleAccessWorld(role, subWorld.slug, 'read');
  const writeCheck = canRoleAccessWorld(role, subWorld.slug, 'write');
  const canRead = readCheck.allowed;
  const canWrite = writeCheck.allowed;
  const authorityNote = getDomainAuthorityNote(subWorld);

  const isIdentityKeep = subWorld.slug === 'identity-keep';
  const [activeTab, setActiveTab] = useState<'oidc' | 'ledger' | 'queue' | 'charter'>(
    isIdentityKeep ? 'oidc' : 'ledger'
  );
  useEffect(() => {
    setActiveTab(subWorld.slug === 'identity-keep' ? 'oidc' : 'ledger');
  }, [subWorld.slug]);
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);

  // Create form state
  const [formRef, setFormRef] = useState(`W${subWorld.number}-04`);
  const [formTitle, setFormTitle] = useState('');
  const [formOwner, setFormOwner] = useState(currentUser?.name ?? 'Mina K.');
  const [formMetric, setFormMetric] = useState(isCurrencyMetric ? '$24,000' : '95');
  const [formStage, setFormStage] = useState(stageOptions[0]?.value ?? 'Draft');
  const [formNotes, setFormNotes] = useState('');

  // Edit drawer state
  const [editTitle, setEditTitle] = useState('');
  const [editOwner, setEditOwner] = useState('');
  const [editMetric, setEditMetric] = useState('');
  const [editStage, setEditStage] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Queue form state
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<WorkItemRecord['priority']>('high');
  const [emittingPulse, setEmittingPulse] = useState(false);

  const ledgerQuery = useQuery({
    queryKey: ['orm', modelName, workspaceId],
    queryFn: () => craftApi.ormSearch(modelName, { workspaceId }),
    enabled: canRead && Boolean(modelDef),
  });

  const ledgerRecords = ledgerQuery.data?.records ?? [];

  const filteredRecords = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return ledgerRecords.filter((rec) => {
      if (stageFilter !== 'ALL' && String(rec.stage ?? '') !== stageFilter) return false;
      if (!q) return true;
      const haystack = `${rec.ref_code ?? ''} ${rec.title ?? ''} ${rec.owner ?? ''} ${rec.notes ?? ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [ledgerRecords, ledgerSearch, stageFilter]);

  const selectedRecord = useMemo(
    () => ledgerRecords.find((r) => r.id === selectedRecordId) ?? null,
    [ledgerRecords, selectedRecordId]
  );

  const openRecordDrawer = (rec: OrmRecord) => {
    setSelectedRecordId(rec.id);
    setEditTitle(String(rec.title ?? ''));
    setEditOwner(String(rec.owner ?? ''));
    setEditMetric(String(rec.metric ?? ''));
    setEditStage(String(rec.stage ?? stageOptions[0]?.value ?? 'Draft'));
    setEditNotes(String(rec.notes ?? ''));
  };

  const createLedgerMutation = useMutation({
    mutationFn: () =>
      craftApi.ormCreate(modelName, workspaceId, {
        ref_code: formRef.trim() || `W${subWorld.number}-NEW`,
        title: formTitle.trim(),
        owner: formOwner.trim() || currentUser?.name || 'Mina K.',
        metric: isCurrencyMetric ? formMetric.trim() || '$12,500' : Number(formMetric) || 100,
        stage: formStage,
        linked_world: subWorld.neighborSlugs[0] ?? subWorld.parentWorldSlug,
        notes: formNotes.trim(),
      }),
    onSuccess: (res) => {
      setFormTitle('');
      setFormNotes('');
      setShowCreateForm(false);
      void queryClient.invalidateQueries({ queryKey: ['orm', modelName, workspaceId] });
      void queryClient.invalidateQueries({ queryKey: ['bellum-overview', workspaceId] });
      onNotify(`Created "${String(res.record.title)}" in ${subWorld.number} ${subWorld.name} SQLite ledger.`);
    },
    onError: (err: Error) => onNotify(`Ledger create blocked: ${err.message}`),
  });

  const updateLedgerMutation = useMutation({
    mutationFn: (id: string) =>
      craftApi.ormWrite(modelName, id, workspaceId, {
        title: editTitle.trim(),
        owner: editOwner.trim(),
        metric: isCurrencyMetric ? editMetric.trim() : Number(editMetric) || 0,
        stage: editStage,
        notes: editNotes.trim(),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['orm', modelName, workspaceId] });
      onNotify(`Saved changes in ${subWorld.number} ${subWorld.name}.`);
    },
    onError: (err: Error) => onNotify(`Save failed: ${err.message}`),
  });

  const deleteLedgerMutation = useMutation({
    mutationFn: (id: string) => craftApi.ormUnlink(modelName, id, workspaceId),
    onSuccess: () => {
      setSelectedRecordId(null);
      void queryClient.invalidateQueries({ queryKey: ['orm', modelName, workspaceId] });
      void queryClient.invalidateQueries({ queryKey: ['bellum-overview', workspaceId] });
      onNotify(`Deleted record from ${subWorld.number} ${subWorld.name} ledger.`);
    },
    onError: (err: Error) => onNotify(`Delete failed: ${err.message}`),
  });

  const ledgerActionMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'advance_stage' | 'mark_resolved' }) =>
      craftApi.ormAction(modelName, id, action, { workspaceId }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['orm', modelName, workspaceId] });
      void queryClient.invalidateQueries({ queryKey: ['nexus-events', workspaceId] });
      if (selectedRecordId === res.record.id) {
        setEditStage(String(res.record.stage ?? ''));
      }
      onNotify(
        `Updated "${String(res.record.title)}" → ${String(res.record.stage)} (Nexus pulse synced).`
      );
    },
    onError: (err: Error) => onNotify(`Stage action failed: ${err.message}`),
  });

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
      void queryClient.invalidateQueries({ queryKey: ['work-items'] });
      void queryClient.invalidateQueries({ queryKey: ['meta'] });
      onNotify(`Queued "${res.item.title}" inside ${subWorld.number} ${subWorld.name}.`);
    },
    onError: (err: Error) => onNotify(`Could not create item: ${err.message}`),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: WorkItemRecord['status'] }) =>
      craftApi.updateWorkItemStatus(id, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['work-items'] });
    },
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
      void queryClient.invalidateQueries({ queryKey: ['work-items'] });
      void queryClient.invalidateQueries({ queryKey: ['nexus-events'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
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
      ...filteredRecords.map((r) => headers.map((h) => escapeCsv(r[h])).join(',')),
    ];
    downloadBlob(`${subWorld.slug}-ledger.csv`, lines.join('\n'), 'text/csv;charset=utf-8;');
    onNotify(`Exported ${filteredRecords.length} rows to ${subWorld.slug}-ledger.csv`);
  };

  const handleExportJson = () => {
    const payload = {
      worldNumber: subWorld.number,
      worldSlug: subWorld.slug,
      worldName: subWorld.name,
      modelName,
      exportedAt: new Date().toISOString(),
      records: filteredRecords,
    };
    downloadBlob(
      `${subWorld.slug}-ledger.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8;'
    );
    onNotify(`Exported ${filteredRecords.length} rows to ${subWorld.slug}-ledger.json`);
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
                className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-text)] hover:text-[#FF6A24] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#FF6A24]" aria-hidden="true" />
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
                style={{ color: continent?.accentCue ?? '#FF6A24' }}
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
              <span className={accessPolicy.sensitivity !== 'standard' ? 'text-[#FF6A24] font-bold uppercase' : ''}>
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
                        ? 'bg-[#FF6A24] text-[#101217] font-extrabold'
                        : 'text-[var(--craft-text)] hover:bg-[var(--craft-surface)]'
                    }`}
                  >
                    <span className="truncate">
                      <span className={isCurrent ? 'text-[#101217] mr-1.5' : 'text-[#FF6A24] mr-1.5 font-bold'}>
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
                    <span className="font-bold text-[#FF6A24] mr-1.5">{neighbor.number}</span>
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
            className="text-[var(--craft-muted)] hover:text-[#FF6A24] cursor-pointer"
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
              className="text-[var(--craft-muted)] hover:text-[#FF6A24] cursor-pointer whitespace-nowrap"
            >
              {workspaceName}
            </button>
            <span className="text-[var(--craft-muted)]">/</span>
            {continent && (
              <>
                <button
                  type="button"
                  onClick={() => onReturnToContinent(continent.id)}
                  className="text-[var(--craft-muted)] hover:text-[#FF6A24] cursor-pointer whitespace-nowrap"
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
                  className="text-[var(--craft-muted)] hover:text-[#FF6A24] cursor-pointer whitespace-nowrap"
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
                <Network className="w-3.5 h-3.5 text-[#FF6A24]" aria-hidden="true" />
                <span>Ecosystem Graph</span>
              </CraftButton>
            )}
            <CraftButton
              variant="paper"
              size="sm"
              disabled={emittingPulse || !canWrite}
              onClick={() => void handleEmitPulse()}
            >
              <Zap className="w-3.5 h-3.5 text-[#FF6A24]" aria-hidden="true" />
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
          accentCue={continent?.accentCue ?? '#FF6A24'}
          recordCount={ledgerRecords.length}
        />

        {/* One-Click Activate Parent World Strip (when Dormant Blueprint) */}
        {!isParentActive && parentWorld && onActivateParentWorld && (
          <div className="px-5 sm:px-7 py-2.5 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-hairline)] flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
            <div className="text-[var(--craft-text)]">
              <span className="text-[#FF6A24] font-bold uppercase mr-2">Blueprint Mode</span>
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
                <div className="w-10 h-10 border border-[#FF6A24] flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5 text-[#FF6A24]" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <div className="font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#FF6A24]">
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
                  <div className="font-bold text-[#FF6A24] mt-0.5">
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
                  <Lock className="w-3.5 h-3.5 text-[#FF6A24]" aria-hidden="true" />
                  <span>
                    <strong>Read-Only Audit View ({role})</strong> · Write permissions require{' '}
                    {accessPolicy.allowedWriteRoles.join(' / ')}.
                  </span>
                </span>
                {onOpenProfile && (
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className="text-[#FF6A24] font-bold hover:underline cursor-pointer"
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
                  onChange={(id) => setActiveTab(id as 'oidc' | 'ledger' | 'queue' | 'charter')}
                  items={[
                    ...(isIdentityKeep ? [{ id: 'oidc', label: 'OIDC Authority & PKCE' }] : []),
                    { id: 'ledger', label: 'Domain Ledger', count: ledgerRecords.length },
                    { id: 'queue', label: 'Live Queue', count: subWorldItems.length },
                    { id: 'charter', label: 'Domain Charter & Boundaries' },
                  ]}
                />

                {activeTab === 'ledger' && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <CraftButton variant="paper" size="sm" onClick={handleExportCsv}>
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Export CSV</span>
                    </CraftButton>
                    <CraftButton variant="paper" size="sm" onClick={handleExportJson}>
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>JSON</span>
                    </CraftButton>
                    <CraftButton
                      variant="primary"
                      size="sm"
                      disabled={!canWrite}
                      onClick={() => setShowCreateForm((v) => !v)}
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>New Record</span>
                    </CraftButton>
                  </div>
                )}
              </div>

              {/* TAB 0 (85 Identity Keep): LIVE CENTRALIZED OIDC & PKCE CONTROL PLANE */}
              {activeTab === 'oidc' && isIdentityKeep && (
                <OidcControlPlanePanel onNotify={onNotify} />
              )}

              {/* TAB 1: REAL SQLITE DOMAIN LEDGER (CRUD + STAGE MACHINE + EXPORT) */}
              {activeTab === 'ledger' && (
                <section className="space-y-4">
                  {/* Inline Create Form */}
                  {showCreateForm && canWrite && (
                    <form
                      data-testid="ledger-create-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!formTitle.trim()) return;
                        createLedgerMutation.mutate();
                      }}
                      className="border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between border-b border-[var(--craft-hairline)] pb-2">
                        <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--craft-text)]">
                          Create {modelDef?.label ?? 'Operational Record'} · {modelName}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowCreateForm(false)}
                          className="text-[var(--craft-muted)] hover:text-[var(--craft-text)] cursor-pointer"
                          aria-label="Close create form"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <label className="space-y-1 block">
                          <span className="font-mono text-[10px] uppercase text-[var(--craft-muted)]">
                            Ref Code
                          </span>
                          <input
                            type="text"
                            required
                            value={formRef}
                            onChange={(e) => setFormRef(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs font-mono bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)]"
                          />
                        </label>
                        <label className="space-y-1 block sm:col-span-2">
                          <span className="font-mono text-[10px] uppercase text-[var(--craft-muted)]">
                            {modelDef?.fields.title?.label ?? 'Title'}
                          </span>
                          <input
                            type="text"
                            required
                            placeholder={`Enter ${subWorld.ownedEntities[0] ?? 'record'} description…`}
                            value={formTitle}
                            onChange={(e) => setFormTitle(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)]"
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="font-mono text-[10px] uppercase text-[var(--craft-muted)]">
                            {metricField?.label ?? 'Value'}
                          </span>
                          <input
                            type="text"
                            value={formMetric}
                            onChange={(e) => setFormMetric(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs font-mono bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)]"
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="font-mono text-[10px] uppercase text-[var(--craft-muted)]">
                            Owner
                          </span>
                          <input
                            type="text"
                            value={formOwner}
                            onChange={(e) => setFormOwner(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)]"
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="font-mono text-[10px] uppercase text-[var(--craft-muted)]">
                            Initial Stage
                          </span>
                          <select
                            value={formStage}
                            onChange={(e) => setFormStage(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs font-mono bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)]"
                          >
                            {stageOptions.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1 block sm:col-span-2">
                          <span className="font-mono text-[10px] uppercase text-[var(--craft-muted)]">
                            Operational Notes
                          </span>
                          <input
                            type="text"
                            placeholder="Audit reference or cross-world handoff context…"
                            value={formNotes}
                            onChange={(e) => setFormNotes(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)]"
                          />
                        </label>
                      </div>

                      <div className="flex justify-end gap-2 pt-1">
                        <CraftButton
                          type="button"
                          variant="paper"
                          size="sm"
                          onClick={() => setShowCreateForm(false)}
                        >
                          Cancel
                        </CraftButton>
                        <CraftButton
                          type="submit"
                          variant="primary"
                          size="sm"
                          disabled={createLedgerMutation.isPending || !formTitle.trim()}
                        >
                          {createLedgerMutation.isPending ? 'Committing…' : 'Commit to SQLite'}
                        </CraftButton>
                      </div>
                    </form>
                  )}

                  {/* Search + Stage Filter Hairline Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--craft-hairline)] pb-3">
                    <div className="flex items-center gap-1 flex-wrap font-mono text-[11px]">
                      <button
                        type="button"
                        onClick={() => setStageFilter('ALL')}
                        className={`px-2.5 py-1 cursor-pointer transition-colors ${
                          stageFilter === 'ALL'
                            ? 'bg-[var(--craft-text)] text-[var(--craft-surface)] font-bold'
                            : 'text-[var(--craft-muted)] hover:text-[var(--craft-text)]'
                        }`}
                      >
                        All ({ledgerRecords.length})
                      </button>
                      {stageOptions.map((opt) => {
                        const cnt = ledgerRecords.filter((r) => String(r.stage) === opt.value).length;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setStageFilter(opt.value)}
                            className={`px-2.5 py-1 cursor-pointer transition-colors ${
                              stageFilter === opt.value
                                ? 'bg-[#FF6A24] text-[#101217] font-bold'
                                : 'text-[var(--craft-muted)] hover:text-[var(--craft-text)]'
                            }`}
                          >
                            {opt.label} ({cnt})
                          </button>
                        );
                      })}
                    </div>

                    <div className="relative w-full sm:w-64">
                      <Search
                        className="w-3.5 h-3.5 text-[var(--craft-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={ledgerSearch}
                        onChange={(e) => setLedgerSearch(e.target.value)}
                        placeholder={`Filter ${subWorld.name.replace(/^The\s+/i, '')}…`}
                        className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[var(--craft-surface-alt)] border border-[var(--craft-hairline)] text-[var(--craft-text)] focus:outline-none focus:border-[#FF6A24]"
                      />
                    </div>
                  </div>

                  {/* Asymmetric 70/30 Tabular Ledger + Optional Detail Drawer */}
                  <div className="flex flex-col lg:flex-row gap-5 items-start">
                    <div className="flex-1 min-w-0 w-full overflow-x-auto border border-[var(--craft-border)]">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[var(--craft-border)] bg-[var(--craft-surface-alt)] font-mono text-[10.5px] uppercase tracking-wider text-[var(--craft-muted)]">
                            <th className="px-3 py-2.5 font-bold">Ref</th>
                            <th className="px-3 py-2.5 font-bold">
                              {modelDef?.fields.title?.label ?? 'Record'}
                            </th>
                            {!selectedRecord && (
                              <th className="px-3 py-2.5 font-bold hidden md:table-cell">Owner</th>
                            )}
                            <th className="px-3 py-2.5 font-bold text-right">
                              {metricField?.label ?? 'Value'}
                            </th>
                            <th className="px-3 py-2.5 font-bold">Stage</th>
                            <th className="px-3 py-2.5 font-bold text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--craft-hairline)] text-[13px]">
                          {ledgerQuery.isLoading ? (
                            <tr>
                              <td colSpan={6} className="px-4 py-8 text-center font-mono text-xs text-[var(--craft-muted)]">
                                Loading SQLite ledger ({modelName})…
                              </td>
                            </tr>
                          ) : filteredRecords.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-4 py-8 text-center font-mono text-xs text-[var(--craft-muted)]">
                                No matching records in {modelName}.
                              </td>
                            </tr>
                          ) : (
                            filteredRecords.map((rec) => {
                              const isSelected = rec.id === selectedRecordId;
                              const isTerminal = String(rec.stage) === terminalStageValue;
                              return (
                                <tr
                                  key={rec.id}
                                  data-testid={`ledger-row-${String(rec.ref_code ?? rec.id)}`}
                                  className={`transition-colors ${
                                    isSelected
                                      ? 'bg-[var(--craft-surface-alt)]'
                                      : 'hover:bg-[var(--craft-surface-alt)]/60'
                                  }`}
                                >
                                  <td className="px-3 py-2.5 font-mono text-xs font-bold text-[#FF6A24] whitespace-nowrap">
                                    {String(rec.ref_code ?? rec.id)}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <button
                                      type="button"
                                      onClick={() => openRecordDrawer(rec)}
                                      className="text-left font-medium text-[var(--craft-text)] hover:text-[#FF6A24] cursor-pointer block"
                                    >
                                      {String(rec.title ?? '')}
                                    </button>
                                    {rec.notes ? (
                                      <div className="text-[11px] text-[var(--craft-muted)] truncate max-w-md mt-0.5">
                                        {String(rec.notes)}
                                      </div>
                                    ) : null}
                                  </td>
                                  {!selectedRecord && (
                                    <td className="px-3 py-2.5 font-mono text-xs text-[var(--craft-muted)] hidden md:table-cell whitespace-nowrap">
                                      {String(rec.owner ?? '—')}
                                    </td>
                                  )}
                                  <td className="px-3 py-2.5 font-mono text-xs font-bold text-right tabular-nums whitespace-nowrap">
                                    {String(rec.metric ?? '—')}
                                  </td>
                                  <td className="px-3 py-2.5 font-mono text-[11px] whitespace-nowrap">
                                    <span
                                      className={
                                        isTerminal
                                          ? 'text-[#3D8B37] dark:text-[#D9F04A] font-bold'
                                          : 'text-[var(--craft-text)] font-semibold'
                                      }
                                    >
                                      {String(rec.stage ?? '')}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1.5">
                                      {!isTerminal && (
                                        <button
                                          type="button"
                                          disabled={!canWrite || ledgerActionMutation.isPending}
                                          onClick={() =>
                                            ledgerActionMutation.mutate({
                                              id: rec.id,
                                              action: 'advance_stage',
                                            })
                                          }
                                          className="px-2 py-1 font-mono text-[10.5px] font-bold border border-[var(--craft-border)] hover:bg-[#FF6A24] hover:text-[#101217] disabled:opacity-40 cursor-pointer transition-colors"
                                        >
                                          Advance →
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => openRecordDrawer(rec)}
                                        aria-label={`Inspect ${String(rec.title)}`}
                                        className="p-1.5 text-[var(--craft-muted)] hover:text-[var(--craft-text)] cursor-pointer"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Right Record Inspector & Edit Drawer (30% column) */}
                    {selectedRecord && (
                      <aside
                        data-testid="ledger-detail-drawer"
                        className="w-full lg:w-[340px] shrink-0 border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] p-4 space-y-3.5"
                      >
                        <div className="flex items-start justify-between gap-2 border-b border-[var(--craft-hairline)] pb-2.5">
                          <div>
                            <div className="font-mono text-[10px] font-bold uppercase text-[#FF6A24]">
                              {String(selectedRecord.ref_code ?? selectedRecord.id)} · RECORD INSPECTOR
                            </div>
                            <h3 className="font-display text-sm font-extrabold text-[var(--craft-text)] mt-0.5">
                              {String(selectedRecord.title)}
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedRecordId(null)}
                            className="text-[var(--craft-muted)] hover:text-[var(--craft-text)] cursor-pointer"
                            aria-label="Close inspector"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="space-y-2.5">
                          <label className="block space-y-1">
                            <span className="font-mono text-[10px] uppercase text-[var(--craft-muted)]">
                              Title
                            </span>
                            <input
                              type="text"
                              disabled={!canWrite}
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs bg-[var(--craft-surface)] border border-[var(--craft-hairline)] text-[var(--craft-text)] disabled:opacity-60"
                            />
                          </label>

                          <div className="grid grid-cols-2 gap-2.5">
                            <label className="block space-y-1">
                              <span className="font-mono text-[10px] uppercase text-[var(--craft-muted)]">
                                Owner
                              </span>
                              <input
                                type="text"
                                disabled={!canWrite}
                                value={editOwner}
                                onChange={(e) => setEditOwner(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs bg-[var(--craft-surface)] border border-[var(--craft-hairline)] text-[var(--craft-text)] disabled:opacity-60"
                              />
                            </label>
                            <label className="block space-y-1">
                              <span className="font-mono text-[10px] uppercase text-[var(--craft-muted)]">
                                {metricField?.label ?? 'Metric'}
                              </span>
                              <input
                                type="text"
                                disabled={!canWrite}
                                value={editMetric}
                                onChange={(e) => setEditMetric(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[var(--craft-surface)] border border-[var(--craft-hairline)] text-[var(--craft-text)] disabled:opacity-60"
                              />
                            </label>
                          </div>

                          <label className="block space-y-1">
                            <span className="font-mono text-[10px] uppercase text-[var(--craft-muted)]">
                              Stage
                            </span>
                            <select
                              disabled={!canWrite}
                              value={editStage}
                              onChange={(e) => setEditStage(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs font-mono bg-[var(--craft-surface)] border border-[var(--craft-hairline)] text-[var(--craft-text)] disabled:opacity-60"
                            >
                              {stageOptions.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="block space-y-1">
                            <span className="font-mono text-[10px] uppercase text-[var(--craft-muted)]">
                              Operational Notes
                            </span>
                            <textarea
                              rows={3}
                              disabled={!canWrite}
                              value={editNotes}
                              onChange={(e) => setEditNotes(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs bg-[var(--craft-surface)] border border-[var(--craft-hairline)] text-[var(--craft-text)] disabled:opacity-60"
                            />
                          </label>
                        </div>

                        {canWrite && (
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--craft-hairline)]">
                            <button
                              type="button"
                              disabled={deleteLedgerMutation.isPending}
                              onClick={() => deleteLedgerMutation.mutate(selectedRecord.id)}
                              className="px-2.5 py-1.5 font-mono text-[11px] text-red-500 hover:bg-red-500/10 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                            <CraftButton
                              variant="primary"
                              size="sm"
                              disabled={updateLedgerMutation.isPending}
                              onClick={() => updateLedgerMutation.mutate(selectedRecord.id)}
                            >
                              {updateLedgerMutation.isPending ? 'Saving…' : 'Save Record'}
                            </CraftButton>
                          </div>
                        )}
                      </aside>
                    )}
                  </div>
                </section>
              )}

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
                      className="flex-1 px-3 py-2 text-sm bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border border-[var(--craft-border)] focus:outline-none focus:border-[#FF6A24] disabled:opacity-50"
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
                                  className="px-2.5 py-1 text-[10.5px] font-mono font-bold border border-[var(--craft-hairline)] hover:border-[#FF6A24] hover:text-[#FF6A24] text-[var(--craft-text)] inline-flex items-center gap-1 cursor-pointer"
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
                        <CheckCircle2 className="w-4 h-4 text-[#FF6A24]" aria-hidden="true" />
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
                        <ShieldAlert className="w-4 h-4 text-[#FF6A24]" aria-hidden="true" />
                        <span>Explicit Authority Boundary &amp; Exclusions</span>
                      </h3>
                      <div className="bg-[var(--craft-surface-alt)] border-l-2 border-[#FF6A24] px-3.5 py-2.5 space-y-1">
                        <div className="font-mono text-[10.5px] font-bold uppercase text-[#FF6A24]">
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
                        <Layers className="w-4 h-4 text-[#FF6A24]" aria-hidden="true" />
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
                        <GitBranch className="w-4 h-4 text-[#FF6A24]" aria-hidden="true" />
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
                              className="px-2.5 py-1 border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] hover:bg-[#FF6A24] hover:text-[#101217] font-mono text-[11px] font-bold cursor-pointer transition-colors"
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
                              <span className="text-[#FF6A24] font-bold mr-1.5">WF-{p.workflowCode}</span>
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
