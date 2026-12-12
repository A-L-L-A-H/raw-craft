import type React from 'react';
import { useState } from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import {
  getWorkflowsForWorld,
  getWorldBySlug,
  type UniverseWorldMeta,
  type WorldSlug,
} from '@craft/kernel';
import { craftKernel } from '@craft/addons';
import type { HealthStatus, MetaInfo, ViewSpec } from '@craft/kernel';
import { CRAFT_COLORS } from '@craft/theme';
import { CraftButton, SectionHeader, SegmentedTabs, StatusIndicator } from '@craft/ui';
import { AddonRegistryManager } from './AddonRegistryManager';

export interface WorldWidgetProps {
  widgetKey: NonNullable<ViewSpec['widgetKey']>;
  world: UniverseWorldMeta;
  workspaceId: string;
  health?: HealthStatus;
  meta?: MetaInfo;
  isHealthError?: boolean;
  isHealthFetching?: boolean;
  onRefreshHealth?: () => void;
  onNotify: (msg: string) => void;
  onNavigateWorld: (slug: WorldSlug) => void;
  onTraceWorkflow: (code: string) => void;
}

const ARCHIVE_PLATES = [
  {
    id: 'core',
    label: 'Core 01–09',
    title: 'Continent I — The Core Architectural Sheet',
    caption: 'Primary Studio & Company OS landmarks rendered in ink-line zine perspective.',
    src: '/assets/previews/destination-asset-sheet.png',
  },
  {
    id: 'business',
    label: 'Business 10–18',
    title: 'Continent II — The Business Commercial District',
    caption: 'Exchange, Treasury, Commerce Harbor, Supply Yard, and Foundry plates.',
    src: '/assets/previews/business-worlds-sheet.png',
  },
  {
    id: 'frontier',
    label: 'Frontier 19–27',
    title: 'Continent III — The Frontier Intelligence Ridge',
    caption: 'Observatory, Guardian Citadel, Cloudworks, Research Lab, and Network Relay.',
    src: '/assets/previews/frontier-worlds-sheet.png',
  },
] as const;

export type WorldWidgetFactory = (props: WorldWidgetProps) => React.ReactNode;

const customWidgetRegistry = new Map<string, WorldWidgetFactory>();

export function registerWorldWidget(widgetKey: string, render: WorldWidgetFactory): void {
  customWidgetRegistry.set(widgetKey, render);
}

export function WorldWidgetRenderer(props: WorldWidgetProps) {
  const customRenderer = customWidgetRegistry.get(props.widgetKey);
  if (customRenderer) {
    return <>{customRenderer(props)}</>;
  }

  switch (props.widgetKey) {
    case 'archive-plates':
      return <ArchivePlatesWidget />;
    case 'hq-policies':
      return <HqPoliciesWidget />;
    case 'workshop-studio':
      return <WorkshopStudioWidget />;
    case 'circuit-schematic':
      return <CircuitSchematicWidget onNavigateWorld={props.onNavigateWorld} />;
    case 'portal-diagnostics':
      return (
        <PortalDiagnosticsWidget
          workspaceId={props.workspaceId}
          health={props.health}
          meta={props.meta}
          isError={Boolean(props.isHealthError)}
          isFetching={Boolean(props.isHealthFetching)}
          onRefresh={props.onRefreshHealth}
          onNotify={props.onNotify}
        />
      );
    case 'world-domain-atlas':
      return (
        <WorldDomainAtlasWidget
          world={props.world}
          onNavigateWorld={props.onNavigateWorld}
          onTraceWorkflow={props.onTraceWorkflow}
        />
      );
    default:
      return (
        <div className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 font-mono text-xs text-[var(--craft-muted)]">
          No widget renderer registered for <code>{props.widgetKey}</code>.
        </div>
      );
  }
}

function ArchivePlatesWidget() {
  const [plateId, setPlateId] = useState<string>('core');
  const activePlate = ARCHIVE_PLATES.find((p) => p.id === plateId) ?? ARCHIVE_PLATES[0];

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src="/assets/illustrations/characters/muthenroshi.svg"
            alt="Muthenroshi Archive Keeper"
            className="w-12 h-12 object-contain border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] p-1 shrink-0"
          />
          <div>
            <h2 className="font-display text-lg font-extrabold text-[var(--craft-text)]">
              Universe Architectural Plates
            </h2>
            <p className="text-xs text-[var(--craft-muted)]">
              Curated by Muthenroshi · Inspect all 27 World silhouette plates
            </p>
          </div>
        </div>
      </div>

      <SegmentedTabs
        items={ARCHIVE_PLATES.map((p) => ({ id: p.id, label: p.label }))}
        activeId={plateId}
        onChange={setPlateId}
        ariaLabel="Continent architectural plates"
      />

      <figure className="border-[1.5px] border-[var(--craft-border)] bg-ink overflow-hidden craft-ink-shadow-sm">
        <img
          src={activePlate.src}
          alt={activePlate.title}
          className="w-full h-auto block object-cover"
        />
        <figcaption className="px-4 py-3 bg-[var(--craft-surface)] border-t-[1.5px] border-[var(--craft-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="font-display font-bold text-sm text-[var(--craft-text)]">{activePlate.title}</span>
          <span className="font-mono text-xs text-[var(--craft-muted)]">{activePlate.caption}</span>
        </figcaption>
      </figure>
    </section>
  );
}

function HqPoliciesWidget() {
  const policies = [
    { code: 'POL-01', title: 'Single-Owner World Boundary Charter', owner: 'Headquarters', state: 'Enforced' },
    { code: 'POL-02', title: 'Human-in-the-Loop Crew Approval Gate', owner: 'Crew District', state: 'Enforced' },
    { code: 'POL-03', title: 'Zero-Migration Declarative ORM Schema Discipline', owner: 'Garage', state: 'Active' },
    { code: 'POL-04', title: 'Cross-Continent Freight & Telemetry Audit Trail', owner: 'Guardian Citadel', state: 'Enforced' },
  ];

  return (
    <section className="space-y-4">
      <SectionHeader
        title="Governance Charters & Policies"
        subtitle="Workspace-wide operating guardrails enforced across all 27 Worlds"
      />
      <div className="divide-y divide-[var(--craft-border)]/20 border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)]">
        {policies.map((p) => (
          <div key={p.code} className="p-3.5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="font-display font-bold text-sm text-[var(--craft-text)]">{p.title}</div>
              <div className="font-mono text-xs text-[var(--craft-muted)]">
                {p.code} · Steward: {p.owner}
              </div>
            </div>
            <span className="font-mono text-xs font-bold text-signal dark:text-acid shrink-0">
              {p.state}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function WorkshopStudioWidget() {
  const tokens = [
    { name: 'Void Ink', hex: CRAFT_COLORS.graphiteInk, usage: 'Primary structural outlines & dark canvas' },
    { name: 'Newsprint Paper', hex: CRAFT_COLORS.bonePaper, usage: 'Editorial workspace ground' },
    { name: 'Signal Orange', hex: CRAFT_COLORS.signalOrange, usage: 'Primary action & active beacons' },
    { name: 'Acid Lime', hex: CRAFT_COLORS.acidYellow, usage: 'Healthy state & completion stamps' },
  ];

  return (
    <section className="space-y-4">
      <SectionHeader
        title="Punk-Zine Design Tokens & Asset Foundry"
        subtitle="Canonical palette and modular surface rules shared across every Add-On"
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {tokens.map((t) => (
          <div
            key={t.name}
            className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] p-3.5 flex items-center gap-3.5"
          >
            <div
              className="w-11 h-11 border-[1.5px] border-[var(--craft-border)] shrink-0"
              style={{ backgroundColor: t.hex }}
            />
            <div className="min-w-0">
              <div className="font-display font-bold text-sm text-[var(--craft-text)]">
                {t.name} <span className="font-mono text-xs text-[var(--craft-muted)]">{t.hex}</span>
              </div>
              <p className="text-xs text-[var(--craft-muted)] mt-0.5">{t.usage}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function CircuitSchematicWidget({
  onNavigateWorld,
}: {
  onNavigateWorld: (slug: WorldSlug) => void;
}) {
  const relays: Array<{ from: WorldSlug; to: WorldSlug; event: string; workflow: string }> = [
    { from: 'commerce-harbor', to: 'supply-yard', event: 'order.fulfill', workflow: 'WF-B' },
    { from: 'garage', to: 'cloudworks', event: 'release.published', workflow: 'WF-G' },
    { from: 'crew-district', to: 'guardian-citadel', event: 'approval.granted', workflow: 'WF-F' },
  ];

  return (
    <section className="space-y-4">
      <SectionHeader
        title="Active Nexus Event Relays"
        subtitle="Automated bridges wired between Add-On models via CraftOrmEngine"
      />
      <div className="space-y-2.5">
        {relays.map((r) => {
          const from = getWorldBySlug(r.from);
          const to = getWorldBySlug(r.to);
          return (
            <div
              key={r.event}
              className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] p-3.5 flex items-center justify-between gap-3 flex-wrap"
            >
              <div className="font-mono text-xs flex items-center gap-2 flex-wrap text-[var(--craft-text)]">
                <span className="font-bold text-signal">{r.workflow}</span>
                <button
                  type="button"
                  onClick={() => onNavigateWorld(r.from)}
                  className="underline decoration-signal font-semibold cursor-pointer"
                >
                  {from?.name}
                </button>
                <ArrowRight className="w-3.5 h-3.5" />
                <button
                  type="button"
                  onClick={() => onNavigateWorld(r.to)}
                  className="underline decoration-signal font-semibold cursor-pointer"
                >
                  {to?.name}
                </button>
              </div>
              <span className="font-mono text-xs text-[var(--craft-muted)]">{r.event}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function PortalDiagnosticsWidget({
  workspaceId,
  health,
  meta,
  isError,
  isFetching,
  onRefresh,
  onNotify,
}: {
  workspaceId: string;
  health?: HealthStatus;
  meta?: MetaInfo;
  isError: boolean;
  isFetching: boolean;
  onRefresh?: () => void;
  onNotify: (msg: string) => void;
}) {
  return (
    <section className="space-y-4">
      <SectionHeader
        title="Odoo-Style ORM & Dual-Runtime Diagnostics"
        subtitle="Zero-migration SQLite auto-sync · Fastify 5 adapter + Rust Loco.rs + Go canonical parity"
        actions={
          onRefresh ? (
            <CraftButton variant="paper" size="sm" onClick={onRefresh} disabled={isFetching}>
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              <span>Re-check</span>
            </CraftButton>
          ) : null
        }
      />

      <div className="bg-ink text-warm border-[1.5px] border-[var(--craft-border)] p-4 space-y-3 font-mono text-xs">
        <StatusIndicator
          surface="dark"
          status={isError ? 'error' : health?.status === 'ok' ? 'healthy' : 'warning'}
          label={
            isError
              ? 'Kernel unreachable'
              : health?.status === 'ok'
                ? 'Add-On Kernel Online · SQLite Auto-Synced'
                : 'Checking kernel…'
          }
        />
        <dl className="grid grid-cols-2 gap-y-2 gap-x-4 pt-3 border-t border-warm/15 tabular-nums">
          <dt className="text-steel">Kernel Mode</dt>
          <dd className="text-right text-acid">{health?.runtime.kernelMode ?? 'odoo-style-orm-auto-sync'}</dd>
          <dt className="text-steel">Models Auto-Synced</dt>
          <dd className="text-right">{health?.database.modelsSynced ?? craftKernel.listModels().length}</dd>
          <dt className="text-steel">Add-Ons Loaded</dt>
          <dd className="text-right">{health?.database.addonsLoaded ?? craftKernel.listAddons().length}</dd>
          <dt className="text-steel">Rust Parity Scaffold</dt>
          <dd className="text-right">{health?.runtime.rustScaffoldPath ?? 'apps/server'}</dd>
          <dt className="text-steel">Stored Work Items</dt>
          <dd className="text-right">{meta?.workItemsCount ?? '—'}</dd>
        </dl>
      </div>

      <AddonRegistryManager workspaceId={workspaceId} onNotify={onNotify} />
    </section>
  );
}

function WorldDomainAtlasWidget({
  world,
  onNavigateWorld,
  onTraceWorkflow,
}: {
  world: UniverseWorldMeta;
  onNavigateWorld: (slug: WorldSlug) => void;
  onTraceWorkflow: (code: string) => void;
}) {
  const workflows = getWorkflowsForWorld(world.slug);

  return (
    <section className="space-y-4">
      <SectionHeader
        title={`${world.name} Ownership & Responsibilities`}
        subtitle={`Owned entities · ${world.ownedEntities.join(' · ')}`}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-2">
          <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-signal">
            Primary Responsibilities
          </h3>
          <ul className="space-y-1.5 text-sm text-[var(--craft-text)] list-disc pl-4">
            {world.primaryResponsibilities.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>

        <div className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-2">
          <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--craft-muted)]">
            Explicit Boundary Exclusions
          </h3>
          <ul className="space-y-1.5 text-sm text-[var(--craft-muted)] list-disc pl-4">
            {world.explicitExclusions.map((ex) => (
              <li key={ex}>{ex}</li>
            ))}
          </ul>
        </div>
      </div>

      {workflows.length > 0 ? (
        <div className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-2.5">
          <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--craft-text)]">
            Participating End-to-End Workflows
          </h3>
          <div className="flex items-center gap-2 flex-wrap">
            {workflows.map((wf) => (
              <CraftButton
                key={wf.code}
                size="sm"
                variant="paper"
                onClick={() => onTraceWorkflow(wf.code)}
              >
                WF-{wf.code}: {wf.name}
              </CraftButton>
            ))}
          </div>
        </div>
      ) : null}

      {world.neighborRelationships.length > 0 ? (
        <div className="flex items-center gap-2 flex-wrap text-xs font-mono">
          <span className="text-[var(--craft-muted)]">Direct Bridges:</span>
          {world.neighborRelationships.map((slug) => {
            const neighbor = getWorldBySlug(slug);
            return (
              <button
                key={slug}
                type="button"
                onClick={() => onNavigateWorld(slug)}
                className="px-2.5 py-1 bg-[var(--craft-surface)] text-[var(--craft-text)] border border-[var(--craft-border)] hover:bg-acid hover:text-ink cursor-pointer"
              >
                {neighbor ? `${neighbor.number} ${neighbor.name}` : slug}
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
