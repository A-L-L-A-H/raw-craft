import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Cpu,
  Download,
  Package,
  Power,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import { craftQueryKeys, craftApi, type MarketplacePluginCatalogItemDto } from '@craft/sdk';
import type { WorldSlug } from '@craft/kernel';
import {
  CraftAlert,
  CraftButton,
  CraftCheckbox,
  CraftDialog,
  CraftPanel,
  CraftPagination,
  CraftSearchInput,
  CraftSpinner,
  SegmentedTabs,
  WorldKpiStrip,
} from '@craft/ui';
import { useShell } from '../../app/shell/ShellContext';
import { WasmSlotRenderer } from '../addons/WasmSlotRenderer';
import { AuthPluginPanel } from './AuthPluginPanel';

type CatalogFilterTab = 'all' | 'system' | 'worlds' | 'installed';

export function BazaarMarketplaceView({
  workspaceId,
  onNotify,
  onNavigateWorld,
}: {
  workspaceId: string;
  onNotify: (msg: string) => void;
  onNavigateWorld: (slug: WorldSlug) => void;
}) {
  const qc = useQueryClient();
  const { identityStatus, refreshBootstrap } = useShell();

  const [tab, setTab] = useState<CatalogFilterTab>('all');
  const [search, setSearch] = useState('');
  const [inspectPlugin, setInspectPlugin] = useState<MarketplacePluginCatalogItemDto | null>(null);
  const [uninstallTarget, setUninstallTarget] = useState<MarketplacePluginCatalogItemDto | null>(
    null
  );
  const [purgeData, setPurgeData] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogPageSize, setCatalogPageSize] = useState(60);

  const catalogQuery = useQuery({
    queryKey: craftQueryKeys.marketplace.catalog(),
    queryFn: () => craftApi.getMarketplaceCatalog(),
  });

  const refreshAll = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: craftQueryKeys.marketplace.catalog() }),
      qc.invalidateQueries({ queryKey: craftQueryKeys.addons.list(workspaceId) }),
      qc.invalidateQueries({ queryKey: craftQueryKeys.orm.models() }),
      refreshBootstrap(),
    ]);
  };

  const installMut = useMutation({
    mutationFn: (pluginId: string) => craftApi.installMarketplacePlugin(pluginId, workspaceId),
    onSuccess: async (res, pluginId) => {
      setActionError(null);
      await refreshAll();
      if (pluginId === 'bundle.universe_99') {
        // The count is only said when the server reported one.
        onNotify(
          res.installedCount === undefined
            ? 'Installed 99-World Pack.'
            : `Installed 99-World Pack (${res.installedCount} WASM modules synced).`
        );
      } else {
        onNotify(`Installed & SHA-256 verified WASM plugin: ${res.installed?.name ?? pluginId}`);
      }
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Installation failed';
      setActionError(msg);
      onNotify(msg);
    },
  });

  const toggleMut = useMutation({
    mutationFn: (item: MarketplacePluginCatalogItemDto) =>
      craftApi.toggleMarketplacePlugin(item.id, workspaceId, !item.enabled),
    onSuccess: async (res) => {
      setActionError(null);
      await refreshAll();
      onNotify(
        `${res.plugin.name} ${res.plugin.enabled ? 'enabled' : 'disabled'} cleanly.`
      );
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Toggle failed';
      setActionError(msg);
      onNotify(msg);
    },
  });

  const uninstallMut = useMutation({
    mutationFn: ({ id, purge }: { id: string; purge: boolean }) =>
      craftApi.uninstallMarketplacePlugin(id, workspaceId, purge),
    onSuccess: async (_res, vars) => {
      setActionError(null);
      setUninstallTarget(null);
      setPurgeData(false);
      await refreshAll();
      onNotify(`Uninstalled ${vars.id}${vars.purge ? ' (SQLite tables purged)' : ''}.`);
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Uninstall failed';
      setActionError(msg);
      onNotify(msg);
    },
  });

  /**
   * Installs a module that was built outside the workspace.
   *
   * The file is read here, hashed here, and the bytes are offered to the
   * server with the digest, so the server can check them itself before it
   * loads anything.
   */
  const uploadMut = useMutation({
    mutationFn: async (file: File) => {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const sha256 = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');

      const pluginId = `addon.uploaded.${file.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase().replace(/^-+|-+$/g, '')}`;
      return craftApi.uploadMarketplaceWasmModule({
        pluginId,
        wasmBytes: bytes,
        sha256,
        name: file.name,
        workspaceId,
      });
    },
    onSuccess: async (res) => {
      setActionError(null);
      await refreshAll();
      onNotify(
        `Installed uploaded module ${res.installed.name} (${res.installed.sha256.slice(0, 12)}).`
      );
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Module upload failed';
      setActionError(msg);
      onNotify(msg);
    },
  });

  // The list is kept as it is, so the memo that reads it is not rebuilt
  // on every render.
  const catalog = useMemo(() => catalogQuery.data?.catalog ?? [], [catalogQuery.data?.catalog]);

  // A new filter starts at the first page again, so the operator is never
  // left on an empty page of a list that just shrank.
  useEffect(() => {
    setCatalogPage(1);
  }, [tab, search]);

  const counts = useMemo(() => {
    const installedCount = catalog.filter((c) => c.installed && c.enabled).length;
    const systemCount = catalog.filter(
      (c) => c.kind === 'system-auth' || c.kind === 'system-i18n' || c.kind === 'bundle'
    ).length;
    const worldsCount = catalog.filter((c) => c.kind === 'world').length;
    const installedWorldsCount = catalog.filter(
      (c) => c.kind === 'world' && c.installed && c.enabled
    ).length;
    return { installedCount, systemCount, worldsCount, installedWorldsCount };
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((item) => {
      if (tab === 'system' && item.kind !== 'system-auth' && item.kind !== 'system-i18n' && item.kind !== 'bundle') {
        return false;
      }
      if (tab === 'worlds' && item.kind !== 'world') {
        return false;
      }
      if (tab === 'installed' && !item.installed) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.worldSlug?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [catalog, tab, search]);


  const catalogPageCount = Math.max(1, Math.ceil(filteredCatalog.length / catalogPageSize));
  const pagedCatalog = useMemo(
    () =>
      filteredCatalog.slice(
        (catalogPage - 1) * catalogPageSize,
        (catalogPage - 1) * catalogPageSize + catalogPageSize
      ),
    [filteredCatalog, catalogPage, catalogPageSize]
  );

  const universePackItem = catalog.find((c) => c.id === 'bundle.universe_99');

  return (
    <div className="space-y-6">
      <WorldKpiStrip
        metrics={[
          {
            label: 'Active Plugins',
            value: counts.installedCount,
            detail: 'SHA-256 WASM verified',
            accent: true,
          },
          {
            label: 'Installed Worlds',
            value: counts.installedWorldsCount,
            detail: `of ${counts.worldsCount} modular Worlds`,
          },
          {
            label: 'Identity Mode',
            value: identityStatus.mode === 'solo-local' ? 'Solo Local' : identityStatus.claimed ? 'Auth Claimed' : 'Auth Open',
            detail: identityStatus.providerLabel,
          },
          {
            label: 'WASM Runtime',
            value: 'ABI v1',
            detail: 'Declarative UI + Host Syscall',
          },
        ]}
      />

      {actionError ? (
        <CraftAlert tone="danger" title="Bazaar Installer Notice" onDismiss={() => setActionError(null)}>
          {actionError}
        </CraftAlert>
      ) : null}

      <AuthPluginPanel onNotify={onNotify} />

      <CraftPanel
        variant="elevated"
        title="Bazaar WASM Component Store"
        subtitle="Cold-start minimal kernel · Install Auth, i18n, or any of the 99 Worlds on demand"
        headerAction={
          <div className="flex items-center gap-2 flex-wrap">
            {/* A module built elsewhere is installed from a file here. The
                digest is computed before it is sent, so the server can check
                the bytes it received against the bytes that were read. */}
            <label className="cursor-pointer">
              <span className="sr-only">Upload a WASM module</span>
              <input
                type="file"
                accept=".wasm,application/wasm"
                className="sr-only"
                disabled={uploadMut.isPending}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) uploadMut.mutate(file);
                  event.target.value = '';
                }}
              />
              <span className="inline-flex items-center gap-2 px-2.5 py-1 border border-[var(--craft-border)] rounded-[3px] text-xs cursor-pointer hover:bg-[var(--craft-surface-alt)] bg-[var(--craft-surface)] text-[var(--craft-text)]">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                {uploadMut.isPending ? 'Verifying upload…' : 'Upload Module'}
              </span>
            </label>
            {universePackItem && !universePackItem.installed ? (
              <CraftButton
                variant="acid"
                size="sm"
                disabled={installMut.isPending}
                onClick={() => installMut.mutate('bundle.universe_99')}
              >
                <Package className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {installMut.isPending && installMut.variables === 'bundle.universe_99'
                    ? 'Installing 99 Worlds…'
                    : 'Install Full 99-World Pack'}
                </span>
              </CraftButton>
            ) : null}
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <SegmentedTabs
              items={[
                { id: 'all', label: 'All Plugins', count: catalog.length },
                { id: 'system', label: 'System & Auth', count: counts.systemCount },
                { id: 'worlds', label: 'Worlds', count: counts.worldsCount },
                { id: 'installed', label: 'Installed', count: counts.installedCount },
              ]}
              activeId={tab}
              onChange={(id) => setTab(id as CatalogFilterTab)}
              ariaLabel="Bazaar catalog categories"
            />
            <div className="w-full sm:w-72">
              <CraftSearchInput
                value={search}
                onChange={(value) => setSearch(value)}
                placeholder="Search plugin, world, or ID…"
              />
            </div>
          </div>

          {catalogQuery.isLoading ? (
            <div className="py-8 flex justify-center">
              <CraftSpinner label="Loading signed WASM plugin catalog…" />
            </div>
          ) : filteredCatalog.length === 0 ? (
            <div className="py-8 text-center font-mono text-xs text-[var(--craft-muted)]">
              No plugins match &ldquo;{search}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {pagedCatalog.map((item) => {
                const isBusy =
                  (installMut.isPending && installMut.variables === item.id) ||
                  (toggleMut.isPending && toggleMut.variables?.id === item.id) ||
                  (uninstallMut.isPending && uninstallMut.variables?.id === item.id);

                return (
                  <article
                    key={item.id}
                    className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-display text-sm font-extrabold text-[var(--craft-text)] truncate">
                          {item.name}
                        </h4>
                        <span
                          className={`font-mono text-[10.5px] font-bold shrink-0 ${
                            item.coreProtected
                              ? 'text-rust dark:text-acid'
                              : item.installed && item.enabled
                                ? 'text-[var(--craft-status-pass)]'
                                : item.installed
                                  ? 'text-[var(--craft-status-warn)]'
                                  : 'text-[var(--craft-muted)]'
                          }`}
                        >
                          {item.coreProtected
                            ? 'STARTER CORE'
                            : item.installed && item.enabled
                              ? 'ACTIVE'
                              : item.installed
                                ? 'DISABLED'
                                : 'AVAILABLE'}
                        </span>
                      </div>

                      <div className="font-mono text-[11px] text-[var(--craft-muted)] truncate tabular-nums">
                        {item.id} · v{item.version} · {(item.sizeBytes / 1024).toFixed(1)} KB · sha256:
                        {item.sha256.slice(0, 10)}
                      </div>

                      <p className="text-xs text-[var(--craft-muted)] leading-relaxed line-clamp-2">
                        {item.description}
                      </p>

                      <div className="font-mono text-[10.5px] text-[var(--craft-text)]/80 pt-0.5">
                        {item.category} · {item.modelsCount} models · {item.capabilities.join(', ')}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--craft-border)]/15">
                      {!item.installed ? (
                        <CraftButton
                          variant={item.id === 'auth.local' ? 'primary' : 'acid'}
                          size="sm"
                          disabled={isBusy}
                          onClick={() => installMut.mutate(item.id)}
                        >
                          {item.id === 'auth.local' ? (
                            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>{isBusy ? 'Verifying WASM…' : 'Install WASM'}</span>
                        </CraftButton>
                      ) : (
                        <>
                          {item.enabled ? (
                            <CraftButton
                              variant="paper"
                              size="sm"
                              onClick={() => setInspectPlugin(item)}
                            >
                              <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Inspect WASM</span>
                            </CraftButton>
                          ) : null}

                          {item.worldSlug && item.enabled ? (
                            <CraftButton
                              variant="primary"
                              size="sm"
                              onClick={() => onNavigateWorld(item.worldSlug as WorldSlug)}
                            >
                              <span>Open World</span>
                              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                            </CraftButton>
                          ) : null}

                          {!item.coreProtected && item.kind !== 'bundle' ? (
                            <>
                              <CraftButton
                                variant="paper"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => toggleMut.mutate(item)}
                              >
                                <Power className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{item.enabled ? 'Disable' : 'Enable'}</span>
                              </CraftButton>
                              <CraftButton
                                variant="ghost"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => {
                                  setPurgeData(false);
                                  setUninstallTarget(item);
                                }}
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Uninstall</span>
                              </CraftButton>
                            </>
                          ) : null}
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          {filteredCatalog.length > catalogPageSize ? (
            <CraftPagination
              page={catalogPage}
              pageSize={catalogPageSize}
              total={filteredCatalog.length}
              totalPages={catalogPageCount}
              pageSizeOptions={[15, 30, 60, 120]}
              onPageChange={setCatalogPage}
              onPageSizeChange={(size) => {
                setCatalogPageSize(size);
                setCatalogPage(1);
              }}
              rowsPerPageLabel="Plugins"
            />
          ) : null}
        </div>
      </CraftPanel>

      <CraftDialog
        open={Boolean(inspectPlugin)}
        title={inspectPlugin ? `${inspectPlugin.name} · WASM Component` : 'WASM Component'}
        onClose={() => setInspectPlugin(null)}
        maxWidth="max-w-2xl"
      >
        {inspectPlugin ? (
          <WasmSlotRenderer
            pluginId={inspectPlugin.id}
            workspaceId={workspaceId}
            onNotify={onNotify}
          />
        ) : null}
      </CraftDialog>

      <CraftDialog
        open={Boolean(uninstallTarget)}
        title={`Uninstall ${uninstallTarget?.name ?? 'plugin'}?`}
        onClose={() => setUninstallTarget(null)}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--craft-text)] leading-relaxed">
            Removing this plugin unmounts its WASM module and kernel routes immediately.
          </p>
          <CraftCheckbox
            checked={purgeData}
            onChange={(e) => setPurgeData(e.target.checked)}
            label="Also purge plugin SQLite tables & records"
          />
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--craft-border)]/20">
            <CraftButton
              variant="paper"
              size="sm"
              disabled={uninstallMut.isPending}
              onClick={() => setUninstallTarget(null)}
            >
              Cancel
            </CraftButton>
            <CraftButton
              variant="danger"
              size="sm"
              disabled={uninstallMut.isPending}
              onClick={() => {
                if (!uninstallTarget) return;
                uninstallMut.mutate({ id: uninstallTarget.id, purge: purgeData });
              }}
            >
              {uninstallMut.isPending ? 'Uninstalling…' : 'Uninstall Plugin'}
            </CraftButton>
          </div>
        </div>
      </CraftDialog>
    </div>
  );
}
