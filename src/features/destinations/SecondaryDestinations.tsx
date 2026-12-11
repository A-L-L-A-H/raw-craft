import React, { useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import type { HealthStatus, MetaInfo } from '../../server/db';
import {
  CraftButton,
  DataTable,
  StatusIndicator,
} from '../../components/primitives/CraftPrimitives';

/* ========================================================================= */
/* 06. THE CIRCUIT LAB — Automation OS                                       */
/* ========================================================================= */
const LAB_NODES = [
  {
    id: 'trigger',
    step: '01',
    label: 'Trigger',
    title: 'Pull Request Merged',
    detail: 'Fires whenever a verified release PR merges into main inside The Garage.',
  },
  {
    id: 'filter',
    step: '02',
    label: 'Gate',
    title: 'Migration Check',
    detail: 'Confirms SQLite schema migrations passed with zero breaking diffs.',
  },
  {
    id: 'agent',
    step: '03',
    label: 'Agent Step',
    title: 'Patchbot-04 Summary',
    detail: 'Drafts structured changelog notes and routes them to The Archive.',
  },
  {
    id: 'action',
    step: '04',
    label: 'Dispatch',
    title: 'Notify Mission Yard',
    detail: 'Posts completion record to the workspace inbox and closes linked cycle task.',
  },
];

export function CircuitLabWorkspace() {
  const [selectedNodeId, setSelectedNodeId] = useState('trigger');
  const activeNode = LAB_NODES.find((n) => n.id === selectedNodeId) ?? LAB_NODES[0];

  const runs = [
    { run: 'WF-209', flow: 'Release Changelog Sync', trigger: 'PR #48', result: 'Succeeded', duration: '2.4s' },
    { run: 'WF-208', flow: 'Nightly Archive Digest', trigger: 'Cron 02:00', result: 'Succeeded', duration: '5.1s' },
    { run: 'WF-207', flow: 'Approval Reminder Escalation', trigger: 'Inbox SLA', result: 'Skipped', duration: '0.4s' },
  ];

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-lg font-extrabold text-[#17191E]">
            Workflow Schematic
          </h2>
          <span className="font-mono text-xs text-[#81858D]">Select any stage to inspect</span>
        </div>

        <div className="p-4 bg-[#17191E] text-[#FAF8F2] border-[2px] border-[#17191E] space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {LAB_NODES.map((node) => {
              const selected = node.id === selectedNodeId;
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setSelectedNodeId(node.id)}
                  className={`text-left p-3.5 border-[1.5px] transition-colors cursor-pointer space-y-1.5 ${
                    selected
                      ? 'bg-[#D9F04A] text-[#17191E] border-[#FAF8F2]'
                      : 'bg-[#20232A] text-[#FAF8F2] border-[#FAF8F2]/25 hover:border-[#FF6A24]'
                  }`}
                >
                  <div className="font-mono text-[11px] opacity-80">
                    {node.step} · {node.label}
                  </div>
                  <div className="font-display font-bold text-sm">{node.title}</div>
                </button>
              );
            })}
          </div>

          <div className="p-3.5 bg-[#20232A] border border-[#FAF8F2]/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-mono text-[#FF6A24] mr-2">{activeNode.label}:</span>
              <span className="text-[#F1EEE6]">{activeNode.detail}</span>
            </div>
            <span className="font-mono text-[#D9F04A] shrink-0">Schema Ready</span>
          </div>
        </div>
      </section>

      <section className="space-y-2.5">
        <h2 className="font-display text-lg font-extrabold text-[#17191E]">Execution History</h2>
        <DataTable
          rowKey={(r) => r.run}
          rows={runs}
          columns={[
            { key: 'run', header: 'Run ID', render: (r) => <span className="font-mono font-semibold">{r.run}</span> },
            { key: 'flow', header: 'Automation', render: (r) => r.flow },
            { key: 'trigger', header: 'Trigger', render: (r) => <span className="font-mono text-xs">{r.trigger}</span> },
            { key: 'result', header: 'Outcome', render: (r) => <span className="font-mono text-xs font-semibold text-[#C94D2B]">{r.result}</span> },
            { key: 'duration', header: 'Duration', align: 'right', render: (r) => r.duration },
          ]}
        />
      </section>
    </div>
  );
}

/* ========================================================================= */
/* 07. THE SIGNAL TOWER — AI Hub                                             */
/* ========================================================================= */
export function SignalTowerWorkspace() {
  const routes = [
    { lane: 'Coding & Diff Review', primary: 'Frontier Code Lane', fallback: 'Fast Local Fallback', cap: '$120 / mo', state: 'Configured' },
    { lane: 'Agent Planning & Triage', primary: 'Reasoning Primary', fallback: 'Balanced Secondary', cap: '$90 / mo', state: 'Configured' },
    { lane: 'Archive Summarization', primary: 'Fast Batch Model', fallback: 'Standard Tier', cap: '$35 / mo', state: 'Standby' },
  ];

  return (
    <div className="space-y-6">
      <div className="p-4 bg-[#FAF8F2] border-[1.5px] border-[#17191E] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="font-mono text-xs text-[#C94D2B]">Signal Routing Policy</div>
          <h2 className="font-display text-lg font-extrabold text-[#17191E]">
            Provider-Agnostic Fallback Chain
          </h2>
          <p className="text-sm text-[#20232A]/80 max-w-2xl">
            Every agent run and coding session routes through central budget caps and automatic fallback policies without hardcoding credentials in client bundles.
          </p>
        </div>
        <div className="font-mono text-xs bg-[#17191E] text-[#D9F04A] px-3.5 py-2.5 shrink-0">
          3 Routing Lanes · Server Vault Only
        </div>
      </div>

      <DataTable
        rowKey={(r) => r.lane}
        rows={routes}
        columns={[
          { key: 'lane', header: 'Workload Lane', render: (r) => <span className="font-semibold">{r.lane}</span> },
          { key: 'primary', header: 'Primary Target', render: (r) => r.primary },
          { key: 'fallback', header: 'Fallback Route', render: (r) => <span className="text-[#20232A]/80">{r.fallback}</span> },
          { key: 'cap', header: 'Monthly Cap', align: 'right', render: (r) => r.cap },
          { key: 'state', header: 'Status', align: 'right', render: (r) => <span className="text-[#C94D2B] font-semibold">{r.state}</span> },
        ]}
      />
    </div>
  );
}

/* ========================================================================= */
/* 08. THE ARCHIVE — Knowledge OS (Embeds CRAFT World Poster Exhibit)        */
/* ========================================================================= */
const ARCHIVE_DOCS = [
  {
    id: 'doc-1',
    category: 'Charter',
    title: 'CRAFT World Navigation & Controlled Chaos Manifesto',
    summary: 'Spatial world navigation paired with instant command palette and modular monolith clarity.',
    updated: 'Updated today',
  },
  {
    id: 'doc-2',
    category: 'Architecture',
    title: 'Modular Monolith: SQLite Dev to PostgreSQL Production',
    summary: 'Schema migration discipline, Rust/Loco parity in apps/server, and Tauri 2 desktop compatibility.',
    updated: 'ADR 0001',
  },
  {
    id: 'doc-3',
    category: 'SOP',
    title: 'Human-in-the-Loop Agent Approval Checklist',
    summary: 'Verification gates required before autonomous agents merge branches or ship releases.',
    updated: 'SOP-12',
  },
  {
    id: 'doc-4',
    category: 'Skill',
    title: 'CRAFT Visual Design Tokens & Graphic-Novel Print Rules',
    summary: 'Graphite Ink, Bone Paper, Signal Orange, Acid Yellow, zero-pill metadata, and typography pairing.',
    updated: 'Design v0.1',
  },
];

export function ArchiveWorkspace() {
  const [query, setQuery] = useState('');
  const [posterFailed, setPosterFailed] = useState(false);

  const filtered = ARCHIVE_DOCS.filter((doc) =>
    `${doc.category} ${doc.title} ${doc.summary}`.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-8 space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-[#81858D] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <label htmlFor="archive-search" className="sr-only">
            Search Archive documents, SOPs, and skills
          </label>
          <input
            id="archive-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search documents, ADRs, SOPs, and skills…"
            className="w-full pl-9 pr-3 py-2.5 bg-[#FAF8F2] text-[#17191E] border-[1.5px] border-[#17191E] text-sm"
          />
        </div>

        <div className="divide-y divide-[#17191E]/18 border-y-[1.5px] border-[#17191E]">
          {filtered.length === 0 ? (
            <p className="py-6 text-sm text-[#20232A]/75">No archive entries matched your search.</p>
          ) : (
            filtered.map((doc) => (
              <article key={doc.id} className="py-4 space-y-1">
                <div className="flex items-center gap-2 font-mono text-xs text-[#20232A]/75">
                  <span className="font-semibold text-[#C94D2B]">{doc.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{doc.updated}</span>
                </div>
                <h3 className="font-display text-base font-extrabold text-[#17191E]">
                  {doc.title}
                </h3>
                <p className="text-sm text-[#20232A]/85 leading-relaxed max-w-prose">
                  {doc.summary}
                </p>
              </article>
            ))
          )}
        </div>
      </section>

      <aside className="lg:col-span-4 border-[2px] border-[#17191E] bg-[#17191E] text-[#FAF8F2] p-3 space-y-2.5">
        <div className="font-mono text-xs text-[#D9F04A]">Archival Exhibit · Plate 01</div>
        {!posterFailed ? (
          <img
            src="/assets/aistudio/image_962984cc.png"
            alt="CRAFT Underground Creative City Reference Poster"
            referrerPolicy="no-referrer"
            onError={() => setPosterFailed(true)}
            className="w-full h-auto block border border-[#FAF8F2]/15"
          />
        ) : (
          <div className="aspect-[2/3] bg-[#20232A] flex items-center justify-center text-sm font-display">
            CRAFT — MAKE WORK MOVE.
          </div>
        )}
        <p className="text-xs text-[#F1EEE6]/75 leading-relaxed">
          Visual art direction bible uniting all nine CRAFT districts under one illustrated underground universe.
        </p>
      </aside>
    </div>
  );
}

/* ========================================================================= */
/* 09. THE PORTAL GATE — Integration & Administration (LIVE BACKEND!)        */
/* ========================================================================= */
export function PortalGateWorkspace({
  health,
  meta,
  isError,
  isFetching,
  onRefresh,
}: {
  health?: HealthStatus;
  meta?: MetaInfo;
  isError: boolean;
  isFetching: boolean;
  onRefresh: () => void;
}) {
  const connectors = [
    { name: 'Git Providers (GitHub / Forgejo)', scope: 'Repos, branches, PR webhooks', status: 'Planned Phase 02' },
    { name: 'MCP Server Bridge', scope: 'Tool discovery for Crew District agents', status: 'Protocol Ready' },
    { name: 'Outbound Webhooks', scope: 'Signed event dispatch from Circuit Lab', status: 'Planned Phase 02' },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Live Backend & SQLite Telemetry Panel */}
      <section className="lg:col-span-6 space-y-3">
        <div className="flex items-center justify-between border-b border-[#17191E]/20 pb-2">
          <h2 className="font-display text-lg font-extrabold text-[#17191E]">
            Live System Diagnostics
          </h2>
          <CraftButton variant="paper" size="sm" onClick={onRefresh} disabled={isFetching}>
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Re-check API</span>
          </CraftButton>
        </div>

        <div className="p-4 bg-[#17191E] text-[#FAF8F2] border-[1.5px] border-[#17191E] space-y-4">
          <StatusIndicator
            surface="dark"
            status={isError ? 'error' : health?.status === 'ok' ? 'healthy' : 'warning'}
            label={
              isError
                ? 'Backend connection error'
                : health?.status === 'ok'
                ? 'Live Backend Healthy · SQLite Ready'
                : 'Connecting to /api/health…'
            }
          />

          <dl className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs font-mono pt-3 border-t border-[#FAF8F2]/15">
            <dt className="text-[#81858D]">GET /api/health</dt>
            <dd className="text-right text-[#D9F04A]">{health?.status ?? 'pending'}</dd>

            <dt className="text-[#81858D]">SQLite Connected</dt>
            <dd className="text-right">{health?.database.connected ? 'true' : 'false'}</dd>

            <dt className="text-[#81858D]">Migrations Applied</dt>
            <dd className="text-right">{health?.database.migrationsApplied ?? 0}</dd>

            <dt className="text-[#81858D]">Database File</dt>
            <dd className="text-right truncate">{health?.database.path ?? '—'}</dd>

            <dt className="text-[#81858D]">Rust / Loco Scaffold</dt>
            <dd className="text-right">{health?.runtime.rustScaffoldPath ?? 'apps/server'}</dd>

            <dt className="text-[#81858D]">GET /api/meta Version</dt>
            <dd className="text-right">{meta?.version ?? '—'}</dd>

            <dt className="text-[#81858D]">Desktop Target</dt>
            <dd className="text-right">{meta?.desktopReady ?? 'Tauri 2 Compatible'}</dd>

            <dt className="text-[#81858D]">Workspaces / Items</dt>
            <dd className="text-right">
              {meta ? `${meta.workspacesCount} / ${meta.workItemsCount}` : '—'}
            </dd>
          </dl>
        </div>
      </section>

      {/* External Gateway Connectors */}
      <section className="lg:col-span-6 space-y-3">
        <div className="flex items-baseline justify-between border-b border-[#17191E]/20 pb-2">
          <h2 className="font-display text-lg font-extrabold text-[#17191E]">
            External Gateways &amp; Permissions
          </h2>
          <span className="font-mono text-xs text-[#81858D]">Preview Registry</span>
        </div>

        <DataTable
          rowKey={(r) => r.name}
          rows={connectors}
          columns={[
            { key: 'name', header: 'Connector', render: (r) => <span className="font-semibold">{r.name}</span> },
            { key: 'scope', header: 'Scope', render: (r) => <span className="text-xs text-[#20232A]/80">{r.scope}</span> },
            { key: 'status', header: 'Stage', align: 'right', render: (r) => <span className="text-xs text-[#C94D2B]">{r.status}</span> },
          ]}
        />
      </section>
    </div>
  );
}
