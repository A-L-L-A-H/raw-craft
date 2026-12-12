import React, { useState } from 'react';
import {
  Check,
  Cpu,
  Monitor,
  Moon,
  Package,
  Sliders,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CraftButton, SegmentedTabs } from '@craft/ui';
import { useTheme, type CraftThemeMode } from '@craft/theme';
import { useSfx, type SfxKind } from '@craft/sfx';
import type { HealthStatus, MetaInfo } from '@craft/kernel';
import {
  INDUSTRY_PACKS,
  UNIVERSE_WORLDS,
  type WorldSlug,
} from '../../../src/app/world/universeRegistry';

interface EnterpriseSettingsBlockProps {
  workspaceName: string;
  industryPackSlug: string;
  enabledWorlds: string[];
  focusMode: boolean;
  health?: HealthStatus;
  meta?: MetaInfo;
  onSelectIndustryPack: (slug: string) => void;
  onToggleWorldActive: (slug: WorldSlug) => void;
  onToggleFocusMode: () => void;
  onNavigateWorld: (slug: WorldSlug) => void;
}

const SFX_SAMPLES: Array<{ kind: SfxKind; label: string; desc: string }> = [
  { kind: 'click', label: 'UI Click', desc: 'Crisp button & tab tap' },
  { kind: 'switch', label: 'Toggle Switch', desc: 'Theme & state flip' },
  { kind: 'confirm', label: 'Save Confirm', desc: 'SQLite write verified' },
  { kind: 'portal', label: 'World Portal', desc: 'Entering a World or Continent' },
  { kind: 'pulse', label: 'Nexus Pulse', desc: 'Cross-department handoff' },
  { kind: 'error', label: 'Guard Alert', desc: 'Validation warning tone' },
];

const MONOREPO_PACKAGES = [
  { pkg: '@craft/ui', path: 'packages/ui', role: 'Reusable UI primitives, DataTable, KPI strip & CLM layouts' },
  { pkg: '@craft/blocks', path: 'packages/blocks', role: 'Enterprise Auth, Profile, Settings & Overview blocks' },
  { pkg: '@craft/theme', path: 'packages/theme', role: 'Light / Dark / System dual-theme token engine' },
  { pkg: '@craft/sfx', path: 'packages/sfx', role: 'Zero-dependency Web Audio tactile SFX synthesizer' },
  { pkg: '@craft/kernel', path: 'packages/kernel', role: 'Odoo-style ORM contract & Add-On registry' },
  { pkg: '@craft/addons', path: 'packages/addons', role: '28 plug-and-play World Add-On modules (54 models)' },
  { pkg: 'craft-server (Rust)', path: 'apps/server', role: 'Canonical Rust Loco.rs backend with 100% route parity' },
];

export function EnterpriseSettingsBlock({
  workspaceName,
  industryPackSlug,
  enabledWorlds,
  focusMode,
  health,
  meta,
  onSelectIndustryPack,
  onToggleWorldActive,
  onToggleFocusMode,
  onNavigateWorld,
}: EnterpriseSettingsBlockProps) {
  const { mode, resolved, setMode } = useTheme();
  const sfx = useSfx();
  const [tab, setTab] = useState<'appearance' | 'audio' | 'workspace' | 'runtime'>('appearance');

  const themeOptions: Array<{
    id: CraftThemeMode;
    label: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'light',
      label: 'Light Paper',
      desc: 'Warm bone paper surfaces with crisp editorial ink contrast',
      icon: Sun,
    },
    {
      id: 'dark',
      label: 'Dark Studio',
      desc: 'Deep charcoal ink surfaces tuned for long spatial sessions',
      icon: Moon,
    },
    {
      id: 'system',
      label: 'Match System',
      desc: 'Follows your operating system light or dark preference',
      icon: Monitor,
    },
  ];

  return (
    <main className="min-h-[calc(100dvh-3.5rem)] bg-[var(--craft-canvas)] text-[var(--craft-text)] px-4 sm:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="space-y-1">
          <div className="font-mono text-xs text-[#C94D2B] dark:text-[#D9F04A]">
            {workspaceName} · Enterprise Configuration
          </div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">
            Workspace Settings
          </h1>
          <p className="text-sm text-[var(--craft-muted)]">
            Customize visual theme, tactile sound effects, active World Add-Ons, and inspect
            polyglot monorepo health.
          </p>
        </header>

        <SegmentedTabs
          ariaLabel="Settings Sections"
          activeId={tab}
          onChange={(id) => {
            sfx.play('click');
            setTab(id as typeof tab);
          }}
          items={[
            { id: 'appearance', label: 'Appearance & Theme' },
            { id: 'audio', label: 'Audio & SFX' },
            { id: 'workspace', label: '27-World Add-Ons', count: enabledWorlds.length },
            { id: 'runtime', label: 'Monorepo & Runtime' },
          ]}
        />

        {tab === 'appearance' ? (
          <div className="space-y-5">
            <section className="bg-[var(--craft-surface)] border-[1.5px] border-[var(--craft-border)] p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-lg">Color Theme</h2>
                  <p className="text-sm text-[var(--craft-muted)]">
                    Active theme: <strong className="text-[var(--craft-text)]">{resolved}</strong>
                  </p>
                </div>
                <Sliders className="w-5 h-5 text-[#FF6A24]" aria-hidden="true" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {themeOptions.map((opt) => {
                  const Icon = opt.icon;
                  const active = mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setMode(opt.id);
                        sfx.play('switch');
                      }}
                      className={`text-left p-4 border-[1.5px] transition-colors cursor-pointer space-y-2 ${
                        active
                          ? 'bg-[#D9F04A] text-[#17191E] border-[#17191E]'
                          : 'bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[var(--craft-border)]/40 hover:border-[#FF6A24]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <Icon className="w-5 h-5" aria-hidden="true" />
                        {active ? <Check className="w-4 h-4" aria-hidden="true" /> : null}
                      </div>
                      <div className="font-display font-bold text-base">{opt.label}</div>
                      <p className={`text-xs leading-relaxed ${active ? 'text-[#17191E]/80' : 'text-[var(--craft-muted)]'}`}>
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="bg-[var(--craft-surface)] border-[1.5px] border-[var(--craft-border)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-display font-bold text-base">Focus & Stillness Motion</h2>
                <p className="text-sm text-[var(--craft-muted)]">
                  Pause ambient map animations (airships, water shimmer, workflow arcs) for zero
                  distraction.
                </p>
              </div>
              <CraftButton
                variant={focusMode ? 'acid' : 'paper'}
                size="sm"
                onClick={() => {
                  sfx.play('switch');
                  onToggleFocusMode();
                }}
              >
                {focusMode ? 'Stillness Enabled' : 'Ambient Motion Active'}
              </CraftButton>
            </section>
          </div>
        ) : null}

        {tab === 'audio' ? (
          <div className="bg-[var(--craft-surface)] border-[1.5px] border-[var(--craft-border)] p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[var(--craft-border)]/20">
              <div className="space-y-1">
                <h2 className="font-display font-bold text-lg flex items-center gap-2">
                  {sfx.enabled ? (
                    <Volume2 className="w-5 h-5 text-[#FF6A24]" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-5 h-5 text-[var(--craft-muted)]" aria-hidden="true" />
                  )}
                  <span>Tactile Interface SFX (@craft/sfx)</span>
                </h2>
                <p className="text-sm text-[var(--craft-muted)]">
                  Synthesized via Web Audio API with zero external audio downloads.
                </p>
              </div>
              <CraftButton
                variant={sfx.enabled ? 'acid' : 'paper'}
                size="sm"
                onClick={() => {
                  sfx.toggleEnabled();
                }}
              >
                {sfx.enabled ? 'SFX Enabled' : 'SFX Muted'}
              </CraftButton>
            </div>

            <div className="space-y-2 max-w-md">
              <div className="flex items-center justify-between font-mono text-xs">
                <span>Master Volume</span>
                <span className="tabular-nums font-bold">{Math.round(sfx.volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(sfx.volume * 100)}
                onChange={(e) => sfx.setVolume(Number(e.target.value) / 100)}
                className="w-full accent-[#FF6A24] cursor-pointer"
                aria-label="Master SFX Volume"
              />
            </div>

            <div className="space-y-2.5">
              <div className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--craft-muted)]">
                Interactive SFX Soundboard
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {SFX_SAMPLES.map((sample) => (
                  <button
                    key={sample.kind}
                    type="button"
                    disabled={!sfx.enabled}
                    onClick={() => sfx.play(sample.kind)}
                    className="p-3.5 text-left bg-[var(--craft-surface-alt)] border-[1.5px] border-[var(--craft-border)]/40 hover:border-[#FF6A24] transition-colors cursor-pointer disabled:opacity-45"
                  >
                    <div className="font-display font-bold text-sm">{sample.label}</div>
                    <div className="text-xs text-[var(--craft-muted)] mt-0.5">{sample.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {tab === 'workspace' ? (
          <div className="space-y-5">
            <section className="bg-[var(--craft-surface)] border-[1.5px] border-[var(--craft-border)] p-6 space-y-3">
              <h2 className="font-display font-bold text-lg">Industry Pack Preset</h2>
              <p className="text-sm text-[var(--craft-muted)]">
                Switch active World bundles instantaneously without losing data.
              </p>
              <div className="flex flex-wrap gap-2">
                {INDUSTRY_PACKS.map((pack) => {
                  const active = pack.slug === industryPackSlug;
                  return (
                    <button
                      key={pack.slug}
                      type="button"
                      onClick={() => {
                        sfx.play('switch');
                        onSelectIndustryPack(pack.slug);
                      }}
                      className={`px-3 py-1.5 text-xs font-mono font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#FF6A24] text-[#17191E] border-[#17191E]'
                          : 'bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[var(--craft-border)]/40 hover:border-[#FF6A24]'
                      }`}
                    >
                      {pack.name} ({pack.requiredWorlds.length})
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="bg-[var(--craft-surface)] border-[1.5px] border-[var(--craft-border)] p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-lg">
                  All 27 World Add-On Packages
                </h2>
                <span className="font-mono text-xs text-[var(--craft-muted)] tabular-nums">
                  {enabledWorlds.length} / 27 Active
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {UNIVERSE_WORLDS.map((w) => {
                  const isActive = enabledWorlds.includes(w.slug);
                  return (
                    <div
                      key={w.slug}
                      className="p-3 bg-[var(--craft-surface-alt)] border border-[var(--craft-border)]/35 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => onNavigateWorld(w.slug)}
                        className="text-left min-w-0 cursor-pointer hover:text-[#FF6A24]"
                      >
                        <div className="font-mono text-[11px] font-bold text-[#C94D2B] dark:text-[#D9F04A]">
                          {w.number} · {w.category}
                        </div>
                        <div className="font-display font-bold text-sm truncate">{w.name}</div>
                      </button>
                      <CraftButton
                        size="sm"
                        variant={isActive ? 'acid' : 'paper'}
                        onClick={() => {
                          sfx.play('switch');
                          onToggleWorldActive(w.slug);
                        }}
                      >
                        {isActive ? 'Active' : 'Enable'}
                      </CraftButton>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        ) : null}

        {tab === 'runtime' ? (
          <div className="space-y-5">
            <section className="bg-[var(--craft-surface)] border-[1.5px] border-[var(--craft-border)] p-6 space-y-4">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <Package className="w-5 h-5 text-[#FF6A24]" aria-hidden="true" />
                <span>Polyglot Monorepo Workspace Packages</span>
              </h2>
              <div className="divide-y divide-[var(--craft-border)]/15">
                {MONOREPO_PACKAGES.map((item) => (
                  <div
                    key={item.pkg}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-mono text-sm font-bold text-[#C94D2B] dark:text-[#D9F04A]">
                        {item.pkg}
                      </div>
                      <div className="text-xs text-[var(--craft-muted)]">{item.role}</div>
                    </div>
                    <span className="font-mono text-xs text-[var(--craft-muted)]">{item.path}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-[var(--craft-surface)] border-[1.5px] border-[var(--craft-border)] p-6 grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono text-xs tabular-nums">
              <div>
                <div className="text-[var(--craft-muted)]">SQLite Models</div>
                <div className="text-xl font-bold mt-1 flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 text-[#FF6A24]" aria-hidden="true" />
                  <span>{health?.database.modelsSynced ?? meta?.modelsCount ?? 54}</span>
                </div>
              </div>
              <div>
                <div className="text-[var(--craft-muted)]">Loaded Add-Ons</div>
                <div className="text-xl font-bold mt-1">
                  {health?.database.addonsLoaded ?? meta?.addonsCount ?? 28}
                </div>
              </div>
              <div>
                <div className="text-[var(--craft-muted)]">Database Engine</div>
                <div className="text-sm font-bold mt-1.5">SQLite Auto-Sync</div>
              </div>
              <div>
                <div className="text-[var(--craft-muted)]">Rust Parity</div>
                <div className="text-sm font-bold mt-1.5 text-[#C94D2B] dark:text-[#D9F04A]">
                  Loco.rs Synced
                </div>
              </div>
            </section>
          </div>
        ) : null}
      </div>
    </main>
  );
}
