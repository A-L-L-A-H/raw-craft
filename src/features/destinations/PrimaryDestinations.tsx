import React, { useState } from 'react';
import type { WorkItemRecord } from '../../server/db';
import {
  ActivityItem,
  AgentIdentity,
  CraftButton,
  DataTable,
  EmptyState,
  WorkItemRow,
} from '../../components/primitives/CraftPrimitives';

/* ========================================================================= */
/* 01. THE HEADQUARTERS — Company OS                                         */
/* ========================================================================= */
export function HeadquartersWorkspace() {
  const teams = [
    { name: 'Core Systems', lead: 'Kade R.', headcount: '6 humans · 3 agents', focus: 'Rust/SQLite API & migrations' },
    { name: 'World & Craft Design', lead: 'Mina K.', headcount: '4 humans · 1 agent', focus: 'Illustrated world & design system' },
    { name: 'Agent Operations', lead: 'Sora T.', headcount: '3 humans · 8 agents', focus: 'Routing, approvals, safety gates' },
  ];

  const budgets = [
    { unit: 'Engineering & Build', allocated: '$42,000', used: '$27,450', status: 'On track' },
    { unit: 'AI Model Routing', allocated: '$18,500', used: '$11,220', status: 'Under cap' },
    { unit: 'Design & Research', allocated: '$14,000', used: '$9,800', status: 'On track' },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <section className="lg:col-span-7 space-y-4">
        <div className="flex items-baseline justify-between border-b border-[#17191E]/20 pb-2">
          <h2 className="font-display text-lg font-extrabold text-[#17191E]">
            Teams &amp; Organization
          </h2>
          <span className="font-mono text-xs text-[#81858D]">Preview Snapshot · Phase 01</span>
        </div>

        <DataTable
          rowKey={(r) => r.name}
          rows={teams}
          columns={[
            { key: 'name', header: 'Unit', render: (r) => <span className="font-semibold">{r.name}</span> },
            { key: 'lead', header: 'Lead', render: (r) => r.lead },
            { key: 'headcount', header: 'Crew Mix', render: (r) => <span className="font-mono text-xs">{r.headcount}</span> },
            { key: 'focus', header: 'Current Charter', render: (r) => <span className="text-xs text-[#20232A]/80">{r.focus}</span> },
          ]}
        />

        <div className="pt-2 space-y-2">
          <h3 className="font-display text-base font-bold text-[#17191E]">Quarterly Company Goals</h3>
          <div className="bg-[#FAF8F2] border-[1.5px] border-[#17191E] divide-y divide-[#17191E]/12">
            {[
              { goal: 'Establish CRAFT World Foundation (Prompt 01)', owner: 'World & Craft Design', progress: 'In Progress' },
              { goal: 'Unified SQLite + Rust/Loco API contract', owner: 'Core Systems', progress: 'Active' },
              { goal: 'Human-in-the-loop agent approval rails', owner: 'Agent Operations', progress: 'Planned (Phase 02)' },
            ].map((item) => (
              <div key={item.goal} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm">
                <div>
                  <div className="font-semibold text-[#17191E]">{item.goal}</div>
                  <div className="text-xs text-[#20232A]/70">{item.owner}</div>
                </div>
                <span className="font-mono text-xs font-semibold text-[#C94D2B] whitespace-nowrap">
                  {item.progress}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <aside className="lg:col-span-5 space-y-4">
        <div className="flex items-baseline justify-between border-b border-[#17191E]/20 pb-2">
          <h2 className="font-display text-lg font-extrabold text-[#17191E]">Operating Budgets</h2>
          <span className="font-mono text-xs text-[#81858D]">Q4 Envelope</span>
        </div>

        <DataTable
          rowKey={(r) => r.unit}
          rows={budgets}
          columns={[
            { key: 'unit', header: 'Department', render: (r) => <span className="font-medium">{r.unit}</span> },
            { key: 'used', header: 'Spent', align: 'right', render: (r) => r.used },
            { key: 'allocated', header: 'Cap', align: 'right', render: (r) => r.allocated },
          ]}
        />

        <div className="p-4 bg-[#17191E] text-[#FAF8F2] border-[1.5px] border-[#17191E] space-y-2">
          <div className="font-mono text-xs text-[#D9F04A]">Company Charter</div>
          <p className="font-display text-base font-bold leading-snug">
            One workspace. Humans and agents. One delivery system.
          </p>
          <p className="text-xs text-[#F1EEE6]/75 leading-relaxed">
            Full Company OS budgeting, org permissions, and headcount planning unlock in subsequent phases on top of this modular monolith.
          </p>
        </div>
      </aside>
    </div>
  );
}

/* ========================================================================= */
/* 02. THE MISSION YARD — Work OS (Wired Live to SQLite work_items!)         */
/* ========================================================================= */
export function MissionYardWorkspace({
  items,
  isLoading,
  onCycleStatus,
  onOpenQuickCreate,
}: {
  items: WorkItemRecord[];
  isLoading: boolean;
  onCycleStatus: (item: WorkItemRecord) => void;
  onOpenQuickCreate: () => void;
}) {
  const [filter, setFilter] = useState<'all' | 'open' | 'in_progress' | 'done'>('all');

  const filtered = filter === 'all' ? items : items.filter((i) => i.status === filter);
  const openCount = items.filter((i) => i.status === 'open').length;
  const activeCount = items.filter((i) => i.status === 'in_progress').length;
  const doneCount = items.filter((i) => i.status === 'done').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Interactive Filter Segmented Control */}
        <div className="inline-flex items-center border-[1.5px] border-[#17191E] bg-[#FAF8F2] p-0.5">
          {(
            [
              ['all', `All (${items.length})`],
              ['open', `Open (${openCount})`],
              ['in_progress', `In Progress (${activeCount})`],
              ['done', `Done (${doneCount})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 text-xs font-mono font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                filter === key
                  ? 'bg-[#17191E] text-[#FAF8F2]'
                  : 'text-[#17191E] hover:bg-[#F1EEE6]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-[#20232A]/75">
            Live SQLite Queue · Click checkboxes to advance status
          </span>
          <CraftButton variant="primary" size="sm" onClick={onOpenQuickCreate}>
            Log Mission Item
          </CraftButton>
        </div>
      </div>

      {isLoading ? (
        <div className="p-6 border-[1.5px] border-[#17191E] bg-[#FAF8F2] font-mono text-xs text-[#20232A]/70">
          Loading mission items from SQLite…
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No items in this lane"
          description="Use Quick Create to log a task, issue, or agent run persisted directly to SQLite."
          actionLabel="Create Work Item"
          onAction={onOpenQuickCreate}
        />
      ) : (
        <div className="border-[1.5px] border-[#17191E] bg-[#F1EEE6]">
          {filtered.map((item) => (
            <WorkItemRow
              key={item.id}
              id={item.id}
              title={item.title}
              kind={`${item.kind} · ${item.destinationSlug}`}
              status={item.status}
              priority={item.priority}
              assignee={item.assignee}
              onCycleStatus={() => onCycleStatus(item)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ========================================================================= */
/* 03. THE GARAGE — Build OS                                                 */
/* ========================================================================= */
export function GarageWorkspace() {
  const repos = [
    { repo: 'craft/world-web', branch: 'main', pr: '#48 World hotspot keyboard focus', build: 'Passing', release: 'v0.1.0-world' },
    { repo: 'craft/server-core', branch: 'feat/sqlite-meta', pr: '#45 SQLite migration check', build: 'Passing', release: 'v0.1.0-alpha' },
    { repo: 'craft/agent-sdk', branch: 'chore/approval-hooks', pr: '#41 Approval contract stub', build: 'Queued', release: 'v0.0.9' },
  ];

  const stages = [
    { step: '01', name: 'Type & Lint', duration: '4.2s', state: 'Passed' },
    { step: '02', name: 'Unit Tests', duration: '1.8s', state: 'Passed' },
    { step: '03', name: 'Bundle SPA', duration: '6.1s', state: 'Passed' },
    { step: '04', name: 'Release Cut', duration: 'Ready', state: 'Standby' },
  ];

  return (
    <div className="space-y-6">
      {/* Pipeline Strip */}
      <section className="space-y-2.5">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-lg font-extrabold text-[#17191E]">
            Active Build Pipeline
          </h2>
          <span className="font-mono text-xs text-[#81858D]">Preview Pipeline · main</span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {stages.map((s) => (
            <div
              key={s.step}
              className="p-3.5 bg-[#FAF8F2] border-[1.5px] border-[#17191E] flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between font-mono text-xs">
                <span className="font-bold text-[#C94D2B]">{s.step}</span>
                <span className="text-[#20232A]/75">{s.duration}</span>
              </div>
              <div className="font-display font-bold text-base text-[#17191E]">{s.name}</div>
              <div className="font-mono text-xs text-[#17191E]">{s.state}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Repository Table */}
      <section className="space-y-2.5">
        <h2 className="font-display text-lg font-extrabold text-[#17191E]">
          Repositories &amp; Branches
        </h2>
        <DataTable
          rowKey={(r) => r.repo}
          rows={repos}
          columns={[
            { key: 'repo', header: 'Repository', render: (r) => <span className="font-mono font-semibold">{r.repo}</span> },
            { key: 'branch', header: 'Branch', render: (r) => <span className="font-mono text-xs">{r.branch}</span> },
            { key: 'pr', header: 'Latest Pull Request', render: (r) => r.pr },
            { key: 'build', header: 'Pipeline', render: (r) => <span className="font-mono text-xs font-semibold text-[#C94D2B]">{r.build}</span> },
            { key: 'release', header: 'Release', align: 'right', render: (r) => r.release },
          ]}
        />
      </section>
    </div>
  );
}

/* ========================================================================= */
/* 04. THE CREW DISTRICT — Agent OS                                          */
/* ========================================================================= */
export function CrewDistrictWorkspace() {
  const [approvedIds, setApprovedIds] = useState<string[]>([]);

  const agents = [
    {
      id: 'ag-1',
      name: 'Patchbot-04',
      role: 'Release & PR Triage',
      avatar: 'crt-bot' as const,
      statusText: 'Awaiting approval',
      budget: '$14.20 / $50',
      schedule: 'Every PR merge',
    },
    {
      id: 'ag-2',
      name: 'Relay-Owl',
      role: 'Model Routing Guardian',
      avatar: 'owl-router' as const,
      statusText: 'Monitoring lanes',
      budget: '$8.60 / $40',
      schedule: 'Continuous',
    },
    {
      id: 'ag-3',
      name: 'Build-Rig-09',
      role: 'CI Failure Investigator',
      avatar: 'wrench-rig' as const,
      statusText: 'Standby',
      budget: '$4.10 / $35',
      schedule: 'On pipeline red',
    },
    {
      id: 'ag-4',
      name: 'Archive-Cat',
      role: 'SOP & Skill Curator',
      avatar: 'ink-cat' as const,
      statusText: 'Indexed 24 docs',
      budget: '$2.90 / $20',
      schedule: 'Nightly 02:00 UTC',
    },
  ];

  const toggleApprove = (id: string) => {
    setApprovedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <section className="lg:col-span-8 space-y-3">
        <div className="flex items-baseline justify-between border-b border-[#17191E]/20 pb-2">
          <h2 className="font-display text-lg font-extrabold text-[#17191E]">
            Agent Directory &amp; Schedules
          </h2>
          <span className="font-mono text-xs text-[#81858D]">Preview Crew · 4 Active Units</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {agents.map((ag) => (
            <div
              key={ag.id}
              className="p-4 bg-[#FAF8F2] border-[1.5px] border-[#17191E] space-y-3"
            >
              <AgentIdentity
                name={ag.name}
                role={ag.role}
                avatar={ag.avatar}
                statusText={ag.statusText}
              />
              <div className="pt-2 border-t border-[#17191E]/12 flex items-center justify-between font-mono text-xs text-[#20232A]/80">
                <span>{ag.schedule}</span>
                <span className="font-semibold text-[#17191E]">{ag.budget}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <aside className="lg:col-span-4 space-y-3">
        <div className="flex items-baseline justify-between border-b border-[#17191E]/20 pb-2">
          <h2 className="font-display text-lg font-extrabold text-[#17191E]">Approvals Gate</h2>
          <span className="font-mono text-xs text-[#C94D2B]">Human Review</span>
        </div>

        {[
          {
            id: 'apr-1',
            agent: 'Patchbot-04',
            summary: 'Archive 3 merged branches in craft/world-web',
          },
          {
            id: 'apr-2',
            agent: 'Archive-Cat',
            summary: 'Update Design System zine guide with v0.1 tokens',
          },
        ].map((req) => {
          const isApproved = approvedIds.includes(req.id);
          return (
            <div
              key={req.id}
              className="p-4 bg-[#FAF8F2] border-[1.5px] border-[#17191E] space-y-3"
            >
              <div className="font-mono text-xs text-[#C94D2B]">{req.agent}</div>
              <p className="text-sm font-medium text-[#17191E]">{req.summary}</p>
              <CraftButton
                variant={isApproved ? 'ink' : 'primary'}
                size="sm"
                onClick={() => toggleApprove(req.id)}
              >
                {isApproved ? 'Approved (Undo)' : 'Approve Run'}
              </CraftButton>
            </div>
          );
        })}

        <div className="pt-2">
          <ActivityItem
            actor="Relay-Owl"
            action="verified fallback latency for"
            target="Signal Tower"
            timestamp="6m ago"
          />
        </div>
      </aside>
    </div>
  );
}

/* ========================================================================= */
/* 05. THE WORKSHOP — Coding Studio                                          */
/* ========================================================================= */
const STUDIO_FILES: Record<string, { path: string; lang: string; content: string }> = {
  'server.ts': {
    path: 'server.ts',
    lang: 'TypeScript',
    content: `import express from 'express';
import { CraftDatabase } from './src/server/db.ts';

const app = express();
const db = new CraftDatabase();

app.get('/api/health', (_req, res) => {
  const health = db.getHealth();
  res.status(health.status === 'ok' ? 200 : 503).json(health);
});

app.get('/api/meta', (_req, res) => {
  res.json(db.getMeta());
});`,
  },
  'apps/server/src/app.rs': {
    path: 'apps/server/src/app.rs',
    lang: 'Rust · Loco.rs',
    content: `impl Hooks for App {
    fn app_name() -> &'static str {
        "craft-server"
    }

    fn routes(_ctx: &AppContext) -> AppRoutes {
        AppRoutes::with_default_routes()
            .prefix("/api")
            .add_route(controllers::health::routes())
            .add_route(controllers::meta::routes())
    }
}`,
  },
  'migrations/001_init.sql': {
    path: 'migrations/001_init.sql',
    lang: 'SQLite DDL',
    content: `CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  motto TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS work_items (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  destination_slug TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
);`,
  },
};

export function WorkshopWorkspace() {
  const [selectedFile, setSelectedFile] = useState<string>('server.ts');
  const [activeTab, setActiveTab] = useState<'editor' | 'diff' | 'terminal'>('editor');

  const file = STUDIO_FILES[selectedFile] ?? STUDIO_FILES['server.ts'];

  return (
    <div className="border-[2px] border-[#17191E] bg-[#17191E] text-[#FAF8F2] overflow-hidden">
      {/* Studio Tab Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#20232A] border-b border-[#FAF8F2]/15">
        <div className="flex items-center gap-1">
          {(
            [
              ['editor', 'Editor'],
              ['diff', 'Diff Review'],
              ['terminal', 'Terminal'],
            ] as const
          ).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-1 text-xs font-mono cursor-pointer transition-colors ${
                activeTab === tab
                  ? 'bg-[#FF6A24] text-[#17191E] font-bold'
                  : 'text-[#F1EEE6]/80 hover:text-[#FAF8F2]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="font-mono text-xs text-[#81858D]">
          {file.path} · {file.lang}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 min-h-[300px]">
        {/* File Explorer Rail */}
        <aside className="md:col-span-4 lg:col-span-3 border-b md:border-b-0 md:border-r border-[#FAF8F2]/15 p-3 space-y-1">
          <div className="font-mono text-[11px] text-[#81858D] px-2 pb-1">Repository Files</div>
          {Object.keys(STUDIO_FILES).map((filePath) => (
            <button
              key={filePath}
              type="button"
              onClick={() => setSelectedFile(filePath)}
              className={`w-full text-left px-2.5 py-2 text-xs font-mono cursor-pointer transition-colors truncate ${
                selectedFile === filePath
                  ? 'bg-[#D9F04A] text-[#17191E] font-semibold'
                  : 'text-[#F1EEE6]/85 hover:bg-[#20232A]'
              }`}
            >
              {filePath}
            </button>
          ))}
        </aside>

        {/* Code / Diff / Terminal Pane */}
        <div className="md:col-span-8 lg:col-span-9 p-4 font-mono text-xs leading-relaxed overflow-x-auto">
          {activeTab === 'editor' ? (
            <pre className="text-[#F1EEE6] whitespace-pre">{file.content}</pre>
          ) : activeTab === 'diff' ? (
            <pre className="whitespace-pre">
              <span className="text-[#81858D]">--- a/apps/server/src/app.rs</span>
              {'\n'}
              <span className="text-[#81858D]">+++ b/apps/server/src/app.rs</span>
              {'\n'}
              <span className="text-[#D9F04A]">+    AppRoutes::with_default_routes()</span>
              {'\n'}
              <span className="text-[#D9F04A]">+        .prefix(&quot;/api&quot;)</span>
              {'\n'}
              <span className="text-[#D9F04A]">+        .add_route(controllers::health::routes())</span>
              {'\n'}
              <span className="text-[#D9F04A]">+        .add_route(controllers::meta::routes())</span>
            </pre>
          ) : (
            <pre className="text-[#D9F04A] whitespace-pre">{`$ craft workspace status
Repository: craft (modular monolith)
Migrations: 001_init.sql applied
Endpoints:  GET /api/health · GET /api/meta · /api/work-items
Session:    Interactive coding studio preview ready`}</pre>
          )}
        </div>
      </div>
    </div>
  );
}
