import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Save, ShieldCheck, Upload } from 'lucide-react';
import {
  craftApi,
  type OfflineWorkspaceSnapshotDto,
  type PolicyEvaluationDto,
  type PolicyGuardConfigDto,
} from '@craft/sdk';
import { CraftButton } from '@craft/ui';
import { ComputeDesktopParityPanel } from './ComputeDesktopParityPanel';
import { MonorepoDoctorPanel } from './MonorepoDoctorPanel';

export function PolicyGuardSnapshotPanel({
  policy,
  onNotify,
}: {
  policy: PolicyGuardConfigDto | undefined;
  onNotify: (msg: string) => void;
}) {
  const queryClient = useQueryClient();

  const [protectedGlobs, setProtectedGlobs] = useState('');
  const [adminGlobs, setAdminGlobs] = useState('');
  const [maxDiffLines, setMaxDiffLines] = useState(180);
  const [autoVerify, setAutoVerify] = useState(true);
  const [autoRollback, setAutoRollback] = useState(true);

  const [testPath, setTestPath] = useState('contracts/universe-99.json');
  const [testRole, setTestRole] = useState('Engineer');
  const [evalResult, setEvalResult] = useState<PolicyEvaluationDto | null>(null);

  const [exportedSnap, setExportedSnap] = useState<OfflineWorkspaceSnapshotDto | null>(null);
  const [importJson, setImportJson] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!policy) return;
    setProtectedGlobs(policy.protectedReadOnlyGlobs.join('\n'));
    setAdminGlobs(policy.adminOnlyWriteGlobs.join('\n'));
    setMaxDiffLines(policy.maxDiffLinesPerPatch);
    setAutoVerify(policy.autoVerifyOnApprove);
    setAutoRollback(policy.autoRollbackOnFail);
  }, [policy]);

  const auditQuery = useQuery({
    queryKey: ['control-plane', 'audit-chain'],
    queryFn: () => craftApi.listAuditChain(),
  });

  const savePolicyMutation = useMutation({
    mutationFn: () =>
      craftApi.updatePolicyGuard({
        protectedReadOnlyGlobs: protectedGlobs
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        adminOnlyWriteGlobs: adminGlobs
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        maxDiffLinesPerPatch: Number(maxDiffLines) || 180,
        autoVerifyOnApprove: autoVerify,
        autoRollbackOnFail: autoRollback,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['control-plane'] });
      onNotify('Policy Guard rules saved to SQLite & sealed in SHA-256 audit ledger.');
    },
    onError: (err: Error) => onNotify(`Policy update blocked: ${err.message}`),
  });

  const evalMutation = useMutation({
    mutationFn: () =>
      craftApi.evaluatePolicyPath({
        filePath: testPath.trim(),
        unifiedDiff: '+// dry-run test line\n-// previous line',
        actorRole: testRole,
      }),
    onSuccess: (res) => setEvalResult(res.evaluation),
    onError: (err: Error) => onNotify(`Policy dry-run failed: ${err.message}`),
  });

  const exportMutation = useMutation({
    mutationFn: () => craftApi.exportWorkspaceSnapshot(),
    onSuccess: (snap) => {
      setExportedSnap(snap);
      setImportJson(JSON.stringify(snap, null, 2));
      const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `craft-forge-snapshot-${snap.checksumSha256.slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify(`Exported SHA-256 sealed snapshot (${snap.checksumSha256.slice(0, 14)}…).`);
    },
    onError: (err: Error) => onNotify(`Snapshot export failed: ${err.message}`),
  });

  const importMutation = useMutation({
    mutationFn: () => {
      const parsed = JSON.parse(importJson) as OfflineWorkspaceSnapshotDto;
      return craftApi.importWorkspaceSnapshot(parsed);
    },
    onSuccess: (res) => {
      setImportStatus(
        `SHA-256 VERIFIED · Restored ${res.restored.mcpServers} MCP servers, ${res.restored.skills} skills, ${res.restored.sessions} sessions, ${res.restored.patches} patches.`
      );
      void queryClient.invalidateQueries({ queryKey: ['control-plane'] });
      onNotify('Offline workspace snapshot verified & restored cleanly.');
    },
    onError: (err: Error) => {
      setImportStatus(`REJECTED: ${err.message}`);
      onNotify(`Snapshot import rejected: ${err.message}`);
    },
  });

  return (
    <div data-testid="forge-policy-backup" className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Policy Guard Rules-as-Code Editor */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            savePolicyMutation.mutate();
          }}
          className="lg:col-span-7 border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--craft-hairline)] pb-2.5">
            <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-text)] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
              <span>Policy Guard · Rules-as-Code (Enforced Server-Side)</span>
            </span>
            <CraftButton type="submit" variant="primary" size="sm" disabled={savePolicyMutation.isPending}>
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{savePolicyMutation.isPending ? 'Saving…' : 'Save Policy Rules'}</span>
            </CraftButton>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-xs">
            <label className="block space-y-1">
              <span className="text-[10px] uppercase text-[var(--craft-muted)]">
                Protected Read-Only Globs (1 per line)
              </span>
              <textarea
                rows={5}
                value={protectedGlobs}
                onChange={(e) => setProtectedGlobs(e.target.value)}
                className="w-full p-2.5 bg-[var(--craft-surface-alt)] border border-[var(--craft-border)] text-[var(--craft-text)] text-[11px]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] uppercase text-[var(--craft-muted)]">
                Admin/Director-Only Write Globs
              </span>
              <textarea
                rows={5}
                value={adminGlobs}
                onChange={(e) => setAdminGlobs(e.target.value)}
                className="w-full p-2.5 bg-[var(--craft-surface-alt)] border border-[var(--craft-border)] text-[var(--craft-text)] text-[11px]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--craft-hairline)] font-mono text-xs items-center">
            <label className="block space-y-1">
              <span className="text-[10px] uppercase text-[var(--craft-muted)]">Max Diff Lines / Patch</span>
              <input
                type="number"
                min={10}
                max={2000}
                value={maxDiffLines}
                onChange={(e) => setMaxDiffLines(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 bg-[var(--craft-surface-alt)] border border-[var(--craft-border)] text-[var(--craft-text)] tabular-nums"
              />
            </label>

            <label className="flex items-center gap-2 cursor-pointer pt-4">
              <input
                type="checkbox"
                checked={autoVerify}
                onChange={(e) => setAutoVerify(e.target.checked)}
                className="accent-[var(--craft-accent)]"
              />
              <span className="text-[11px] text-[var(--craft-text)]">Auto-Verify on Approve</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer pt-4">
              <input
                type="checkbox"
                checked={autoRollback}
                onChange={(e) => setAutoRollback(e.target.checked)}
                className="accent-[var(--craft-accent)]"
              />
              <span className="text-[11px] text-[var(--craft-text)]">Auto-Rollback on Fail</span>
            </label>
          </div>

          {/* Live Path Policy Dry-Run Tester */}
          <div className="pt-3 border-t border-[var(--craft-hairline)] space-y-2">
            <div className="font-mono text-[10px] font-bold uppercase text-[var(--craft-muted)]">
              Dry-Run Path Evaluator
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={testPath}
                onChange={(e) => setTestPath(e.target.value)}
                placeholder="e.g. .env or contracts/universe-99.json"
                className="flex-1 min-w-[180px] px-2.5 py-1.5 font-mono text-xs bg-[var(--craft-surface-alt)] border border-[var(--craft-border)] text-[var(--craft-text)]"
              />
              <select
                value={testRole}
                onChange={(e) => setTestRole(e.target.value)}
                className="px-2.5 py-1.5 font-mono text-xs bg-[var(--craft-surface-alt)] border border-[var(--craft-border)] text-[var(--craft-text)]"
              >
                <option value="Admin">Admin</option>
                <option value="Director">Director</option>
                <option value="Engineer">Engineer</option>
                <option value="Operator">Operator</option>
              </select>
              <CraftButton
                type="button"
                variant="paper"
                size="sm"
                onClick={() => evalMutation.mutate()}
              >
                Test Policy
              </CraftButton>
            </div>
            {evalResult && (
              <div
                data-testid="policy-eval-result"
                className={`p-2.5 font-mono text-[11px] border ${
                  evalResult.allowed
                    ? 'border-[var(--craft-status-pass)]/40 bg-[var(--craft-status-pass-bg)] text-[var(--craft-status-pass)]'
                    : 'border-[var(--craft-status-fail)]/40 bg-[var(--craft-status-fail-bg)] text-[var(--craft-status-fail)]'
                }`}
              >
                <strong>{evalResult.allowed ? 'ALLOWED' : 'BLOCKED'}</strong> (evaluation {evalResult.evaluationHash})
                {evalResult.violations.length > 0 && ` — ${evalResult.violations.join(' | ')}`}
                {evalResult.warnings.length > 0 && evalResult.violations.length === 0 && ` — ${evalResult.warnings.join(' | ')}`}
              </div>
            )}
          </div>
        </form>

        {/* Offline SHA-256 Workspace Snapshot Backup & Restore */}
        <div className="lg:col-span-5 border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-3 flex flex-col">
          <div className="border-b border-[var(--craft-hairline)] pb-2.5 flex items-center justify-between gap-2">
            <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-signal">
              Offline Workspace Snapshot (SHA-256)
            </span>
            <CraftButton
              variant="acid"
              size="sm"
              disabled={exportMutation.isPending}
              onClick={() => exportMutation.mutate()}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export Snapshot</span>
            </CraftButton>
          </div>

          <p className="text-xs text-[var(--craft-muted)]">
            Packages local SQLite Policy Guard rules, MCP configs, Skill Cartridges, Session History, and Patch Snapshots into a portable SHA-256 sealed JSON bundle. Tampered bundles are rejected automatically.
          </p>

          {exportedSnap && (
            <div
              data-testid="snapshot-export-receipt"
              className="p-2.5 bg-[var(--craft-surface-alt)] border border-[var(--craft-hairline)] font-mono text-[11px] space-y-1"
            >
              <div className="text-[var(--craft-status-pass)] font-bold">
                SHA-256: {exportedSnap.checksumSha256.slice(0, 32)}…
              </div>
              <div className="text-[var(--craft-muted)]">
                {exportedSnap.payload.mcpServers.length} MCP · {exportedSnap.payload.skills.length} Skills ·{' '}
                {exportedSnap.payload.sessions.length} Sessions · {exportedSnap.payload.patches.length} Patches
              </div>
            </div>
          )}

          <label className="block space-y-1 font-mono text-xs flex-1 flex flex-col">
            <span className="text-[10px] uppercase text-[var(--craft-muted)]">
              Snapshot JSON Payload (Paste or Edit to Test Integrity Verification)
            </span>
            <textarea
              rows={6}
              value={importJson}
              onChange={(e) => setImportJson(e.target.value)}
              placeholder='{"formatVersion": "craft-forge-snapshot-v1", ...}'
              className="w-full flex-1 p-2.5 bg-[var(--craft-surface-alt)] border border-[var(--craft-border)] text-[var(--craft-text)] text-[11px]"
            />
          </label>

          <CraftButton
            variant="primary"
            size="sm"
            disabled={importMutation.isPending || !importJson.trim()}
            onClick={() => importMutation.mutate()}
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{importMutation.isPending ? 'Verifying SHA-256…' : 'Verify & Restore Snapshot'}</span>
          </CraftButton>

          {importStatus && (
            <div className="p-2.5 font-mono text-[11px] border border-[var(--craft-hairline)] bg-[var(--craft-surface-alt)] text-[var(--craft-text)]">
              {importStatus}
            </div>
          )}
        </div>
      </div>

      {/* Live Polyglot Monorepo Doctor */}
      <MonorepoDoctorPanel onNotify={onNotify} />

      {/* Rust Compute Sidecar & Desktop Tauri v2 3-Surface Parity */}
      <ComputeDesktopParityPanel onNotify={onNotify} />

      {/* Recent SHA-256 Tamper-Evident Audit Chain */}
      <div className="border border-[var(--craft-border)] overflow-x-auto bg-[var(--craft-surface)]">
        <div className="px-3.5 py-2.5 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-border)] font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-muted)]">
          SHA-256 Tamper-Evident Audit Ledger ({auditQuery.data?.entries.length ?? 0})
        </div>
        <table className="w-full text-left border-collapse font-mono text-xs">
          <thead>
            <tr className="border-b border-[var(--craft-hairline)] text-[10px] uppercase text-[var(--craft-muted)]">
              <th className="px-3 py-2">Action</th>
              <th className="px-3 py-2">Actor</th>
              <th className="px-3 py-2">Target</th>
              <th className="px-3 py-2">Entry Hash</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--craft-hairline)]">
            {(auditQuery.data?.entries ?? []).slice(0, 8).map((entry, idx) => {
              const raw = entry as Record<string, unknown>;
              const actor = String(raw.actorId ?? raw.actor_id ?? 'system');
              const hash = String(raw.entryHash ?? raw.entry_hash ?? '');
              const rowKey = String(raw.id ?? raw.seq ?? idx);
              return (
                <tr key={rowKey}>
                  <td className="px-3 py-2 font-bold text-signal">{String(raw.action ?? '')}</td>
                  <td className="px-3 py-2 text-[var(--craft-text)]">{actor}</td>
                  <td className="px-3 py-2 text-[var(--craft-muted)]">{String(raw.target ?? '')}</td>
                  <td className="px-3 py-2 text-[var(--craft-muted)]">
                    {hash ? `${hash.slice(0, 18)}…` : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
