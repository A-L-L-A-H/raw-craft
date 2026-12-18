import React, { useState } from 'react';
import { ArrowRight, CheckCheck, RefreshCw } from 'lucide-react';
import {
  CONTINENTS,
  getWorldsByContinent,
} from '@craft/kernel';
import { getSubWorldsForParent } from '@craft/kernel';
import type { HealthStatus, MetaInfo, NotificationRecord, WorkItemRecord } from '@craft/kernel';
import {
  AgentAvatarGlyph,
  CraftButton,
  CraftDialog,
  CraftDrawer,
  StatusIndicator,
} from '@craft/ui';

interface QuickCreateDialogProps {
  open: boolean;
  workspaceId: string;
  defaultDestination: string;
  onClose: () => void;
  onCreate: (payload: {
    workspaceId: string;
    destinationSlug: string;
    title: string;
    kind: WorkItemRecord['kind'];
    priority: WorkItemRecord['priority'];
    assignee: string;
  }) => Promise<void>;
}

export function QuickCreateDialog({
  open,
  workspaceId,
  defaultDestination,
  onClose,
  onCreate,
}: QuickCreateDialogProps) {
  const [title, setTitle] = useState('');
  const [destinationSlug, setDestinationSlug] = useState<string>(defaultDestination);
  const [kind, setKind] = useState<WorkItemRecord['kind']>('task');
  const [priority, setPriority] = useState<WorkItemRecord['priority']>('normal');
  const [assignee, setAssignee] = useState('Mina K.');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Enter a clear title before dispatching.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onCreate({
        workspaceId,
        destinationSlug,
        title: title.trim(),
        kind,
        priority,
        assignee: assignee.trim() || 'Studio Crew',
      });
      setTitle('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save work item.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CraftDialog
      open={open}
      onClose={onClose}
      title="Quick Create (99 Worlds)"
      subtitle="Dispatch an operational item to any Primary (01–27) or Expansion (28–99) World in SQLite"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="qc-title" className="block text-xs font-mono font-semibold text-ink">
            Title
          </label>
          <input
            id="qc-title"
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g. Reconcile Billing Mint invoice batch with General Ledger"
            className="w-full px-3 py-2 bg-warm text-ink border-[1.5px] border-ink text-sm"
          />
          {error ? <p className="text-xs font-semibold text-rust">{error}</p> : null}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="qc-dest" className="block text-xs font-mono font-semibold text-ink">
              Target World (01–99)
            </label>
            <select
              id="qc-dest"
              value={destinationSlug}
              onChange={(e) => setDestinationSlug(e.target.value)}
              className="w-full px-3 py-2 bg-warm text-ink border-[1.5px] border-ink text-sm"
            >
              {CONTINENTS.map((continent) => (
                <optgroup
                  key={continent.id}
                  label={`Continent ${continent.roman} — ${continent.name}`}
                >
                  {getWorldsByContinent(continent.id).flatMap((w) => [
                    <option key={w.slug} value={w.slug}>
                      {w.number} {w.name} ({w.category})
                    </option>,
                    ...getSubWorldsForParent(w.slug).map((sub) => (
                      <option key={sub.slug} value={sub.slug}>
                        &nbsp;&nbsp;↳ {sub.number} {sub.name}
                      </option>
                    )),
                  ])}
                </optgroup>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="qc-kind" className="block text-xs font-mono font-semibold text-ink">
              Item Type
            </label>
            <select
              id="qc-kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as WorkItemRecord['kind'])}
              className="w-full px-3 py-2 bg-warm text-ink border-[1.5px] border-ink text-sm"
            >
              <option value="task">Task</option>
              <option value="issue">Issue</option>
              <option value="agent-run">Agent Run</option>
              <option value="note">Archive Note</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="qc-priority" className="block text-xs font-mono font-semibold text-ink">
              Priority
            </label>
            <select
              id="qc-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as WorkItemRecord['priority'])}
              className="w-full px-3 py-2 bg-warm text-ink border-[1.5px] border-ink text-sm"
            >
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="qc-assignee" className="block text-xs font-mono font-semibold text-ink">
              Owner / Agent
            </label>
            <input
              id="qc-assignee"
              type="text"
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              className="w-full px-3 py-2 bg-warm text-ink border-[1.5px] border-ink text-sm"
            />
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-ink/15">
          <CraftButton variant="paper" onClick={onClose}>
            Cancel
          </CraftButton>
          <CraftButton type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Saving…' : 'Create Item'}
          </CraftButton>
        </div>
      </form>
    </CraftDialog>
  );
}

interface InboxDrawerProps {
  open: boolean;
  notifications: NotificationRecord[];
  onClose: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onJumpToDestination: (slug: string) => void;
}

export function InboxDrawer({
  open,
  notifications,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onJumpToDestination,
}: InboxDrawerProps) {
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <CraftDrawer
      open={open}
      onClose={onClose}
      title="Inbox & Approvals"
      subtitle={`${unreadCount} unread across CRAFT districts`}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-ink/15">
          <div className="flex items-center gap-2">
            <AgentAvatarGlyph
              variant="crt-bot"
              className="w-6 h-6 bg-ink border border-ink object-contain"
            />
            <span className="font-mono text-xs text-charcoal/75">
              Live SQLite notifications
            </span>
          </div>
          {unreadCount > 0 ? (
            <CraftButton variant="paper" size="sm" onClick={onMarkAllRead}>
              <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mark All Read</span>
            </CraftButton>
          ) : null}
        </div>

        {notifications.length === 0 ? (
          <p className="text-sm text-charcoal/70 py-6 text-center">
            No notifications in this workspace.
          </p>
        ) : (
          <div className="space-y-3">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`p-3.5 border-[1.5px] border-ink space-y-2 ${
                  n.isRead ? 'bg-bone opacity-75' : 'bg-warm craft-ink-shadow-sm'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-display font-bold text-sm text-ink">{n.title}</div>
                  <span className="font-mono text-[11px] text-rust shrink-0">
                    {n.isRead ? 'Read' : 'Unread'}
                  </span>
                </div>
                <p className="text-xs text-charcoal/85 leading-relaxed">{n.body}</p>
                <div className="pt-1 flex items-center justify-between gap-2 text-xs font-mono">
                  <button
                    type="button"
                    onClick={() => {
                      if (!n.isRead) onMarkRead(n.id);
                      onClose();
                      onJumpToDestination(n.destinationSlug);
                    }}
                    className="inline-flex items-center gap-1 text-ink font-semibold hover:text-signal cursor-pointer"
                  >
                    <span>Open {n.destinationSlug}</span>
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </button>
                  {!n.isRead ? (
                    <button
                      type="button"
                      onClick={() => onMarkRead(n.id)}
                      className="text-steel hover:text-ink cursor-pointer"
                    >
                      Acknowledge
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </CraftDrawer>
  );
}

interface SystemProfileDrawerProps {
  open: boolean;
  health?: HealthStatus;
  meta?: MetaInfo;
  /**
   * How many work items the workspace really holds.
   *
   * The list of the work items is bounded — so the panel that shows it
   * was holding a page and calling it the whole. The server counts the
   * whole, and this is that count.
   */
  workItemsTotal?: number;
  /**
   * How many work items the reader is holding — said beside the total,
   * so a person knows the panel is not showing all of them.
   */
  workItemsShown?: number;
  isError: boolean;
  isFetching: boolean;
  onRefresh: () => void;
  onClose: () => void;
  onOpenPortalGate: () => void;
}

export function SystemProfileDrawer({
  open,
  health,
  meta,
  workItemsTotal,
  workItemsShown,
  isError,
  isFetching,
  onRefresh,
  onClose,
  onOpenPortalGate,
}: SystemProfileDrawerProps) {
  /**
   * The number of the work items of the workspace — and how many of them
   * the reader is holding.
   *
   * The drawer used to show one number and call it the whole.
   */
  const workItemTotal = workItemsTotal ?? meta?.workItemsCount;
  const workItemCountText =
    typeof workItemTotal === 'number' && Number.isFinite(workItemTotal)
      ? typeof workItemsShown === 'number' && workItemsShown < workItemTotal
        ? `${workItemTotal} total · showing first ${workItemsShown}`
        : `${workItemTotal} total`
      : '—';
  return (
    <CraftDrawer
      open={open}
      onClose={onClose}
      title="Operator Profile & System"
      subtitle="Live backend connectivity and CRAFT runtime metadata"
    >
      <div className="space-y-6">
        {/* Operator Block */}
        <section className="p-4 bg-warm border-[1.5px] border-ink craft-ink-shadow-sm space-y-1">
          <div className="font-mono text-xs text-rust">Active Operator</div>
          <div className="font-display text-lg font-extrabold text-ink">
            Studio Lead · CRAFT Core
          </div>
          <p className="text-xs text-charcoal/75">
            One workspace. Humans and agents. One delivery system.
          </p>
        </section>

        {/* Live Backend Health */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-ink">
              Live Backend Health (/api/health)
            </h3>
            <CraftButton variant="paper" size="sm" onClick={onRefresh} disabled={isFetching}>
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Re-check</span>
            </CraftButton>
          </div>

          <div className="p-4 bg-ink text-warm border-[1.5px] border-ink space-y-3 font-mono text-xs">
            <StatusIndicator
              surface="dark"
              status={isError ? 'error' : health?.status === 'ok' ? 'healthy' : 'warning'}
              label={
                isError
                  ? 'Backend unreachable'
                  : health?.status === 'ok'
                  ? 'API Healthy · SQLite Connected'
                  : 'Checking backend…'
              }
            />

            {health ? (
              <dl className="grid grid-cols-2 gap-y-2 gap-x-3 pt-2 border-t border-warm/15 text-[11px]">
                <dt className="text-steel">Service</dt>
                <dd className="text-right">{health.service}</dd>
                <dt className="text-steel">Database (ORM)</dt>
                <dd className="text-right tabular-nums">
                  {health.database.engine} · {health.database.modelsSynced} models · {health.database.addonsLoaded} add-ons
                </dd>
                <dt className="text-steel">Active Runtime</dt>
                <dd className="text-right">{health.runtime.activeServer}</dd>
                <dt className="text-steel">Rust Scaffold</dt>
                <dd className="text-right text-acid">{health.runtime.rustScaffoldPath}</dd>
                <dt className="text-steel">Uptime</dt>
                <dd className="text-right">{health.runtime.uptimeSeconds}s</dd>
              </dl>
            ) : null}
          </div>
        </section>

        {/* Live Meta */}
        {meta ? (
          <section className="space-y-2">
            <h3 className="font-display font-bold text-sm text-ink">
              System Meta (/api/meta)
            </h3>
            <dl className="border-[1.5px] border-ink bg-warm divide-y divide-ink/12 text-xs">
              <div className="px-3 py-2 flex justify-between gap-2">
                <dt className="text-charcoal/75">Version</dt>
                <dd className="font-mono font-semibold">{meta.version}</dd>
              </div>
              <div className="px-3 py-2 flex justify-between gap-2">
                <dt className="text-charcoal/75">Universe Topology</dt>
                <dd className="font-mono font-semibold text-rust">
                  {meta.continentsCount} Continents · 99 Bellum (27+72) · {meta.nexusCapabilitiesCount} Nexus
                </dd>
              </div>
              <div className="px-3 py-2 flex justify-between gap-2">
                <dt className="text-charcoal/75">Architecture</dt>
                <dd className="font-mono text-right">{meta.architecture}</dd>
              </div>
              <div className="px-3 py-2 flex justify-between gap-2">
                <dt className="text-charcoal/75">Desktop Target</dt>
                <dd className="font-mono">{meta.desktopReady}</dd>
              </div>
              <div className="px-3 py-2 flex justify-between gap-2">
                <dt className="text-charcoal/75">Stored Work Items</dt>
                <dd className="font-mono font-semibold">{workItemCountText}</dd>
              </div>
            </dl>
          </section>
        ) : null}

        <div className="pt-2">
          <CraftButton
            variant="primary"
            className="w-full"
            onClick={() => {
              onClose();
              onOpenPortalGate();
            }}
          >
            <span>Open Portal Gate Settings</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </CraftButton>
        </div>
      </div>
    </CraftDrawer>
  );
}
