import {
  ArrowRight,
  Compass,
  Play,
  Plus,
  Radio,
  SlidersHorizontal,
} from 'lucide-react';
import { CraftButton, DestinationVignette, WorldKpiStrip } from '@craft/ui';
import { useSfx } from '@craft/sfx';
import { useQuery } from '@tanstack/react-query';
import { craftQueryKeys, useCraftSdk } from '@craft/sdk';
import {
  computeContinentCoverage,
  CONTINENTS,
  getWorldBySlug,
  getWorldsByContinent,
  type AuthUserRecord,
  type ContinentId,
  type NexusEventRecord,
  type WorkItemRecord,
  type WorldSlug,
} from '@craft/kernel';
import {
  computeContinentWorldCounts,
  countUniverseWorlds,
  describeWorkItemCount,
  summarizeWorkItems,
} from './honestCounters';

interface OverviewDashboardBlockProps {
  user: AuthUserRecord | null;
  workspaceName: string;
  enabledWorlds: string[];
  workItems: WorkItemRecord[];
  nexusEvents: NexusEventRecord[];
  /**
   * How many work items the workspace really holds.
   *
   * The list of the work items is bounded — so the panel that shows it
   * was holding a page and calling it the whole. The server counts the
   * whole, and this is that count.
   */
  workItemsTotal?: number;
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

export function OverviewDashboardBlock({
  user,
  workspaceName,
  enabledWorlds,
  workItems,
  nexusEvents,
  workItemsTotal,
  onNavigateUniverse,
  onNavigateContinent,
  onNavigateWorld,
  onOpenSettings,
  onOpenQuickCreate,
}: OverviewDashboardBlockProps) {
  const sfx = useSfx();
  const sdk = useCraftSdk();
  const openTasks = workItems.filter((i) => i.status !== 'done').length;
  const coverage = computeContinentCoverage(enabledWorlds, workItems);

  // The number of the work items is the number the server counted — and
  // the page the panel holds is said out loud.
  //
  // The panel used to show the length of the page and call it the whole,
  // so it said "200 persisted in SQLite" while the workspace held a
  // thousand and eight hundred.
  const workItemCount = summarizeWorkItems(workItems, workItemsTotal);
  const workItemCountText = describeWorkItemCount(workItemCount);

  // The counters of the continents are counted from the registry — so the
  // denominator is the number of worlds the continent really holds, and
  // the numerator is the number of those that are on.
  const continentCounts = computeContinentWorldCounts(enabledWorlds);
  const universeWorldCount = countUniverseWorlds();

  // The number of models is the number the registry really holds. It used
  // to be written down, and it was wrong.
  const modelsQuery = useQuery({
    queryKey: craftQueryKeys.orm.models(),
    queryFn: () => sdk.orm.listModels(),
  });
  const modelCount = modelsQuery.data?.models.length ?? 0;

  return (
    <main className="min-h-[100dvh] bg-[var(--craft-canvas)] text-[var(--craft-text)]">
      <header className="bg-[var(--craft-surface)] px-5 sm:px-8 py-6 sm:py-7 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-[var(--craft-muted)]">
            <span className="font-extrabold text-rust dark:text-acid">{workspaceName}</span>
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

      <WorldKpiStrip
        metrics={[
          {
            label: 'Active Worlds',
            value: `${enabledWorlds.length}/${universeWorldCount}`,
            detail: '3 Continents · Plug-and-play',
          },
          {
            label: 'Open Work Items',
            value: openTasks,
            // The number of the work items of the workspace, and the page
            // the panel holds — said out loud, so a reader knows that the
            // panel is not showing all of them.
            detail: workItemCountText,
            accent: openTasks > 0,
          },
          {
            label: 'Live Nexus Pulses',
            value: nexusEvents.length,
            // The pulses are the events the Nexus recorded for the
            // workspace — and the panel says how many of them it holds,
            // so the reader knows whether it is the whole of the wire.
            detail:
              nexusEvents.length > 0
                ? `${nexusEvents.length} cross-department handoff${nexusEvents.length === 1 ? '' : 's'} recorded`
                : 'No cross-department handoff recorded',
          },
          {
            label: 'Auto-Synced Models',
            value: modelCount,
            detail: 'Zero-migration ORM registry',
          },
        ]}
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 min-h-[calc(100dvh-230px)]">
        <div className="xl:col-span-5 bg-ink text-warm border-b-[2px] xl:border-b-0 xl:border-r-[2px] border-[var(--craft-border)] craft-halftone-dark flex flex-col">
          <section className="p-5 sm:p-7 space-y-4 border-b border-warm/15">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <div className="font-mono text-[11px] font-bold text-acid">
                  Interactive Field Flows
                </div>
                <h2 className="font-display text-xl font-extrabold tracking-tight text-warm">
                  3 Live Cross-World Scenarios
                </h2>
              </div>
              <span className="font-mono text-[11px] text-steel tabular-nums">01 — 03</span>
            </div>

            <div className="divide-y divide-warm/15 border-y border-warm/20">
              {GUIDED_DEMOS.map((demo) => (
                <article key={demo.worldSlug} className="py-4 flex items-start gap-4">
                  <div className="font-display text-3xl font-extrabold text-signal leading-none tabular-nums shrink-0 w-10">
                    {demo.num}
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="font-mono text-[11px] text-acid">{demo.route}</div>
                    <h3 className="font-display text-base font-bold text-warm leading-snug">
                      {demo.title}
                    </h3>
                    <p className="text-xs text-bone/75 leading-relaxed">{demo.outcome}</p>
                    <CraftButton
                      size="sm"
                      variant="acid"
                      onClick={() => {
                        sfx.play('portal');
                        onNavigateWorld(demo.worldSlug);
                      }}
                    >
                      <Play className="w-3 h-3" aria-hidden="true" />
                      <span>{demo.cta}</span>
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </CraftButton>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="p-5 sm:p-7 space-y-3 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-extrabold flex items-center gap-2 text-warm">
                <Radio className="w-4 h-4 text-signal" aria-hidden="true" />
                <span>Live Nexus Wire</span>
              </h2>
              <span className="font-mono text-[11px] text-steel tabular-nums">
                {nexusEvents.length} events
              </span>
            </div>

            <ul className="divide-y divide-warm/12">
              {nexusEvents.slice(0, 7).map((ev) => {
                const toWorld = getWorldBySlug(ev.toWorldSlug);
                return (
                  <li key={ev.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="font-bold text-acid truncate">
                        WF-{ev.workflowCode} · {ev.fromWorldSlug} → {ev.toWorldSlug}
                      </span>
                      {toWorld ? (
                        <button
                          type="button"
                          onClick={() => {
                            sfx.play('portal');
                            onNavigateWorld(toWorld.slug);
                          }}
                          className="text-signal hover:text-warm font-bold cursor-pointer shrink-0"
                        >
                          Inspect →
                        </button>
                      ) : null}
                    </div>
                    <p className="text-xs text-bone/85 leading-snug">{ev.summary}</p>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <section className="xl:col-span-7 bg-[var(--craft-surface)] divide-y-[2px] divide-[var(--craft-border)]">
          {CONTINENTS.map((cont) => {
            const worlds = getWorldsByContinent(cont.id);
            const cov = coverage.find((c) => c.id === cont.id);
            // The count of the continent is the count of the worlds of
            // that continent that are on — and the denominator is counted
            // from the registry, and not written down beside the code.
            const contCount = continentCounts.find((c) => c.id === cont.id);
            return (
              <div key={cont.id} className="p-5 sm:p-7 space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-[var(--craft-border)]/25">
                  <div className="flex items-baseline gap-3">
                    <span
                      className="font-display text-2xl sm:text-3xl font-extrabold leading-none px-2 py-0.5 text-ink"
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
                      {contCount?.activeCount ?? 0}/{contCount?.totalCount ?? worlds.length} active ·{' '}
                      {cov?.openItemCount ?? 0} open
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        sfx.play('portal');
                        onNavigateContinent(cont.id);
                      }}
                      className="font-bold text-rust dark:text-signal hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Enter Map →
                    </button>
                  </div>
                </div>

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
                            ? 'bg-[var(--craft-surface)] hover:bg-signal hover:text-ink'
                            : 'bg-[var(--craft-surface-alt)]/60 opacity-75 hover:opacity-100 hover:bg-[var(--craft-surface-alt)]'
                        }`}
                      >
                        <DestinationVignette slug={w.slug} className="w-9 h-9 shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1 font-mono text-[10.5px]">
                            <span className="font-extrabold text-rust dark:text-acid group-hover:text-ink tabular-nums">
                              {w.number}
                            </span>
                            <span className="text-[var(--craft-muted)] group-hover:text-ink/80 truncate">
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
