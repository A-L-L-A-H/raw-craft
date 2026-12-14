import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { craftQueryKeys, craftApi } from '@craft/sdk';
import { CraftButton, SectionHeader, SegmentedTabs } from '@craft/ui';

export function AddonRegistryManager({
  workspaceId,
  onNotify,
}: {
  workspaceId: string;
  onNotify?: (msg: string) => void;
}) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'addons' | 'models'>('addons');

  const addonsQuery = useQuery({
    queryKey: craftQueryKeys.addons.list(workspaceId),
    queryFn: () => craftApi.listAddons(workspaceId),
  });

  const modelsQuery = useQuery({
    queryKey: craftQueryKeys.orm.models(),
    queryFn: craftApi.listOrmModels,
  });

  const toggleMut = useMutation({
    mutationFn: (slug: string) => craftApi.toggleAddon(slug, workspaceId),
    onSuccess: (_res, slug) => {
      qc.invalidateQueries({ queryKey: craftQueryKeys.addons.list(workspaceId) });
      qc.invalidateQueries({ queryKey: craftQueryKeys.workspaces.settings(workspaceId) });
      onNotify?.(`Toggled Add-On "${slug}" in SQLite.`);
    },
    // The add-on was not switched, so the interface says so.
    onError: (err) => onNotify?.(err instanceof Error ? err.message : 'The add-on could not be switched.'),
  });

  const addons = addonsQuery.data?.addons ?? [];
  const models = modelsQuery.data?.models ?? [];

  return (
    <section className="space-y-4 pt-2">
      <SectionHeader
        title="Plug-and-Play Add-On & ORM Registry"
        subtitle="Live inventory from /api/addons & /api/orm/models · toggle any World Add-On instantly"
      />

      <SegmentedTabs
        items={[
          { id: 'addons', label: 'Add-Ons', count: addons.length },
          { id: 'models', label: 'ORM Models', count: models.length },
        ]}
        activeId={tab}
        onChange={(id) => setTab(id as 'addons' | 'models')}
        ariaLabel="Add-On and ORM inspector tabs"
      />

      {tab === 'addons' ? (
        <div className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] divide-y divide-[var(--craft-border)]/15 max-h-80 overflow-y-auto">
          {addons.map((a) => (
            <div
              key={a.id}
              className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
            >
              <div className="min-w-0">
                <div className="font-display font-bold text-sm text-[var(--craft-text)] truncate">
                  {a.name}{' '}
                  <span className="font-mono text-[11px] font-normal text-[var(--craft-muted)]">
                    {a.id} · v{a.version}
                  </span>
                </div>
                <div className="font-mono text-[11px] text-[var(--craft-muted)] tabular-nums">
                  <span>{a.continent ?? 'nexus-foundation'}</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{a.modelsCount} models</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>CLM: {a.layoutPreset}</span>
                </div>
              </div>

              {a.worldSlug ? (
                <CraftButton
                  size="sm"
                  variant={a.installed ? 'paper' : 'acid'}
                  disabled={toggleMut.isPending}
                  onClick={() => toggleMut.mutate(a.worldSlug!)}
                >
                  {a.installed ? 'Installed' : '+ Activate'}
                </CraftButton>
              ) : (
                <span className="font-mono text-[11px] font-bold text-rust dark:text-signal shrink-0">
                  Core Kernel
                </span>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] divide-y divide-[var(--craft-border)]/15 max-h-80 overflow-y-auto">
          {models.map((m) => (
            <div
              key={m.name}
              className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
            >
              <div className="min-w-0">
                <div className="font-mono font-bold text-[var(--craft-text)]">{m.name}</div>
                <div className="font-mono text-[11px] text-[var(--craft-muted)]">
                  Table: <span className="text-[var(--craft-text)]">{m.tableName}</span> ·{' '}
                  {Object.keys(m.fields).join(', ')}
                </div>
              </div>
              <span className="font-mono text-[11px] text-rust dark:text-signal shrink-0 tabular-nums">
                {Object.keys(m.fields).length} fields
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
