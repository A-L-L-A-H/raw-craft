import { useEffect, useState } from 'react';
import {
  computeSha256HexWeb,
  decodeWasmBase64,
  instantiateCraftWasmBytes,
  type CraftWasmInstanceHandle,
  type CraftWasmViewNode,
} from '@craft/kernel';
import { craftApi, type WasmBundleDto, type WasmInvokeResultDto } from '@craft/sdk';
import {
  CraftAlert,
  CraftButton,
  CraftField,
  CraftInput,
  CraftKeyValueList,
  CraftPanel,
  CraftSpinner,
  DataTable,
  WorldKpiStrip,
} from '@craft/ui';

interface WasmSlotRendererProps {
  pluginId: string;
  workspaceId: string;
  onNotify?: (msg: string) => void;
}

export function WasmSlotRenderer({
  pluginId,
  workspaceId,
  onNotify,
}: WasmSlotRendererProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bundle, setBundle] = useState<WasmBundleDto | null>(null);
  const [instance, setInstance] = useState<CraftWasmInstanceHandle | null>(null);
  const [verifiedSha, setVerifiedSha] = useState<string | null>(null);
  const [invokingOpcode, setInvokingOpcode] = useState<number | null>(null);
  const [lastInvoke, setLastInvoke] = useState<WasmInvokeResultDto | null>(null);
  const [browserResultCode, setBrowserResultCode] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setLastInvoke(null);
    setBrowserResultCode(null);

    void (async () => {
      try {
        const fetched = await craftApi.getPluginWasmBundle(pluginId);
        const bytes = decodeWasmBase64(fetched.wasmBase64);
        const computedSha = await computeSha256HexWeb(bytes);
        if (computedSha.toLowerCase() !== fetched.sha256.toLowerCase()) {
          throw new Error(
            `WASM integrity check failed for ${pluginId}: expected ${fetched.sha256.slice(0, 12)}, got ${computedSha.slice(0, 12)}`
          );
        }
        const wasmHandle = await instantiateCraftWasmBytes(bytes);
        if (!cancelled) {
          setBundle(fetched);
          setVerifiedSha(computedSha);
          setInstance(wasmHandle);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load WASM component');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pluginId]);

  const handleDispatchIntent = async (opcode = 101, label?: string) => {
    if (!instance || invokingOpcode !== null) return;
    setInvokingOpcode(opcode);
    try {
      const localCode = instance.dispatchIntent(opcode, 0);
      setBrowserResultCode(localCode);
      const serverRes = await craftApi.invokePluginWasm(pluginId, {
        opcode,
        arg: 0,
        workspaceId,
      });
      setLastInvoke(serverRes);
      onNotify?.(
        `WASM ${pluginId}: ${label ?? `opcode ${opcode}`} → browser(${localCode}) · host(${serverRes.resultCode})`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'WASM invocation failed';
      setError(msg);
      onNotify?.(msg);
    } finally {
      setInvokingOpcode(null);
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <CraftSpinner label={`Verifying & instantiating ${pluginId}.wasm…`} />
      </div>
    );
  }

  if (error || !instance || !bundle) {
    return (
      <CraftAlert tone="danger" title="WASM Sandbox Error">
        {error ?? 'WASM bundle could not be verified.'}
      </CraftAlert>
    );
  }

  return (
    <div className="space-y-4">
      <div className="px-3.5 py-2.5 bg-ink text-warm border-[1.5px] border-[var(--craft-border)] font-mono text-[11px] flex flex-wrap items-center justify-between gap-2">
        <span>
          <span className="text-acid font-bold">VERIFIED WASM</span> · {bundle.pluginId} · ABI v
          {instance.abiVersion}
        </span>
        <span className="text-ash tabular-nums">
          {bundle.sizeBytes} B · sha256:{verifiedSha?.slice(0, 16)}…
        </span>
      </div>

      <WasmViewNodeRenderer
        node={instance.descriptor.view}
        invokingOpcode={invokingOpcode}
        onDispatchIntent={handleDispatchIntent}
      />

      {lastInvoke ? (
        <CraftAlert
          tone={lastInvoke.syscall.authorized ? 'success' : 'warning'}
          title={`Host Syscall Result (Opcode ${lastInvoke.opcode})`}
        >
          <span className="font-mono text-xs">
            browser_wasm={browserResultCode ?? 'n/a'} · host_result={lastInvoke.resultCode} ·
            capability_check={lastInvoke.syscall.authorized ? 'ALLOWED' : 'DENIED (-403)'}
          </span>
        </CraftAlert>
      ) : null}
    </div>
  );
}

function WasmViewNodeRenderer({
  node,
  invokingOpcode,
  onDispatchIntent,
}: {
  node: CraftWasmViewNode;
  invokingOpcode: number | null;
  onDispatchIntent: (opcode?: number, label?: string) => void;
}) {
  const [formState, setFormState] = useState<Record<string, string>>({});

  switch (node.kind) {
    case 'panel':
      return (
        <CraftPanel
          title={node.title}
          subtitle={node.subtitle}
          headerAction={
            node.badge ? (
              <span className="font-mono text-[11px] font-bold text-rust dark:text-acid">
                {node.badge}
              </span>
            ) : undefined
          }
        >
          <div className="space-y-4">
            {node.children.map((child, idx) => (
              <WasmViewNodeRenderer
                key={`${child.kind}-${idx}`}
                node={child}
                invokingOpcode={invokingOpcode}
                onDispatchIntent={onDispatchIntent}
              />
            ))}
          </div>
        </CraftPanel>
      );

    case 'metric-strip':
      return (
        <WorldKpiStrip
          metrics={node.metrics.map((m) => ({
            label: m.label,
            value: m.value,
            detail: m.accent === 'signal' ? 'Active' : 'WASM',
            accent: m.accent === 'signal' || m.accent === 'acid',
          }))}
        />
      );

    case 'text':
      return (
        <p
          className={`text-sm leading-relaxed ${
            node.tone === 'mono'
              ? 'font-mono text-xs text-[var(--craft-text)]'
              : node.tone === 'muted'
                ? 'text-xs text-[var(--craft-muted)]'
                : 'text-[var(--craft-text)]'
          }`}
        >
          {node.body}
        </p>
      );

    case 'alert':
      return (
        <CraftAlert tone={node.tone} title={node.title}>
          {node.body}
        </CraftAlert>
      );

    case 'kv-list':
      return (
        <CraftKeyValueList
          items={node.items.map((item) => ({
            label: item.key,
            value: item.value,
            mono: true,
          }))}
        />
      );

    case 'table':
      return (
        <DataTable
          columns={node.columns.map((c) => ({
            key: c.key,
            header: c.label,
            render: (row: Record<string, string | number | boolean>) => (
              <span className="font-mono text-xs">{String(row[c.key] ?? '')}</span>
            ),
          }))}
          rows={node.rows}
          rowKey={(row) => JSON.stringify(row)}
        />
      );

    case 'button':
      return (
        <CraftButton
          variant={node.variant ?? 'primary'}
          size="sm"
          disabled={invokingOpcode !== null}
          onClick={() => onDispatchIntent(node.opcode ?? 101, node.label)}
        >
          {invokingOpcode === (node.opcode ?? 101) ? 'Executing WASM…' : node.label}
        </CraftButton>
      );

    case 'form':
      return (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onDispatchIntent(node.opcode ?? 101, node.submitLabel);
          }}
          className="space-y-3"
        >
          {node.fields.map((f) => (
            <CraftField key={f.name} label={f.label} required={f.required}>
              <CraftInput
                type={f.type === 'select' ? 'text' : f.type}
                placeholder={f.placeholder}
                required={f.required}
                value={formState[f.name] ?? ''}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, [f.name]: e.target.value }))
                }
              />
            </CraftField>
          ))}
          <CraftButton type="submit" variant="primary" size="sm">
            {node.submitLabel}
          </CraftButton>
        </form>
      );
  }
}
