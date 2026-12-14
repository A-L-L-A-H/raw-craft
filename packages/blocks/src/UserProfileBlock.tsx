import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, KeyRound, LogOut, Shield, UserCheck } from 'lucide-react';
import {
  CraftButton,
  CraftField,
  CraftInput,
  CraftPanel,
  CraftSelect,
  CraftTextarea,
  SegmentedTabs,
} from '@craft/ui';
import { useSfx } from '@craft/sfx';
import {
  getWorldBySlug,
  UNIVERSE_WORLDS,
  type AuthSessionSummary,
  type AuthUserRecord,
  type NexusEventRecord,
  type WorkItemRecord,
  type WorldSlug,
} from '@craft/kernel';

const AVATAR_OPTIONS = [
  { label: 'Rocksoul', path: '/assets/illustrations/characters/rocksoul.svg' },
  { label: 'Rocks Mascot', path: '/assets/illustrations/characters/rocks-mascot.svg' },
  { label: 'Craft Bot', path: '/assets/illustrations/characters/craft-bot.svg' },
  { label: 'Craft Cat', path: '/assets/illustrations/characters/craft-cat.svg' },
  { label: 'Muthenroshi', path: '/assets/illustrations/characters/muthenroshi.svg' },
];

interface UserProfileBlockProps {
  user: AuthUserRecord;
  sessions: AuthSessionSummary[];
  demoUsers: AuthUserRecord[];
  workItems: WorkItemRecord[];
  nexusEvents: NexusEventRecord[];
  onSaveProfile: (patch: {
    name: string;
    title: string;
    department: string;
    homeWorldSlug: WorldSlug;
    bio: string;
    avatarUrl: string;
  }) => Promise<void>;
  onSwitchDemoUser: (userId: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onNavigateWorld: (slug: WorldSlug) => void;
}

export function UserProfileBlock({
  user,
  sessions,
  demoUsers,
  workItems,
  nexusEvents,
  onSaveProfile,
  onSwitchDemoUser,
  onSignOut,
  onNavigateWorld,
}: UserProfileBlockProps) {
  const sfx = useSfx();
  const [tab, setTab] = useState<'account' | 'security' | 'activity'>('account');
  const [name, setName] = useState(user.name);
  const [title, setTitle] = useState(user.title);
  const [department, setDepartment] = useState(user.department);
  const [homeWorldSlug, setHomeWorldSlug] = useState<WorldSlug>(user.homeWorldSlug);
  const [bio, setBio] = useState(user.bio);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl);
  /** What went wrong when the profile could not be saved. */
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(user.name);
    setTitle(user.title);
    setDepartment(user.department);
    setHomeWorldSlug(user.homeWorldSlug);
    setBio(user.bio);
    setAvatarUrl(user.avatarUrl);
  }, [user]);

  const homeWorld = getWorldBySlug(user.homeWorldSlug);
  const firstName = user.name.split(' ')[0]?.toLowerCase() ?? '';
  const assignedItems = workItems.filter((item) =>
    item.assignee.toLowerCase().includes(firstName)
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSaveProfile({ name, title, department, homeWorldSlug, bio, avatarUrl });
      sfx.play('confirm');
    } catch (err) {
      // The profile was not saved, so the form says so.
      //
      // It used to swallow the failure, so the operator believed their new
      // title was saved when the server had refused it.
      setError(err instanceof Error ? err.message : 'The profile could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-[calc(100dvh-3.5rem)] bg-[var(--craft-canvas)] text-[var(--craft-text)] px-4 sm:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <section className="bg-[var(--craft-surface)] border-[2px] border-[var(--craft-border)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <img
              src={user.avatarUrl}
              alt={user.name}
              className="w-16 h-16 border-[2px] border-[var(--craft-border)] bg-ink object-contain p-1 shrink-0"
            />
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap font-mono text-xs text-[var(--craft-muted)]">
                <span className="font-bold text-rust dark:text-acid">{user.role}</span>
                <span aria-hidden="true">·</span>
                <span>{user.email}</span>
                {user.isDemoAccount ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Demo Operator</span>
                  </>
                ) : null}
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
                {user.name}
              </h1>
              <p className="text-sm text-[var(--craft-muted)]">
                {user.title} · {user.department}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            {homeWorld ? (
              <CraftButton
                variant="acid"
                size="sm"
                onClick={() => {
                  sfx.play('portal');
                  onNavigateWorld(homeWorld.slug);
                }}
              >
                <span>Open {homeWorld.name}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </CraftButton>
            ) : null}
            <CraftButton
              variant="paper"
              size="sm"
              onClick={() => {
                sfx.play('switch');
                void onSignOut();
              }}
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </CraftButton>
          </div>
        </section>

        <SegmentedTabs
          ariaLabel="User Profile Sections"
          activeId={tab}
          onChange={(id) => {
            sfx.play('click');
            setTab(id as typeof tab);
          }}
          items={[
            { id: 'account', label: 'Account Details' },
            { id: 'security', label: 'Sessions & Switcher', count: sessions.length },
            { id: 'activity', label: 'Assigned Work', count: assignedItems.length },
          ]}
        />

        {tab === 'account' ? (
          <CraftPanel>
            <form onSubmit={handleSave} className="space-y-5">
              <div className="space-y-2">
                <div className="font-mono text-xs font-semibold text-[var(--craft-muted)]">
                  Operator Avatar
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {AVATAR_OPTIONS.map((opt) => {
                    const selected = avatarUrl === opt.path;
                    return (
                      <button
                        key={opt.path}
                        type="button"
                        onClick={() => {
                          sfx.play('click');
                          setAvatarUrl(opt.path);
                        }}
                        className={`p-2 border-[1.5px] flex items-center gap-2 cursor-pointer transition-colors ${
                          selected
                            ? 'bg-acid text-ink border-ink'
                            : 'bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[var(--craft-border)]/40 hover:border-signal'
                        }`}
                      >
                        <img
                          src={opt.path}
                          alt={opt.label}
                          className="w-8 h-8 bg-ink object-contain p-0.5"
                        />
                        <span className="font-mono text-xs font-semibold">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <CraftField label="Display Name" required>
                  <CraftInput
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </CraftField>
                <CraftField label="Role Title">
                  <CraftInput
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </CraftField>
                <CraftField label="Department / Continent">
                  <CraftInput
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                  />
                </CraftField>
                <CraftField label="Home World">
                  <CraftSelect
                    value={homeWorldSlug}
                    onChange={(e) => setHomeWorldSlug(e.target.value as WorldSlug)}
                    options={UNIVERSE_WORLDS.map((w) => ({
                      value: w.slug,
                      label: `${w.number} · ${w.name}`,
                    }))}
                  />
                </CraftField>
              </div>

              <CraftField label="Operator Bio">
                <CraftTextarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                />
              </CraftField>

              <div className="flex items-center justify-end gap-3">
                {error ? (
                  <span role="alert" className="text-xs text-[var(--craft-status-fail)]">
                    {error}
                  </span>
                ) : null}
                <CraftButton type="submit" variant="primary" disabled={saving}>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>{saving ? 'Saving to SQLite…' : 'Save Profile'}</span>
                </CraftButton>
              </div>
            </form>
          </CraftPanel>
        ) : null}

        {tab === 'security' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <CraftPanel
              title="Active SQLite Sessions"
              headerAction={<Shield className="w-4 h-4 text-signal" aria-hidden="true" />}
            >
              <div className="divide-y divide-[var(--craft-border)]/15">
                {sessions.map((s) => (
                  <div key={s.tokenPrefix} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold">{s.deviceLabel}</div>
                      <div className="font-mono text-xs text-[var(--craft-muted)]">
                        Token {s.tokenPrefix} · {new Date(s.createdAt).toLocaleTimeString()}
                      </div>
                    </div>
                    {s.current ? (
                      <span className="font-mono text-xs font-bold text-rust dark:text-acid">
                        Current
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            </CraftPanel>

            <CraftPanel
              title="Quick-Switch Demo Operator"
              headerAction={<UserCheck className="w-4 h-4 text-signal" aria-hidden="true" />}
            >
              <div className="space-y-2">
                {demoUsers.map((du) => {
                  const isMe = du.id === user.id;
                  return (
                    <div
                      key={du.id}
                      className="p-3 bg-[var(--craft-surface-alt)] border border-[var(--craft-border)]/30 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={du.avatarUrl}
                          alt={du.name}
                          className="w-9 h-9 bg-ink object-contain p-0.5 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold truncate">{du.name}</div>
                          <div className="font-mono text-xs text-[var(--craft-muted)] truncate">
                            {du.role} · {du.email}
                          </div>
                        </div>
                      </div>
                      <CraftButton
                        size="sm"
                        variant={isMe ? 'paper' : 'acid'}
                        disabled={isMe}
                        onClick={() => {
                          sfx.play('portal');
                          void onSwitchDemoUser(du.id);
                        }}
                      >
                        <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isMe ? 'Active' : 'Switch'}</span>
                      </CraftButton>
                    </div>
                  );
                })}
              </div>
            </CraftPanel>
          </div>
        ) : null}

        {tab === 'activity' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <CraftPanel title="Assigned Work Items">
              {assignedItems.length === 0 ? (
                <p className="text-sm text-[var(--craft-muted)]">
                  No work items currently assigned to {user.name}.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--craft-border)]/15">
                  {assignedItems.map((it) => {
                    const w = getWorldBySlug(it.destinationSlug);
                    return (
                      <li key={it.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold truncate">{it.title}</div>
                          <div className="font-mono text-xs text-[var(--craft-muted)]">
                            {w ? `${w.number} ${w.name}` : it.destinationSlug} · {it.status}
                          </div>
                        </div>
                        {w ? (
                          <button
                            type="button"
                            onClick={() => onNavigateWorld(w.slug)}
                            className="font-mono text-xs text-signal hover:underline shrink-0 cursor-pointer"
                          >
                            Open →
                          </button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CraftPanel>

            <CraftPanel title="Recent Workspace Pulses">
              <ul className="divide-y divide-[var(--craft-border)]/15">
                {nexusEvents.slice(0, 6).map((ev) => (
                  <li key={ev.id} className="py-2.5 space-y-0.5">
                    <div className="font-mono text-[11px] font-bold text-rust dark:text-acid">
                      WF-{ev.workflowCode} · {ev.fromWorldSlug} → {ev.toWorldSlug}
                    </div>
                    <p className="text-sm">{ev.summary}</p>
                  </li>
                ))}
              </ul>
            </CraftPanel>
          </div>
        ) : null}
      </div>
    </main>
  );
}
