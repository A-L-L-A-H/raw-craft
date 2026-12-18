import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  GitBranch,
  KeyRound,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Webhook,
} from 'lucide-react';
import { craftQueryKeys, craftApi,
  type OidcUserinfoDto, } from '@craft/sdk';
import { CraftAlert, CraftButton, CraftInput, CraftSelect } from '@craft/ui';
import { ForgeLoomWorkbench } from '../forge-loom/ForgeLoomWorkbench';
import { VisualBrainDagEditor } from '../forge-loom/VisualBrainDagEditor';
import { EdgeSyncBridgePanel } from './EdgeSyncBridgePanel';

export { EdgeSyncBridgePanel };

async function computeBrowserPkceS256(verifier: string): Promise<string> {
  const bytes = new TextEncoder().encode(verifier);
  const digest = await window.crypto.subtle.digest('SHA-256', bytes);
  const arr = Array.from(new Uint8Array(digest));
  const b64 = btoa(String.fromCharCode(...arr));
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function randomVerifierHex(): string {
  const buf = new Uint8Array(24);
  window.crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Says, in words, that the brain could not be read.
 *
 * A refusal with a 401 is not a brain that is empty — so the panel says
 * what happened, and what it would take to read it. A person must never
 * read "there is nothing there" when the truth is "you were not allowed
 * to look".
 */
function describeBrainReadError(error: unknown): string {
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : Number.NaN;
  if (status === 401 || status === 403) {
    return 'The Control Plane refused the read (401 Unauthorized). The Brain of this workspace is not readable with the credentials of this session — so the numbers below are unknown, not zero.';
  }
  const message =
    error instanceof Error && error.message.trim()
      ? error.message.trim()
      : 'The Brain could not be read.';
  return `The Brain could not be read: ${message}`;
}

/* ============================================================================
 * 1. CENTRALIZED OIDC CONTROL PLANE PANEL (85 Identity Keep)
 * ==========================================================================*/
export function OidcControlPlanePanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const [handshakeResult, setHandshakeResult] = useState<{
    userinfo: OidcUserinfoDto;
    expiresIn: number;
    tokenPreview: string;
    challengePrefix: string;
  } | null>(null);
  const [handshakeError, setHandshakeError] = useState<string | null>(null);

  const discoveryQuery = useQuery({
    queryKey: craftQueryKeys.controlPlane.oidcDiscovery(),
    queryFn: () => craftApi.getOidcDiscovery(),
  });

  const jwksQuery = useQuery({
    queryKey: craftQueryKeys.controlPlane.oidcJwks(),
    queryFn: () => craftApi.getOidcJwks(),
  });

  const pkceMutation = useMutation({
    mutationFn: async () => {
      setHandshakeError(null);
      const verifier = randomVerifierHex();
      const challenge = await computeBrowserPkceS256(verifier);
      // The client of the interface of the workspace, and the address it
      // is sent back to.
      //
      // They used to be the client of the coding agent and an address
      // that the contract does not name — so the handshake was refused
      // every time, and the button that runs it never worked.
      const redirectUri = 'http://localhost:3000/auth/callback';
      const clientId = 'craft-web-os';
      const authz = await craftApi.oidcAuthorize({
        clientId,
        redirectUri,
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
        scope: 'openid profile craft:role craft:brain:read craft:brain:write craft:otel:write',
      });
      const tokens = await craftApi.oidcExchangeToken({
        code: authz.code,
        clientId,
        redirectUri,
        codeVerifier: verifier,
      });
      const userinfo = await craftApi.oidcUserinfo(tokens.access_token);
      return {
        userinfo,
        expiresIn: tokens.expires_in,
        tokenPreview: `${tokens.access_token.slice(0, 28)}…${tokens.access_token.slice(-12)}`,
        challengePrefix: challenge.slice(0, 18),
      };
    },
    onSuccess: (res) => {
      setHandshakeResult(res);
      onNotify(`OIDC PKCE S256 token minted for ${res.userinfo.name} (${res.userinfo.role}).`);
    },
    onError: (err: Error) => {
      setHandshakeError(err.message);
      onNotify(`OIDC handshake failed: ${err.message}`);
    },
  });

  const discovery = discoveryQuery.data;
  const jwks = jwksQuery.data?.keys ?? [];

  return (
    <section
      data-testid="control-plane-oidc-panel"
      className="space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--craft-border)] pb-4">
        <div className="space-y-1">
          <div className="font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-signal flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
            <span>CENTRALIZED OIDC AUTHORITY · CLOUDFLARE EDGE PARITY</span>
          </div>
          <h2 className="font-display text-xl font-extrabold text-[var(--craft-text)]">
            Single Sign-On, PKCE S256 &amp; JWKS Keyset
          </h2>
          <p className="text-xs text-[var(--craft-muted)] max-w-2xl">
            Shared OIDC Identity Provider issuing signed JWTs across CRAFT Web OS, Desktop/Mobile Tauri, and the Coding Agent TUI.
          </p>
        </div>

        <CraftButton
          variant="primary"
          size="sm"
          disabled={pkceMutation.isPending}
          onClick={() => pkceMutation.mutate()}
        >
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{pkceMutation.isPending ? 'Verifying PKCE…' : 'Run Live PKCE S256 Handshake'}</span>
        </CraftButton>
      </div>

      {/* Discovery & JWKS Blueprint Spec */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] p-4 space-y-3">
          <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-muted)]">
            OpenID Discovery Metadata
          </div>
          {discoveryQuery.isLoading ? (
            <div className="font-mono text-xs text-[var(--craft-muted)]">Loading discovery document…</div>
          ) : discovery ? (
            <dl className="divide-y divide-[var(--craft-hairline)] font-mono text-xs">
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-[var(--craft-muted)]">Issuer</dt>
                <dd className="text-[var(--craft-text)] font-bold text-right break-all">{discovery.issuer}</dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-[var(--craft-muted)]">Authorize</dt>
                <dd className="text-[var(--craft-text)] text-right break-all">{discovery.authorization_endpoint}</dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-[var(--craft-muted)]">Token Exchange</dt>
                <dd className="text-[var(--craft-text)] text-right break-all">{discovery.token_endpoint}</dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-[var(--craft-muted)]">PKCE Methods</dt>
                <dd className="text-signal font-bold">{discovery.code_challenge_methods_supported.join(', ')}</dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-[var(--craft-muted)]">Scopes</dt>
                <dd className="text-[var(--craft-text)] text-right">{discovery.scopes_supported.join(' · ')}</dd>
              </div>
            </dl>
          ) : null}
        </div>

        <div className="lg:col-span-5 border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] p-4 space-y-3">
          <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-muted)]">
            Active Signing Keys (JWKS · {jwks.length})
          </div>
          <div className="space-y-2 font-mono text-xs">
            {jwks.map((k, idx) => (
              <div key={String(k.kid ?? idx)} className="border border-[var(--craft-hairline)] bg-[var(--craft-surface)] p-2.5 space-y-1">
                <div className="font-bold text-signal">kid: {String(k.kid ?? 'craft-edge-1')}</div>
                <div className="text-[11px] text-[var(--craft-muted)]">
                  alg: {String(k.alg ?? 'HS256')} · use: {String(k.use ?? 'sig')} · kty: {String(k.kty ?? 'oct')}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-[var(--craft-hairline)] space-y-1">
            <div className="font-mono text-[10px] font-bold uppercase text-[var(--craft-muted)]">
              Registered First-Party OIDC Clients
            </div>
            <div className="font-mono text-[11px] text-[var(--craft-text)] leading-relaxed">
              craft-web-os · craft-desktop-tauri · craft-mobile-tauri · craft-coding-agent-tui
            </div>
          </div>
        </div>
      </div>

      {/* Live PKCE Result Inspector */}
      {handshakeError && <CraftAlert tone="danger">{handshakeError}</CraftAlert>}

      {handshakeResult && (
        <div
          data-testid="oidc-pkce-result"
          className="border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--craft-hairline)] pb-2">
            <span className="font-mono text-[11px] font-bold uppercase text-[var(--craft-status-pass)] inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>PKCE S256 Verified · Access Token Minted &amp; Userinfo Decoded</span>
            </span>
            <span className="font-mono text-[10.5px] text-[var(--craft-muted)]">
              TTL: {handshakeResult.expiresIn}s · challenge: {handshakeResult.challengePrefix}…
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-xs">
            <div>
              <div className="text-[10px] uppercase text-[var(--craft-muted)]">Subject</div>
              <div className="font-bold text-[var(--craft-text)]">{handshakeResult.userinfo.sub}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-[var(--craft-muted)]">Principal</div>
              <div className="font-bold text-[var(--craft-text)]">
                {handshakeResult.userinfo.name} ({handshakeResult.userinfo.role})
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-[var(--craft-muted)]">Issuer</div>
              <div className="text-[var(--craft-text)] truncate">{handshakeResult.userinfo.iss}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-[var(--craft-muted)]">JWT Preview</div>
              <div className="text-signal truncate">{handshakeResult.tokenPreview}</div>
            </div>
          </div>
        </div>
      )}
      {/* Phase 2 Cloudflare Edge Control Plane Bridge */}
      <EdgeSyncBridgePanel onNotify={onNotify} />
    </section>
  );
}

/* ============================================================================
 * 2. CENTRALIZED HMAC-SHA256 WEBHOOK HUB PANEL (09 Portal Gate)
 * ==========================================================================*/
export function WebhookHubPanel({
  workspaceId,
  onNotify,
}: {
  workspaceId: string;
  onNotify: (msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const [endpointUrl, setEndpointUrl] = useState('https://hooks.craft-ops.example/v1/events');
  const [eventType, setEventType] = useState('brain.task.synced');
  const [lastSecret, setLastSecret] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const endpointsQuery = useQuery({
    queryKey: craftQueryKeys.controlPlane.webhooks(workspaceId),
    queryFn: () => craftApi.listWebhookEndpoints(workspaceId),
  });

  const deliveriesQuery = useQuery({
    // The deliveries are of one workspace, so the list names it.
    queryKey: craftQueryKeys.controlPlane.webhookDeliveries(workspaceId),
    queryFn: () => craftApi.listWebhookDeliveries(workspaceId),
  });

  const registerMutation = useMutation({
    mutationFn: () =>
      craftApi.registerWebhookEndpoint({
        workspaceId,
        url: endpointUrl.trim(),
        events: [eventType, 'work_item.handoff'],
      }),
    onSuccess: (res) => {
      setFormError(null);
      setLastSecret(res.signingSecret);
      // The list is read under the key of the workspace, so the key
      // without a workspace did not reach it — and the endpoint that was
      // just registered was not listed.
      void queryClient.invalidateQueries({
        queryKey: craftQueryKeys.controlPlane.webhooks(workspaceId),
      });
      onNotify(`Registered HTTPS webhook endpoint ${res.endpoint.url}`);
    },
    onError: (err: Error) => {
      setFormError(err.message);
      onNotify(`Webhook blocked: ${err.message}`);
    },
  });

  const dispatchMutation = useMutation({
    mutationFn: () =>
      craftApi.dispatchWebhookEvent({
        workspaceId,
        eventType,
        payload: {
          workspaceId,
          triggeredFrom: 'portal-gate-ui',
          timestamp: new Date().toISOString(),
        },
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({
        queryKey: craftQueryKeys.controlPlane.webhookDeliveries(workspaceId),
      });
      onNotify(`Dispatched HMAC-SHA256 signed event to ${res.deliveries.length} subscriber(s).`);
    },
    onError: (err: Error) => onNotify(`Dispatch failed: ${err.message}`),
  });

  const endpoints = endpointsQuery.data?.endpoints ?? [];
  const deliveries = deliveriesQuery.data?.deliveries ?? [];

  // The list of the subscribers and the list of the deliveries are
  // UNKNOWN when they could not be read — and not empty.
  //
  // The error of the query was never looked at — so a refusal of the
  // control plane was shown as "no subscribers registered yet" and "no
  // deliveries recorded yet". So the panel said a thing about the
  // workspace that it did not know: it said "none" where it should have
  // said "unknown".
  const webhookReadError = endpointsQuery.error ?? deliveriesQuery.error ?? null;
  const webhookUnreadable = webhookReadError !== null;
  const webhookErrorMessage = webhookUnreadable
    ? webhookReadError instanceof Error
      ? webhookReadError.message
      : 'The control plane refused to answer.'
    : null;

  return (
    <section
      data-testid="control-plane-webhook-panel"
      className="space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--craft-border)] pb-4">
        <div className="space-y-1">
          <div className="font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-signal flex items-center gap-1.5">
            <Webhook className="w-3.5 h-3.5" aria-hidden="true" />
            <span>CENTRALIZED WEBHOOK HUB · HMAC-SHA256 + SSRF GUARD</span>
          </div>
          <h2 className="font-display text-xl font-extrabold text-[var(--craft-text)]">
            Signed Outbound &amp; Inbound Event Relays
          </h2>
          <p className="text-xs text-[var(--craft-muted)] max-w-2xl">
            Every outbound webhook is signed with <code className="font-mono">X-Craft-Signature-256</code> and private IP / localhost targets are rejected at registration.
          </p>
        </div>

        <CraftButton
          variant="acid"
          size="sm"
          disabled={dispatchMutation.isPending || endpoints.length === 0}
          onClick={() => dispatchMutation.mutate()}
        >
          <Send className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{dispatchMutation.isPending ? 'Signing…' : 'Dispatch Signed Test Event'}</span>
        </CraftButton>
      </div>

      {/* Register Endpoint Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!endpointUrl.trim()) return;
          registerMutation.mutate();
        }}
        className="border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] p-4 flex flex-col md:flex-row gap-2.5 items-stretch md:items-end"
      >
        <label className="flex-1 space-y-1 block">
          <span className="font-mono text-[10px] font-bold uppercase text-[var(--craft-muted)]">
            HTTPS Subscriber Endpoint (SSRF-Validated)
          </span>
          <CraftInput
            type="url"
            required
            value={endpointUrl}
            onChange={(e) => setEndpointUrl(e.target.value)}
            placeholder="https://hooks.example.com/craft"
            className="text-xs font-mono"
          />
        </label>
        <label className="w-full md:w-52 space-y-1 block">
          <span className="font-mono text-[10px] font-bold uppercase text-[var(--craft-muted)]">
            Event Subscription
          </span>
          <CraftSelect
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
            className="text-xs font-mono"
          >
            <option value="brain.task.synced">brain.task.synced</option>
            <option value="work_item.handoff">work_item.handoff</option>
            <option value="agent.patch.approved">agent.patch.approved</option>
            <option value="deploy.completed">deploy.completed</option>
          </CraftSelect>
        </label>
        <CraftButton type="submit" variant="primary" size="md" disabled={registerMutation.isPending}>
          {registerMutation.isPending ? 'Validating…' : 'Register Endpoint'}
        </CraftButton>
      </form>

      {formError && (
        <div
          data-testid="webhook-ssrf-error"
          className="border-l-2 border-[var(--craft-status-fail)] bg-[var(--craft-status-fail-bg)] px-4 py-2.5 font-mono text-xs text-[var(--craft-status-fail)] flex items-center gap-2"
        >
          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      {lastSecret && (
        <div className="border-l-2 border-signal bg-[var(--craft-surface-alt)] px-4 py-2.5 font-mono text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong className="text-signal">Signing Secret (shown once):</strong> {lastSecret}
          </span>
          <button
            type="button"
            onClick={() => setLastSecret(null)}
            className="text-[var(--craft-muted)] hover:text-[var(--craft-text)] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Registered Endpoints + Signed Delivery Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 border border-[var(--craft-border)]">
          <div className="px-3.5 py-2.5 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-border)] font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-muted)]">
            Registered Subscribers ({webhookUnreadable ? '?' : endpoints.length})
          </div>
          {webhookUnreadable ? (
            <div className="p-4 font-mono text-xs text-signal">
              The list could not be read — so it is unknown, and not empty. {webhookErrorMessage}
            </div>
          ) : endpoints.length === 0 ? (
            <div className="p-4 font-mono text-xs text-[var(--craft-muted)]">
              No HTTPS endpoints registered yet. Register one above to test HMAC-SHA256 signing.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--craft-hairline)]">
              {endpoints.map((ep) => (
                <li key={ep.id} className="p-3 space-y-1 font-mono text-xs">
                  <div className="font-bold text-[var(--craft-text)] break-all">{ep.url}</div>
                  <div className="text-[11px] text-[var(--craft-muted)]">
                    {ep.events.join(' · ')}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-7 border border-[var(--craft-border)] overflow-x-auto">
          <div className="px-3.5 py-2.5 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-border)] font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-muted)]">
            Signed Delivery Ledger ({webhookUnreadable ? '?' : deliveries.length})
          </div>
          <table className="w-full text-left border-collapse font-mono text-xs">
            <thead>
              <tr className="border-b border-[var(--craft-hairline)] text-[10px] uppercase text-[var(--craft-muted)]">
                <th className="px-3 py-2">Event</th>
                <th className="px-3 py-2">Direction</th>
                <th className="px-3 py-2">HTTP</th>
                <th className="px-3 py-2">HMAC-SHA256</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--craft-hairline)]">
              {webhookUnreadable ? (
                <tr>
                  <td colSpan={4} className="px-3 py-5 text-center text-signal">
                    The ledger could not be read — so it is unknown, and not empty.
                  </td>
                </tr>
              ) : deliveries.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-5 text-center text-[var(--craft-muted)]">
                    No webhook deliveries recorded yet.
                  </td>
                </tr>
              ) : (
                deliveries.slice(0, 8).map((del) => (
                  <tr key={del.id}>
                    <td className="px-3 py-2 font-bold text-[var(--craft-text)]">{del.eventType}</td>
                    <td className="px-3 py-2 text-[var(--craft-muted)] uppercase">{del.direction}</td>
                    <td className="px-3 py-2 text-signal tabular-nums">{del.statusCode}</td>
                    <td className="px-3 py-2 font-bold text-[var(--craft-status-pass)]">
                      {del.signatureValid ? 'HMAC-SHA256 VALID' : 'INVALID'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
 * 3. CRAFT FORGE LOOM WORKBENCH (04 Crew District / 19 Observatory)
 * ==========================================================================*/
export function CodingAgentDxPanel({
  workspaceId,
  onNotify,
}: {
  workspaceId: string;
  onNotify: (msg: string) => void;
}) {
  return <ForgeLoomWorkbench workspaceId={workspaceId} onNotify={onNotify} />;
}

/* ============================================================================
 * 4. SYNCED INTERNAL BRAIN TASK DAG PANEL (02 Mission Yard)
 * ==========================================================================*/
export function BrainTaskSyncPanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const queryClient = useQueryClient();
  const [lastSyncMeta, setLastSyncMeta] = useState<{
    checksum: string;
    readyQueue: string[];
    cyclesCount: number;
  } | null>(null);

  const brainPullQuery = useQuery({
    queryKey: craftQueryKeys.controlPlane.brainPull(),
    queryFn: () => craftApi.getBrainSyncPull(),
  });

  const brainStatusQuery = useQuery({
    queryKey: craftQueryKeys.controlPlane.brainStatus(),
    queryFn: () => craftApi.getBrainControlPlaneStatus(),
  });

  const syncMutation = useMutation({
    mutationFn: () => craftApi.syncLocalBrainToControlPlane(),
    onSuccess: (res) => {
      setLastSyncMeta({
        checksum: res.checksum,
        readyQueue: res.readyQueue,
        cyclesCount: res.cycles.length,
      });
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.controlPlane.all });
      onNotify(`Synced ${res.applied} Internal Brain tasks (checksum ${res.checksum.slice(0, 10)}).`);
    },
    onError: (err: Error) => onNotify(`Brain sync failed: ${err.message}`),
  });

  const tasks = brainPullQuery.data?.tasks ?? [];
  const contracts = brainStatusQuery.data?.contracts;

  /**
   * The panel says that it could not read the brain.
   *
   * It used to show an empty state that looked like "there is nothing
   * there" — a count of zero, a dash where the checksum was, and a table
   * that said no task has been synced. But the calls to the brain were
   * refused with a 401, so the panel was not looking at an empty brain —
   * it was looking at a brain it was not allowed to read.
   *
   * So the refusal is said out loud, and the numbers that could not be
   * read are not shown as zeros.
   */
  const brainReadError =
    brainPullQuery.error ?? brainStatusQuery.error ?? null;
  const brainUnreadable = brainReadError !== null;
  const brainErrorMessage = brainUnreadable
    ? describeBrainReadError(brainReadError)
    : null;

  return (
    <section
      data-testid="control-plane-brain-panel"
      className="space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--craft-border)] pb-4">
        <div className="space-y-1">
          <div className="font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-signal flex items-center gap-1.5">
            <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
            <span>INTERNAL BRAIN TASK DAG · HLC SYNC WITH CLOUDFLARE EDGE</span>
          </div>
          <h2 className="font-display text-xl font-extrabold text-[var(--craft-text)]">
            Indexed Engineering Tasks, Contracts Parity &amp; Ready Queue
          </h2>
          <p className="text-xs text-[var(--craft-muted)] max-w-2xl">
            Markdown tasks in <code className="font-mono">/brain/tasks/*</code> compiled into a cycle-checked DAG and synchronized via monotonic Hybrid Logical Clocks (HLC).
          </p>
        </div>

        <CraftButton
          variant="primary"
          size="sm"
          disabled={syncMutation.isPending}
          onClick={() => syncMutation.mutate()}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncMutation.isPending ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{syncMutation.isPending ? 'Syncing Brain…' : 'Sync Brain to Control Plane'}</span>
        </CraftButton>
      </div>

      {/* The panel says that it could not read the brain. */}
      {brainUnreadable && brainErrorMessage ? (
        <CraftAlert tone="warning" title="The Brain could not be read">
          <p>{brainErrorMessage}</p>
          <p className="mt-1.5 text-[var(--craft-muted)]">
            The numbers below are unknown — they are not zero. Sign in to the Control Plane, or
            give this session the scope of the Brain, and re-check.
          </p>
        </CraftAlert>
      ) : null}

      {/* Parity & DAG Meta Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[var(--craft-border)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--craft-hairline)] bg-[var(--craft-surface-alt)] font-mono">
        <div className="p-3.5">
          <div className="text-[10px] uppercase text-[var(--craft-muted)]">Synced Brain Tasks</div>
          <div className="text-xl font-extrabold tabular-nums text-[var(--craft-text)] mt-0.5">
            {brainUnreadable ? '—' : tasks.length}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-[10px] uppercase text-[var(--craft-muted)]">Contract Checksum</div>
          <div className="text-xs font-bold text-signal mt-1.5">
            {brainUnreadable ? 'not readable' : (contracts?.masterChecksum?.slice(0, 14) ?? '—')}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-[10px] uppercase text-[var(--craft-muted)]">Contract Parity</div>
          <div className="text-xs font-bold text-[var(--craft-text)] mt-1.5">
            {brainUnreadable
              ? 'not readable'
              : contracts
                ? `${contracts.totalWorlds} Worlds · ${contracts.workflowsCount} Workflows`
                : '—'}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-[10px] uppercase text-[var(--craft-muted)]">DAG Ready Queue</div>
          <div className="text-xs font-bold text-[var(--craft-status-pass)] mt-1.5 truncate">
            {lastSyncMeta ? `${lastSyncMeta.readyQueue.join(', ') || 'none'} (${lastSyncMeta.cyclesCount} cycles)` : 'Click Sync Brain'}
          </div>
        </div>
      </div>

      {/* Interactive Visual Brain DAG Editor (Direct Markdown CRUD + Cycle Detection) */}
      <VisualBrainDagEditor onNotify={onNotify} />

      {/* Synced SQLite Control Plane Table */}
      <div className="border border-[var(--craft-border)] overflow-x-auto">
        <table className="w-full text-left border-collapse font-mono text-xs">
          <thead>
            <tr className="border-b border-[var(--craft-border)] bg-[var(--craft-surface-alt)] text-[10px] uppercase text-[var(--craft-muted)]">
              <th className="px-3 py-2.5">Task ID</th>
              <th className="px-3 py-2.5">Title</th>
              <th className="px-3 py-2.5">World</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5">HLC / Device</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--craft-hairline)]">
            {brainUnreadable ? (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-[var(--craft-muted)]">
                  The Brain tasks could not be read — so the list is unknown, not empty.
                </td>
              </tr>
            ) : tasks.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-[var(--craft-muted)]">
                  No Brain tasks synced into the Control Plane yet. Click "Sync Brain to Control Plane" above.
                </td>
              </tr>
            ) : (
              tasks.map((t) => (
                <tr key={t.taskId} className="hover:bg-[var(--craft-surface-alt)]/60">
                  <td className="px-3 py-2.5 font-bold text-signal whitespace-nowrap">
                    [{t.priority}] {t.taskId}
                  </td>
                  <td className="px-3 py-2.5 font-sans text-[13px] font-medium text-[var(--craft-text)]">
                    {t.title}
                  </td>
                  <td className="px-3 py-2.5 text-[var(--craft-muted)] whitespace-nowrap">{t.worldSlug}</td>
                  <td className="px-3 py-2.5 font-bold text-[var(--craft-text)] whitespace-nowrap">{t.status}</td>
                  <td className="px-3 py-2.5 text-[10.5px] text-[var(--craft-muted)] whitespace-nowrap">
                    {t.deviceId}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {/* Phase 2 Cloudflare Edge Control Plane Bridge */}
      <EdgeSyncBridgePanel onNotify={onNotify} />
    </section>
  );
}
