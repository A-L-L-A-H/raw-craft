import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, KeyRound, LogOut, Shield, UserCheck } from 'lucide-react';
import { CraftButton, SegmentedTabs } from '@craft/ui';
import { useSfx } from '@craft/sfx';
import type { AuthSessionSummary, AuthUserRecord, NexusEventRecord, WorkItemRecord } from '@craft/kernel';
import { getWorldBySlug, UNIVERSE_WORLDS, type WorldSlug } from '../../../src/app/world/universeRegistry';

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
    try {
      await onSaveProfile({ name, title, department, homeWorldSlug, bio, avatarUrl });
      sfx.play('confirm');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-[calc(100dvh-3.5rem)] bg-[var(--craft-canvas)] text-[var(--craft-text)] px-4 sm:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Profile Hero Card */}
        <section className="bg-[var(--craft-surface)] border-[2px] border-[var(--craft-border)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <img
              src={user.avatarUrl}
              alt={user.name}
              className="w-16 h-16 border-[2px] border-[var(--craft-border)] bg-[#17191E] object-contain p-1 shrink-0"
            />
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap font-mono text-xs text-[var(--craft-muted)]">
                <span className="font-bold text-[#C94D2B] dark:text-[#D9F04A]">{user.role}</span>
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
          <form
            onSubmit={handleSave}
            className="bg-[var(--craft-surface)] border-[1.5px] border-[var(--craft-border)] p-6 space-y-5"
          >
            <div className="space-y-2">
              <div className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--craft-muted)]">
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
                          ? 'bg-[#D9F04A] text-[#17191E] border-[#17191E]'
                          : 'bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[var(--craft-border)]/40 hover:border-[#FF6A24]'
                      }`}
                    >
                      <img
                        src={opt.path}
                        alt={opt.label}
                        className="w-8 h-8 bg-[#17191E] object-contain p-0.5"
                      />
                      <span className="font-mono text-xs font-semibold">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="font-mono text-xs font-semibold">Display Name</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)]/50 focus:outline-none focus:border-[#FF6A24]"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-xs font-semibold">Role Title</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)]/50 focus:outline-none focus:border-[#FF6A24]"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-xs font-semibold">Department / Continent</span>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)]/50 focus:outline-none focus:border-[#FF6A24]"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-xs font-semibold">Home World</span>
                <select
                  value={homeWorldSlug}
                  onChange={(e) => setHomeWorldSlug(e.target.value as WorldSlug)}
                  className="w-full px-3 py-2 text-sm bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)]/50 focus:outline-none focus:border-[#FF6A24]"
                >
                  {UNIVERSE_WORLDS.map((w) => (
                    <option key={w.slug} value={w.slug}>
                      {w.number} · {w.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="font-mono text-xs font-semibold">Operator Bio</span>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)]/50 focus:outline-none focus:border-[#FF6A24]"
              />
            </label>

            <div className="flex items-center justify-end">
              <CraftButton type="submit" variant="primary" disabled={saving}>
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>{saving ? 'Saving to SQLite…' : 'Save Profile'}</span>
              </CraftButton>
            </div>
          </form>
        ) : null}

        {tab === 'security' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="bg-[var(--craft-surface)] border-[1.5px] border-[var(--craft-border)] p-5 space-y-3">
              <h2 className="font-display font-bold text-base flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#FF6A24]" aria-hidden="true" />
                <span>Active SQLite Sessions</span>
              </h2>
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
                      <span className="font-mono text-xs font-bold text-[#C94D2B] dark:text-[#D9F04A]">
                        Current
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-[var(--craft-surface)] border-[1.5px] border-[var(--craft-border)] p-5 space-y-3">
              <h2 className="font-display font-bold text-base flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#FF6A24]" aria-hidden="true" />
                <span>Quick-Switch Demo Operator</span>
              </h2>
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
                          className="w-9 h-9 bg-[#17191E] object-contain p-0.5 shrink-0"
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
            </section>
          </div>
        ) : null}

        {tab === 'activity' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="bg-[var(--craft-surface)] border-[1.5px] border-[var(--craft-border)] p-5 space-y-3">
              <h2 className="font-display font-bold text-base">Assigned Work Items</h2>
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
                            className="font-mono text-xs text-[#FF6A24] hover:underline shrink-0 cursor-pointer"
                          >
                            Open →
                          </button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="bg-[var(--craft-surface)] border-[1.5px] border-[var(--craft-border)] p-5 space-y-3">
              <h2 className="font-display font-bold text-base">Recent Workspace Pulses</h2>
              <ul className="divide-y divide-[var(--craft-border)]/15">
                {nexusEvents.slice(0, 6).map((ev) => (
                  <li key={ev.id} className="py-2.5 space-y-0.5">
                    <div className="font-mono text-[11px] font-bold text-[#C94D2B] dark:text-[#D9F04A]">
                      WF-{ev.workflowCode} · {ev.fromWorldSlug} → {ev.toWorldSlug}
                    </div>
                    <p className="text-sm">{ev.summary}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        ) : null}
      </div>
    </main>
  );
}
