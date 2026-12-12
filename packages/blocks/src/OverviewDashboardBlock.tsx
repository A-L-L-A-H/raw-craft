import React from 'react';
import {
  ArrowRight,
  Compass,
  Layers,
  Play,
  Radio,
  Sparkles,
} from 'lucide-react';
import { CraftButton, WorldKpiStrip } from '@craft/ui';
import { useSfx } from '@craft/sfx';
import type { AuthUserRecord, NexusEventRecord, WorkItemRecord } from '@craft/kernel';
import {
  CONTINENTS,
  getWorldBySlug,
  getWorldsByContinent,
  type ContinentId,
  type WorldSlug,
} from '../../../src/app/world/universeRegistry';

interface OverviewDashboardBlockProps {
  user: AuthUserRecord | null;
  workspaceName: string;
  enabledWorlds: string[];
  workItems: WorkItemRecord[];
  nexusEvents: NexusEventRecord[];
  onNavigateUniverse: () => void;
  onNavigateContinent: (id: ContinentId) => void;
  onNavigateWorld: (slug: WorldSlug) => void;
  onOpenSettings: () => void;
  onOpenQuickCreate: () => void;
}

const GUIDED_DEMOS: Array<{
  step: string;
  title: string;
  worldSlug: WorldSlug;
  outcome: string;
  cta: string;
}> = [
  {
    step: 'Scenario 01 · Sales → Finance',
    title: 'Close a B2B Deal in The Exchange',
    worldSlug: 'exchange',
    outcome:
      'Click any deal row to inspect full details, advance its stage to Closed Won, and emit a live Nexus pulse toward Treasury.',
    cta: 'Open 10 The Exchange',
  },
  {
    step: 'Scenario 02 · Retail → Logistics',
    title: 'Restock Low Inventory in Commerce Harbor',
    worldSlug: 'commerce-harbor',
    outcome:
      'Trigger +25 Restock on a low-stock SKU, toggle live storefront channels, and dispatch freight to Supply Yard.',
    cta: 'Open 14 Commerce Harbor',
  },
  {
    step: 'Scenario 03 · Infra → Telemetry',
    title: 'Scale Compute Nodes in The Cloudworks',
    worldSlug: 'cloudworks',
    outcome:
      'Scale an active edge cluster +1 Node in SQLite and watch live pulses stream across the Universe map.',
    cta: 'Open 21 The Cloudworks',
  },
];

export function OverviewDashboardBlock({
  user,
  workspaceName,
  enabledWorlds,
  workItems,
  nexusEvents,
  onNavigateUniverse,
  onNavigateContinent,
  onNavigateWorld,
  onOpenSettings,
  onOpenQuickCreate,
}: OverviewDashboardBlockProps) {
  const sfx = useSfx();
  const openTasks = workItems.filter((i) => i.status !== 'done').length;

  return (
    <main className="min-h-[calc(100dvh-3.5rem)] bg-[var(--craft-canvas)] text-[var(--craft-text)] px-4 sm:px-8 py-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Crystal-Clear Product Mission Banner */}
        <section className="bg-[var(--craft-surface)] border-[2px] border-[var(--craft-border)] p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="font-mono text-xs font-bold text-[#C94D2B] dark:text-[#D9F04A]">
              {workspaceName} · Welcome{user ? `, ${user.name}` : ''}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight craft-headline-balance">
              CRAFT is your all-in-one company OS across 27 interconnected departments.
            </h1>
            <p className="text-sm text-[var(--craft-muted)] leading-relaxed">
              Manage CRM deals, invoices, storefronts, warehouses, engineering repos, AI agents,
              cloud infrastructure, and legal contracts in one place. Every edit saves live to
              SQLite and links automatically across departments.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <CraftButton
              variant="primary"
              onClick={() => {
                sfx.play('portal');
                onNavigateUniverse();
              }}
            >
              <Compass className="w-4 h-4" aria-hidden="true" />
              <span>Explore Universe Map</span>
            </CraftButton>
            <CraftButton
              variant="paper"
              onClick={() => {
                sfx.play('click');
                onOpenQuickCreate();
              }}
            >
              <span>Create Work Item</span>
            </CraftButton>
          </div>
        </section>

        {/* 4 Clean Executive KPI Metrics */}
        <WorldKpiStrip
          metrics={[
            {
              label: 'Active Worlds',
              value: `${enabledWorlds.length}/27`,
              detail: '3 Continents · Plug-and-play',
            },
            {
              label: 'Open Work Items',
              value: openTasks,
              detail: `${workItems.length} total deliverables`,
              accent: openTasks > 0,
            },
            {
              label: 'Live Nexus Pulses',
              value: nexusEvents.length,
              detail: 'Cross-department handoffs',
            },
            {
              label: 'Auto-Synced Models',
              value: 54,
              detail: 'Zero-migration SQLite ORM',
            },
          ]}
        />

        {/* 3 Guided Interactive Demo Scenarios (Instant Clarity!) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#FF6A24]" aria-hidden="true" />
                <span>Start Here: 3 Live Interactive Demo Flows</span>
              </h2>
              <p className="text-xs text-[var(--craft-muted)]">
                Try any real workflow below — all edits and actions persist in SQLite.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                sfx.play('click');
                onOpenSettings();
              }}
              className="font-mono text-xs text-[#FF6A24] hover:underline cursor-pointer whitespace-nowrap"
            >
              Theme & SFX Settings →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {GUIDED_DEMOS.map((demo) => (
              <div
                key={demo.worldSlug}
                className="bg-[var(--craft-surface)] border-[1.5px] border-[var(--craft-border)] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="font-mono text-[11px] font-bold text-[#C94D2B] dark:text-[#D9F04A]">
                    {demo.step}
                  </div>
                  <h3 className="font-display font-bold text-base leading-snug">{demo.title}</h3>
                  <p className="text-xs text-[var(--craft-muted)] leading-relaxed">
                    {demo.outcome}
                  </p>
                </div>
                <CraftButton
                  variant="acid"
                  size="sm"
                  className="w-full justify-between"
                  onClick={() => {
                    sfx.play('portal');
                    onNavigateWorld(demo.worldSlug);
                  }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{demo.cta}</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </CraftButton>
              </div>
            ))}
          </div>
        </section>

        {/* Bottom 2-Column Directory & Live Feed */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: 3 Continents Quick Launcher */}
          <section className="lg:col-span-7 bg-[var(--craft-surface)] border-[1.5px] border-[var(--craft-border)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-base flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#FF6A24]" aria-hidden="true" />
                <span>27 Departments by Continent</span>
              </h2>
              <button
                type="button"
                onClick={() => {
                  sfx.play('portal');
                  onNavigateUniverse();
                }}
                className="font-mono text-xs text-[#FF6A24] hover:underline cursor-pointer"
              >
                Full Map →
              </button>
            </div>

            <div className="space-y-4">
              {CONTINENTS.map((cont) => {
                const worlds = getWorldsByContinent(cont.id);
                return (
                  <div key={cont.id} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          sfx.play('portal');
                          onNavigateContinent(cont.id);
                        }}
                        className="font-mono text-xs font-bold uppercase tracking-wider text-[#C94D2B] dark:text-[#D9F04A] hover:underline cursor-pointer"
                      >
                        Continent {cont.roman} · {cont.name}
                      </button>
                      <span className="font-mono text-[11px] text-[var(--craft-muted)]">
                        {worlds.length} Worlds
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {worlds.map((w) => {
                        const active = enabledWorlds.includes(w.slug);
                        return (
                          <button
                            key={w.slug}
                            type="button"
                            onClick={() => {
                              sfx.play('portal');
                              onNavigateWorld(w.slug);
                            }}
                            className={`text-left px-2.5 py-2 border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[var(--craft-surface-alt)] border-[var(--craft-border)]/45 hover:border-[#FF6A24]'
                                : 'bg-[var(--craft-surface-alt)]/50 border-dashed border-[var(--craft-border)]/30 opacity-80 hover:opacity-100 hover:border-[#FF6A24]'
                            }`}
                          >
                            <div className="font-mono text-[10px] text-[var(--craft-muted)] truncate">
                              {w.number} · {w.category}
                            </div>
                            <div className="font-display font-bold text-xs truncate">
                              {w.name}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right: Live Cross-Department Pulses */}
          <section className="lg:col-span-5 bg-[var(--craft-surface)] border-[1.5px] border-[var(--craft-border)] p-5 space-y-3">
            <h2 className="font-display font-bold text-base flex items-center gap-2">
              <Radio className="w-4 h-4 text-[#FF6A24]" aria-hidden="true" />
              <span>Live Cross-Department Activity</span>
            </h2>
            <ul className="divide-y divide-[var(--craft-border)]/15">
              {nexusEvents.slice(0, 7).map((ev) => {
                const toWorld = getWorldBySlug(ev.toWorldSlug);
                return (
                  <li key={ev.id} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10.5px]">
                      <span className="font-bold text-[#C94D2B] dark:text-[#D9F04A]">
                        WF-{ev.workflowCode} · {ev.fromWorldSlug} → {ev.toWorldSlug}
                      </span>
                      {toWorld ? (
                        <button
                          type="button"
                          onClick={() => {
                            sfx.play('portal');
                            onNavigateWorld(toWorld.slug);
                          }}
                          className="text-[#FF6A24] hover:underline cursor-pointer shrink-0"
                        >
                          Inspect →
                        </button>
                      ) : null}
                    </div>
                    <p className="text-xs text-[var(--craft-text)] leading-snug">{ev.summary}</p>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}
