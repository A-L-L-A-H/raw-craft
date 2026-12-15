import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Cpu,
  Download,
  Layers,
  Package,
  Play,
  Plus,
  Server,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CraftButton,
  CraftTextarea,
} from '@craft/ui';
import { craftQueryKeys, craftApi,
  type AgentSkillDto,
  type McpServerDto,
  type PortableCartridgePackDto, } from '@craft/sdk';

const ALL_SUBAGENTS = ['architect', 'coder', 'reviewer', 'verifier'] as const;

interface McpSkillCartridgeBayProps {
  mcpServers: McpServerDto[];
  skills: AgentSkillDto[];
  onNotify: (msg: string) => void;
}

export function McpSkillCartridgeBay({
  mcpServers,
  skills,
  onNotify,
}: McpSkillCartridgeBayProps) {
  const queryClient = useQueryClient();

  const catalogQuery = useQuery({
    queryKey: craftQueryKeys.forgeLoom.cartridges(),
    queryFn: () => craftApi.listCartridgeCatalog(),
  });

  const allTools = useMemo(
    () =>
      mcpServers.flatMap((srv) =>
        srv.tools.map((tool) => ({
          serverId: srv.id,
          serverUri: srv.uri,
          enabled: srv.enabled,
          ...tool,
        }))
      ),
    [mcpServers]
  );

  const [selectedToolName, setSelectedToolName] = useState('brain.ready_queue');
  const [rpcArgsText, setRpcArgsText] = useState('{}');
  const [rpcOutput, setRpcOutput] = useState<string | null>(null);
  const [rpcLatencyMs, setRpcLatencyMs] = useState<number | null>(null);

  const [showExchangeDrawer, setShowExchangeDrawer] = useState(false);
  const [cartridgeJson, setCartridgeJson] = useState('');
  const [exchangeReceipt, setExchangeReceipt] = useState<{
    kind: 'ok' | 'error';
    message: string;
  } | null>(null);

  const [showNewSkill, setShowNewSkill] = useState(false);
  const [skillName, setSkillName] = useState('');
  const [skillCategory, setSkillCategory] = useState<AgentSkillDto['category']>('architecture');
  const [skillDesc, setSkillDesc] = useState('');
  const [skillPrompt, setSkillPrompt] = useState('');
  const [skillAgents, setSkillAgents] = useState<string[]>(['architect', 'coder']);

  const toggleMcpMutation = useMutation({
    mutationFn: ({ id, enabled, assignedSubAgents }: { id: string; enabled?: boolean; assignedSubAgents?: string[] }) =>
      craftApi.updateMcpServer(id, { enabled, assignedSubAgents }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      onNotify(`MCP Server ${res.server.name} updated (${res.server.enabled ? 'ENABLED' : 'DISABLED'}).`);
    },
    onError: (err: Error) => onNotify(`MCP update failed: ${err.message}`),
  });

  const invokeRpcMutation = useMutation({
    mutationFn: async () => {
      const started = performance.now();
      let parsedArgs: Record<string, unknown> = {};
      if (rpcArgsText.trim()) {
        parsedArgs = JSON.parse(rpcArgsText) as Record<string, unknown>;
      }
      const res = await craftApi.invokeMcpRpc({
        method: 'tools/call',
        params: { name: selectedToolName, arguments: parsedArgs },
      });
      return { res, ms: Math.max(1, Math.round(performance.now() - started)) };
    },
    onSuccess: ({ res, ms }) => {
      setRpcLatencyMs(ms);
      setRpcOutput(JSON.stringify(res, null, 2));
      onNotify(`MCP JSON-RPC tools/call(${selectedToolName}) finished in ${ms}ms.`);
    },
    onError: (err: Error) => {
      setRpcOutput(`Error: ${err.message}`);
      onNotify(`MCP JSON-RPC failed: ${err.message}`);
    },
  });

  const installPackMutation = useMutation({
    mutationFn: (packId: string) => craftApi.installStarterCartridge(packId),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      setExchangeReceipt({
        kind: 'ok',
        message: `Installed starter pack '${res.name}' (${res.installedSkills} skills mounted, ${res.updatedMcpBindings} MCP bindings synced).`,
      });
      onNotify(`Installed '${res.name}' (${res.installedSkills} skills, ${res.updatedMcpBindings} MCP bindings).`);
    },
    onError: (err: Error) => {
      setExchangeReceipt({ kind: 'error', message: err.message });
      onNotify(`Install starter cartridge failed: ${err.message}`);
    },
  });

  const exportPackMutation = useMutation({
    mutationFn: () => craftApi.exportCartridgePack('CRAFT Local Workspace Cartridge Bundle'),
    onSuccess: (pack) => {
      const formatted = JSON.stringify(pack, null, 2);
      setCartridgeJson(formatted);
      setShowExchangeDrawer(true);
      setExchangeReceipt({
        kind: 'ok',
        message: `Exported sealed cartridge ${pack.packId} (${pack.payload.skills.length} skills · SHA-256 ${pack.checksumSha256.slice(0, 16)}…).`,
      });
      try {
        const blob = new Blob([formatted], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${pack.packId}.cartridge.json`;
        anchor.click();
        // The address is given back after the download has begun.
        //
        // It was given back at once — and a browser that is given the
        // address back before the download has begun cancels it. So the
        // file that was exported was never written.
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch {
        // Download optional in headless environments; JSON is already populated in drawer.
      }
      onNotify(`Sealed cartridge ${pack.packId} exported (SHA-256 ${pack.checksumSha256.slice(0, 12)}).`);
    },
    onError: (err: Error) => {
      setExchangeReceipt({ kind: 'error', message: err.message });
      onNotify(`Export cartridge failed: ${err.message}`);
    },
  });

  const importPackMutation = useMutation({
    mutationFn: () => {
      const parsed = JSON.parse(cartridgeJson) as PortableCartridgePackDto;
      return craftApi.importCartridgePack(parsed);
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      setExchangeReceipt({
        kind: 'ok',
        message: `SHA-256 verified & imported '${res.name}' (${res.installedSkills} skills, ${res.updatedMcpBindings} MCP bindings).`,
      });
      onNotify(`Verified & imported cartridge '${res.name}'.`);
    },
    onError: (err: Error) => {
      setExchangeReceipt({ kind: 'error', message: `Verification rejected: ${err.message}` });
      onNotify(`Cartridge import rejected: ${err.message}`);
    },
  });

  const updateSkillMutation = useMutation({
    mutationFn: ({ id, enabled, mountedSubAgents }: { id: string; enabled?: boolean; mountedSubAgents?: string[] }) =>
      craftApi.updateSkill(id, { enabled, mountedSubAgents }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      onNotify(`Skill '${res.skill.name}' updated.`);
    },
    onError: (err: Error) => onNotify(`Skill update failed: ${err.message}`),
  });

  const createSkillMutation = useMutation({
    mutationFn: () =>
      craftApi.createSkill({
        name: skillName.trim(),
        category: skillCategory,
        description: skillDesc.trim() || skillName.trim(),
        instructionPrompt: skillPrompt.trim(),
        mountedSubAgents: skillAgents,
        safetyTier: 'staged-diff',
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      setShowNewSkill(false);
      setSkillName('');
      setSkillDesc('');
      setSkillPrompt('');
      onNotify(`Mounted new custom skill '${res.skill.name}' (${res.skill.slug}).`);
    },
    onError: (err: Error) => onNotify(`Create skill failed: ${err.message}`),
  });

  const deleteSkillMutation = useMutation({
    mutationFn: (id: string) => craftApi.deleteSkill(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      onNotify('Deleted custom skill.');
    },
    onError: (err: Error) => onNotify(`Delete skill failed: ${err.message}`),
  });

  const handleSelectTool = (toolName: string) => {
    setSelectedToolName(toolName);
    const meta = allTools.find((t) => t.name === toolName);
    setRpcArgsText(JSON.stringify(meta?.sampleArgs ?? {}, null, 2));
  };

  const catalog = catalogQuery.data?.catalog ?? [];

  return (
    <div data-testid="forge-mcp-skill-bay" className="space-y-6">
      {/* SECTION 1: OFFLINE STARTER CARTRIDGE MARKETPLACE & PORTABLE SHA-256 EXCHANGE */}
      <div
        data-testid="forge-cartridge-marketplace"
        className="border border-[var(--craft-border)] bg-[var(--craft-surface)]"
      >
        <div className="px-3.5 py-2.5 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-border)] flex flex-wrap items-center justify-between gap-2">
          <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-text)] inline-flex items-center gap-1.5">
            <Package className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
            <span>
              Offline Cartridge Marketplace ({catalog.length} Curated Starter Packs · SHA-256 Sealed)
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <CraftButton
              variant="paper"
              size="sm"
              data-testid="cartridge-export-btn"
              disabled={exportPackMutation.isPending}
              onClick={() => exportPackMutation.mutate()}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{exportPackMutation.isPending ? 'Sealing…' : 'Export Cartridge Pack'}</span>
            </CraftButton>
            <CraftButton
              variant="primary"
              size="sm"
              data-testid="cartridge-import-toggle-btn"
              onClick={() => setShowExchangeDrawer((v) => !v)}
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{showExchangeDrawer ? 'Hide SHA-256 Drawer' : 'Import / Verify Bundle'}</span>
            </CraftButton>
          </div>
        </div>

        {exchangeReceipt && (
          <div
            data-testid="cartridge-exchange-receipt"
            className={`px-4 py-2.5 border-b font-mono text-xs flex items-center gap-2 ${
              exchangeReceipt.kind === 'ok'
                ? 'border-[var(--craft-status-pass)]/40 bg-[var(--craft-status-pass-bg)] text-[var(--craft-status-pass)]'
                : 'border-[var(--craft-status-fail)]/40 bg-[var(--craft-status-fail-bg)] text-[var(--craft-status-fail)]'
            }`}
          >
            {exchangeReceipt.kind === 'ok' ? (
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{exchangeReceipt.message}</span>
          </div>
        )}

        {showExchangeDrawer && (
          <div
            data-testid="cartridge-exchange-drawer"
            className="p-4 border-b border-[var(--craft-border)] bg-[var(--craft-surface-alt)] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px]">
              <span className="font-bold uppercase text-[var(--craft-text)]">
                Portable Cartridge Bundle JSON (craft-cartridge-pack-v1 · Tamper-Checked SHA-256)
              </span>
              <span className="text-[var(--craft-muted)]">100% OFFLINE AIR-GAPPED EXCHANGE</span>
            </div>
            <CraftTextarea
              rows={6}
              data-testid="cartridge-json-input"
              value={cartridgeJson}
              onChange={(e) => setCartridgeJson(e.target.value)}
              placeholder='Paste a craft-cartridge-pack-v1 JSON bundle or click "Export Cartridge Pack" / "Inspect Seal"…'
              className="w-full p-2.5 font-mono text-[11px] bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)]"
            />
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-mono text-[10.5px] text-[var(--craft-muted)]">
                Any byte tampered in payload.skills or payload.mcpBindings fails SHA-256 verification before SQLite write.
              </span>
              <div className="flex items-center gap-2">
                <CraftButton
                  variant="paper"
                  size="sm"
                  onClick={() => {
                    setCartridgeJson('');
                    setExchangeReceipt(null);
                  }}
                >
                  Clear
                </CraftButton>
                <CraftButton
                  variant="acid"
                  size="sm"
                  data-testid="cartridge-import-submit-btn"
                  disabled={importPackMutation.isPending || !cartridgeJson.trim()}
                  onClick={() => importPackMutation.mutate()}
                >
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {importPackMutation.isPending ? 'Verifying SHA-256…' : 'Verify SHA-256 & Import'}
                  </span>
                </CraftButton>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-[var(--craft-hairline)]">
          {catalog.map((pack) => (
            <div
              key={pack.packId}
              data-testid={`cartridge-pack-${pack.packId}`}
              className="p-4 bg-[var(--craft-surface)] flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                  <span className="uppercase font-bold text-signal">
                    {pack.category} · v{pack.version} · {pack.skillsCount} SKILLS
                  </span>
                  <span
                    className={`uppercase font-bold inline-flex items-center gap-1 ${
                      pack.installed
                        ? 'text-[var(--craft-status-pass)]'
                        : 'text-[var(--craft-muted)]'
                    }`}
                  >
                    {pack.installed && <CheckCircle2 className="w-3 h-3" aria-hidden="true" />}
                    <span>
                      {pack.installed
                        ? 'INSTALLED'
                        : `${pack.installedSkillsCount}/${pack.skillsCount} MOUNTED`}
                    </span>
                  </span>
                </div>

                <h4 className="font-display text-sm font-extrabold text-[var(--craft-text)]">
                  {pack.name}
                </h4>
                <p className="text-xs text-[var(--craft-muted)] leading-snug">
                  {pack.description}
                </p>
              </div>

              <div className="pt-2.5 border-t border-[var(--craft-hairline)] flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                <div className="text-[var(--craft-muted)] space-y-0.5">
                  <div>
                    Agents:{' '}
                    <strong className="text-[var(--craft-text)] uppercase">
                      {pack.recommendedSubAgents.join(' · ')}
                    </strong>
                  </div>
                  <div>
                    Seal: <span className="text-[var(--craft-text)]">{pack.sealedPack.checksumSha256.slice(0, 14)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <CraftButton
                    variant="paper"
                    size="sm"
                    onClick={() => {
                      setCartridgeJson(JSON.stringify(pack.sealedPack, null, 2));
                      setShowExchangeDrawer(true);
                      setExchangeReceipt({
                        kind: 'ok',
                        message: `Loaded sealed manifest for '${pack.name}' (SHA-256 ${pack.sealedPack.checksumSha256.slice(0, 16)}…).`,
                      });
                    }}
                  >
                    Inspect Seal
                  </CraftButton>
                  <CraftButton
                    variant={pack.installed ? 'acid' : 'primary'}
                    size="sm"
                    data-testid={`install-pack-${pack.packId}`}
                    disabled={installPackMutation.isPending}
                    onClick={() => installPackMutation.mutate(pack.packId)}
                  >
                    {pack.installed ? 'Re-Sync Pack' : 'Install Pack'}
                  </CraftButton>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 2: BUILT-IN STARTER MCP REGISTRY + LIVE JSON-RPC 2.0 INSPECTOR */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 border border-[var(--craft-border)] bg-[var(--craft-surface)]">
          <div className="px-3.5 py-2.5 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-border)] font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-text)] flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
              <span>Built-In Starter MCP Servers ({mcpServers.length} Local JSON-RPC 2.0)</span>
            </span>
            <span className="text-[var(--craft-muted)]">ZERO EXTERNAL INSTALL</span>
          </div>

          <div className="divide-y divide-[var(--craft-hairline)]">
            {mcpServers.map((srv) => (
              <div key={srv.id} className="p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-bold text-[var(--craft-text)]">
                      {srv.name}{' '}
                      <span className="text-signal font-normal">{srv.uri}</span>
                    </div>
                    <p className="text-xs text-[var(--craft-muted)] mt-0.5">{srv.description}</p>
                  </div>

                  <CraftButton
                    variant={srv.enabled ? 'acid' : 'paper'}
                    size="sm"
                    disabled={toggleMcpMutation.isPending}
                    onClick={() => toggleMcpMutation.mutate({ id: srv.id, enabled: !srv.enabled })}
                  >
                    {srv.enabled ? 'Enabled' : 'Disabled'}
                  </CraftButton>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--craft-hairline)] font-mono text-[10.5px]">
                  <span className="text-[var(--craft-muted)]">
                    Tools: <strong className="text-[var(--craft-text)]">{srv.tools.map((t) => t.name).join(' · ')}</strong>
                  </span>
                  <div className="flex items-center gap-1">
                    {ALL_SUBAGENTS.map((role) => {
                      const assigned = srv.assignedSubAgents.includes(role);
                      return (
                        <button
                          key={role}
                          type="button"
                          onClick={() => {
                            const next = assigned
                              ? srv.assignedSubAgents.filter((r) => r !== role)
                              : [...srv.assignedSubAgents, role];
                            toggleMcpMutation.mutate({ id: srv.id, assignedSubAgents: next });
                          }}
                          className={`px-1.5 py-0.5 border cursor-pointer uppercase text-[10px] ${
                            assigned
                              ? 'border-signal bg-signal text-ink font-bold'
                              : 'border-[var(--craft-hairline)] text-[var(--craft-muted)] hover:text-[var(--craft-text)]'
                          }`}
                        >
                          {role.slice(0, 4)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Live JSON-RPC 2.0 Tool Tester */}
        <div className="lg:col-span-5 border border-[var(--craft-border)] bg-[var(--craft-surface)] flex flex-col">
          <div className="px-3.5 py-2.5 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-border)] font-mono text-[10.5px] font-bold uppercase tracking-wider text-signal flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Live MCP JSON-RPC 2.0 Inspector</span>
            </span>
            {rpcLatencyMs !== null && (
              <span className="text-[var(--craft-muted)] tabular-nums">{rpcLatencyMs}ms</span>
            )}
          </div>

          <div className="p-3.5 space-y-3 flex-1 flex flex-col">
            <label className="block space-y-1 font-mono text-xs">
              <span className="text-[10px] uppercase text-[var(--craft-muted)]">Select MCP Tool</span>
              <select
                value={selectedToolName}
                onChange={(e) => handleSelectTool(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-[var(--craft-surface-alt)] border border-[var(--craft-border)] text-[var(--craft-text)]"
              >
                {allTools.map((t) => (
                  <option key={t.name} value={t.name}>
                    {t.name} ({t.enabled ? 'active' : 'disabled'})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 font-mono text-xs">
              <span className="text-[10px] uppercase text-[var(--craft-muted)]">JSON Arguments</span>
              <CraftTextarea
                rows={4}
                value={rpcArgsText}
                onChange={(e) => setRpcArgsText(e.target.value)}
                className="w-full p-2.5 bg-[var(--craft-surface-alt)] border border-[var(--craft-border)] text-[var(--craft-text)] text-[11px]"
              />
            </label>

            <CraftButton
              variant="primary"
              size="sm"
              disabled={invokeRpcMutation.isPending}
              onClick={() => invokeRpcMutation.mutate()}
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{invokeRpcMutation.isPending ? 'Invoking RPC…' : 'Execute JSON-RPC Call'}</span>
            </CraftButton>

            <div className="flex-1 min-h-[160px] border border-[var(--craft-hairline)] bg-[var(--craft-surface-alt)] p-2.5 overflow-auto">
              <pre
                data-testid="mcp-rpc-output"
                className="font-mono text-[11px] text-[var(--craft-text)] whitespace-pre-wrap break-all"
              >
                {rpcOutput ?? '// Pick any starter MCP tool (e.g. brain.ready_queue, sqlite.list_tables, policy.evaluate_path) and execute live JSON-RPC 2.0 locally.'}
              </pre>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 3: MOUNTED LOCAL SKILL CARTRIDGES */}
      <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)]">
        <div className="px-3.5 py-2.5 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-border)] flex flex-wrap items-center justify-between gap-2">
          <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-text)] inline-flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
            <span>Mounted Local Skills ({skills.length} Cartridges · Hot-Mount per Sub-Agent)</span>
          </div>
          <CraftButton variant="primary" size="sm" onClick={() => setShowNewSkill((v) => !v)}>
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showNewSkill ? 'Close Author Form' : 'Author Custom Skill'}</span>
          </CraftButton>
        </div>

        {showNewSkill && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!skillName.trim() || !skillPrompt.trim()) return;
              createSkillMutation.mutate();
            }}
            className="p-4 border-b border-[var(--craft-border)] bg-[var(--craft-surface-alt)] space-y-3"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono text-xs">
              <label className="space-y-1 block">
                <span className="text-[10px] uppercase text-[var(--craft-muted)]">Skill Name</span>
                <input
                  type="text"
                  required
                  value={skillName}
                  onChange={(e) => setSkillName(e.target.value)}
                  placeholder="e.g. Rust Zero-Unsafe Auditor"
                  className="w-full px-2.5 py-1.5 bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)] font-sans"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[10px] uppercase text-[var(--craft-muted)]">Category</span>
                <select
                  value={skillCategory}
                  onChange={(e) => setSkillCategory(e.target.value as AgentSkillDto['category'])}
                  className="w-full px-2.5 py-1.5 bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)]"
                >
                  <option value="architecture">architecture</option>
                  <option value="security">security</option>
                  <option value="verification">verification</option>
                  <option value="planning">planning</option>
                  <option value="ui-craft">ui-craft</option>
                </select>
              </label>
              <label className="space-y-1 block">
                <span className="text-[10px] uppercase text-[var(--craft-muted)]">Summary</span>
                <input
                  type="text"
                  value={skillDesc}
                  onChange={(e) => setSkillDesc(e.target.value)}
                  placeholder="Concise description of what this cartridge enforces…"
                  className="w-full px-2.5 py-1.5 bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)] font-sans"
                />
              </label>
            </div>

            <label className="block space-y-1 font-mono text-xs">
              <span className="text-[10px] uppercase text-[var(--craft-muted)]">
                System Prompt Directive (Injected into Mounted Sub-Agents)
              </span>
              <CraftTextarea
                rows={2}
                required
                value={skillPrompt}
                onChange={(e) => setSkillPrompt(e.target.value)}
                placeholder="Reject any Rust unsafe blocks or unwrap() calls in production modules…"
                className="w-full p-2.5 bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)] font-sans"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-mono text-[10.5px]">
                <span className="text-[var(--craft-muted)]">Mount on:</span>
                {ALL_SUBAGENTS.map((role) => {
                  const active = skillAgents.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() =>
                        setSkillAgents((prev) =>
                          prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
                        )
                      }
                      className={`px-2 py-0.5 border cursor-pointer uppercase ${
                        active
                          ? 'border-signal bg-signal text-ink font-bold'
                          : 'border-[var(--craft-border)] text-[var(--craft-muted)]'
                      }`}
                    >
                      {role}
                    </button>
                  );
                })}
              </div>
              <CraftButton type="submit" variant="primary" size="sm" disabled={createSkillMutation.isPending}>
                {createSkillMutation.isPending ? 'Saving…' : 'Save & Mount Skill'}
              </CraftButton>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 divide-y md:divide-y-0 md:gap-px bg-[var(--craft-hairline)]">
          {skills.map((sk) => (
            <div key={sk.id} className="p-4 bg-[var(--craft-surface)] flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-[10px] uppercase text-signal font-bold">
                      {sk.category} · {sk.builtIn ? 'STARTER' : 'CUSTOM'} · v{sk.version}
                    </div>
                    <h4 className="font-display text-sm font-extrabold text-[var(--craft-text)] mt-0.5">
                      {sk.name}
                    </h4>
                  </div>
                  <div className="flex items-center gap-1">
                    {!sk.builtIn && (
                      <button
                        type="button"
                        onClick={() => deleteSkillMutation.mutate(sk.id)}
                        className="p-1 text-[var(--craft-muted)] hover:text-red-500 cursor-pointer"
                        aria-label={`Delete ${sk.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => updateSkillMutation.mutate({ id: sk.id, enabled: !sk.enabled })}
                      className={`px-2 py-0.5 font-mono text-[10px] font-bold border cursor-pointer ${
                        sk.enabled
                          ? 'border-[var(--craft-status-pass)] text-[var(--craft-status-pass)]'
                          : 'border-[var(--craft-border)] text-[var(--craft-muted)]'
                      }`}
                    >
                      {sk.enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[var(--craft-muted)] leading-snug">{sk.description}</p>
              </div>

              <div className="pt-2 border-t border-[var(--craft-hairline)] flex flex-wrap items-center justify-between gap-1.5 font-mono text-[10px]">
                <span className="text-[var(--craft-muted)] uppercase">{sk.safetyTier}</span>
                <div className="flex items-center gap-1">
                  {ALL_SUBAGENTS.map((role) => {
                    const mounted = sk.mountedSubAgents.includes(role);
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => {
                          const next = mounted
                            ? sk.mountedSubAgents.filter((r) => r !== role)
                            : [...sk.mountedSubAgents, role];
                          updateSkillMutation.mutate({ id: sk.id, mountedSubAgents: next });
                        }}
                        className={`px-1.5 py-0.5 border cursor-pointer uppercase ${
                          mounted
                            ? 'border-signal bg-signal text-ink font-bold'
                            : 'border-[var(--craft-hairline)] text-[var(--craft-muted)] hover:text-[var(--craft-text)]'
                        }`}
                      >
                        {role.slice(0, 4)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
