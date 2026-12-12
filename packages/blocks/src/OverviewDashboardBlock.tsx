import React from 'react';
import {
  ArrowRight,
  Compass,
  Play,
  Plus,
  Radio,
  SlidersHorizontal,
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
import { computeContinentCoverage } from '../../../src/app/shell/layoutEngine';
import { DestinationVignette } from '../../../src/design/illustration/CraftBrandMarks';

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
  num: string;
  route: string;
  title: string;
  worldSlug: WorldSlug;
  outcome: string;
  cta: string;
}> = [
  {
    num: '01',
    route: 'Sales → Finance',
    title: 'Close a B2B Deal in The Exchange',
    worldSlug: 'exchange',
    outcome:
      'Inspect a live CRM deal, advance its stage to Closed Won, and emit a live Nexus handoff pulse toward Treasury.',
    cta: 'Enter 10 The Exchange',
  },
  {
    num: '02',
    route: 'Retail → Logistics',
    title: 'Restock Low Inventory in Commerce Harbor',
    worldSlug: 'commerce-harbor',
    outcome:
      'Trigger +25 Restock on a low-stock SKU, toggle live storefront channels, and dispatch freight to Supply Yard.',
    cta: 'Enter 14 Commerce Harbor',
  },
  {
    num: '03',
    route: 'Infra → Telemetry',
    title: 'Scale Compute Nodes in The Cloudworks',
    worldSlug: 'cloudworks',
    outcome:
      'Scale an edge cluster +1 Node in SQLite and watch live operational pulses travel across the Universe map.',
    cta: 'Enter 21 The Cloudworks',
  },
];

/**
 * CRAFT Broadsheet Dispatch (/dashboard)
 * Replaces the generic boxed SaaS dashboard with an edge-to-edge graphic-novel broadsheet spread.
 */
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
  const coverage = computeContinentCoverage(enabledWorlds, workItems);

  return (
    <main className="min-h-[100dvh] bg-[var(--craft-canvas)] text-[var(--craft-text)]">
      {/* =================================================================== */}
      {/* FULL-BLEED BROADSHEET MASTHEAD                                      */}
      {/* =================================================================== */}
      <header className="bg-[var(--craft-surface)] px-5 sm:px-8 py-6 sm:py-7 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-[var(--craft-muted)]">
            <span className="font-extrabold text-[#C94D2B] dark:text-[#D9F04A]">{workspaceName}</span>
            <span aria-hidden="true">/</span>
            <span>Broadsheet Dispatch</span>
            {user ? (
              <>
                <span aria-hidden="true">·</span>
                <span>Operator: {user.name}</span>
              </>
            ) : null}
          </div>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.03] craft-headline-balance">
            Make Work Move across 27 interconnected worlds.
          </h1>
          <p className="text-sm text-[var(--craft-muted)] leading-relaxed max-w-2xl">
            Every deal, storefront SKU, engineering sprint, agent run, and cloud cluster lives in
            one live SQLite operating system—linked spatially across three continents.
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
            <span>Open Spatial Universe</span>
          </CraftButton>
          <CraftButton
            variant="acid"
            onClick={() => {
              sfx.play('click');
              onOpenQuickCreate();
            }}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Dispatch Item</span>
          </CraftButton>
          <CraftButton
            variant="paper"
            onClick={() => {
              sfx.play('click');
              onOpenSettings();
            }}
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            <span>System</span>
          </CraftButton>
        </div>
      </header>

      {/* FLUSH ARCHITECTURAL LEDGER INDEX STRIP (NO BOXED KPI CARDS) */}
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
            detail: `${workItems.length} persisted in SQLite`,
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
            detail: 'Zero-migration ORM registry',
          },
        ]}
      />

      {/* =================================================================== */}
      {/* ASYMMETRIC 5/7 GRAPHIC-NOVEL BROADSHEET SPREAD                      */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 xl:grid-cols-12 min-h-[calc(100dvh-230px)]">
        {/* LEFT COLUMN (5/12): DARK INK FEATURE STRIP — SCENARIOS + NEXUS WIRE */}
        <div className="xl:col-span-5 bg-[#17191E] text-[#FAF8F2] border-b-[2px] xl:border-b-0 xl:border-r-[2px] border-[var(--craft-border)] craft-halftone-dark flex flex-col">
          {/* Numbered Comic Action Strips */}
          <section className="p-5 sm:p-7 space-y-4 border-b border-[#FAF8F2]/15">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <div className="font-mono text-[11px] font-bold text-[#D9F04A]">
                  Interactive Field Flows
                </div>
                <h2 className="font-display text-xl font-extrabold tracking-tight text-[#FAF8F2]">
                  3 Live Cross-World Scenarios
                </h2>
              </div>
              <span className="font-mono text-[11px] text-[#A1A7B5] tabular-nums">01 — 03</span>
            </div>

            <div className="divide-y divide-[#FAF8F2]/15 border-y border-[#FAF8F2]/20">
              {GUIDED_DEMOS.map((demo) => (
                <article key={demo.worldSlug} className="py-4 flex items-start gap-4">
                  <div className="font-display text-3xl font-extrabold text-[#FF6A24] leading-none tabular-nums shrink-0 w-10">
                    {demo.num}
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="font-mono text-[11px] text-[#D9F04A]">{demo.route}</div>
                    <h3 className="font-display text-base font-bold text-[#FAF8F2] leading-snug">
                      {demo.title}
                    </h3>
                    <p className="text-xs text-[#C8CBD3] leading-relaxed">{demo.outcome}</p>
                    <button
                      type="button"
                      onClick={() => {
                        sfx.play('portal');
                        onNavigateWorld(demo.worldSlug);
                      }}
                      className="mt-1 inline-flex items-center gap-2 px-3 py-1.5 bg-[#D9F04A] hover:bg-[#e7f875] text-[#17191E] font-mono text-xs font-extrabold transition-colors cursor-pointer"
                    >
                      <Play className="w-3 h-3" aria-hidden="true" />
                      <span>{demo.cta}</span>
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* Live Cross-Department Nexus Wire */}
          <section className="p-5 sm:p-7 space-y-3 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-extrabold flex items-center gap-2 text-[#FAF8F2]">
                <Radio className="w-4 h-4 text-[#FF6A24]" aria-hidden="true" />
                <span>Live Nexus Wire</span>
              </h2>
              <span className="font-mono text-[11px] text-[#A1A7B5] tabular-nums">
                {nexusEvents.length} events
              </span>
            </div>

            <ul className="divide-y divide-[#FAF8F2]/12">
              {nexusEvents.slice(0, 7).map((ev) => {
                const toWorld = getWorldBySlug(ev.toWorldSlug);
                return (
                  <li key={ev.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="font-bold text-[#D9F04A] truncate">
                        WF-{ev.workflowCode} · {ev.fromWorldSlug} → {ev.toWorldSlug}
                      </span>
                      {toWorld ? (
                        <button
                          type="button"
                          onClick={() => {
                            sfx.play('portal');
                            onNavigateWorld(toWorld.slug);
                          }}
                          className="text-[#FF6A24] hover:text-[#FAF8F2] font-bold cursor-pointer shrink-0"
                        >
                          Inspect →
                        </button>
                      ) : null}
                    </div>
                    <p className="text-xs text-[#E3E1D8] leading-snug">{ev.summary}</p>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        {/* RIGHT COLUMN (7/12): 3-CONTINENT ARCHIVAL WORLD INDEX MATRIX */}
        <section className="xl:col-span-7 bg-[var(--craft-surface)] divide-y-[2px] divide-[var(--craft-border)]">
          {CONTINENTS.map((cont) => {
            const worlds = getWorldsByContinent(cont.id);
            const cov = coverage.find((c) => c.id === cont.id);
            return (
              <div key={cont.id} className="p-5 sm:p-7 space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-[var(--craft-border)]/25">
                  <div className="flex items-baseline gap-3">
                    <span
                      className="font-display text-2xl sm:text-3xl font-extrabold leading-none px-2 py-0.5 text-[#17191E]"
                      style={{ backgroundColor: cont.accentCue }}
                    >
                      {cont.roman}
                    </span>
                    <div>
                      <h2 className="font-display text-xl font-extrabold tracking-tight leading-none">
                        {cont.name}
                      </h2>
                      <p className="text-xs text-[var(--craft-muted)] mt-1">{cont.subtitle}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 font-mono text-xs">
                    <span className="text-[var(--craft-muted)] tabular-nums">
                      {cov?.activeCount ?? 0}/{worlds.length} active · {cov?.openItemCount ?? 0} open
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        sfx.play('portal');
                        onNavigateContinent(cont.id);
                      }}
                      className="font-bold text-[#C94D2B] dark:text-[#FF6A24] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Enter Map →
                    </button>
                  </div>
                </div>

                {/* Tactile 3x3 World Stamp Index */}
                <div className="grid grid-cols-1 sm:grid-cols-3 border-t border-l border-[var(--craft-border)]/30">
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
                        className={`group text-left p-3.5 border-r border-b border-[var(--craft-border)]/30 transition-colors cursor-pointer flex items-start gap-3 ${
                          active
                            ? 'bg-[var(--craft-surface)] hover:bg-[#FF6A24] hover:text-[#17191E]'
                            : 'bg-[var(--craft-surface-alt)]/60 opacity-75 hover:opacity-100 hover:bg-[var(--craft-surface-alt)]'
                        }`}
                      >
                        <DestinationVignette
                          slug={w.slug}
                          className="w-9 h-9 shrink-0 mt-0.5"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1 font-mono text-[10.5px]">
                            <span className="font-extrabold text-[#C94D2B] dark:text-[#D9F04A] group-hover:text-[#17191E] tabular-nums">
                              {w.number}
                            </span>
                            <span className="text-[var(--craft-muted)] group-hover:text-[#17191E]/80 truncate">
                              {w.category}
                            </span>
                          </div>
                          <div className="font-display font-bold text-sm truncate mt-0.5">
                            {w.name}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      </div>
    </main>
  );
}
