import React, { useState } from 'react';
import { ArrowRight, KeyRound, Lock, ShieldCheck, UserPlus, Users } from 'lucide-react';
import {
  CraftAlert,
  CraftButton,
  CraftField,
  CraftInput,
  CraftSelect,
} from '@craft/ui';
import { useSfx } from '@craft/sfx';
import {
  UNIVERSE_WORLDS,
  type AuthUserRecord,
  type WorldSlug,
} from '@craft/kernel';

interface AuthBlockProps {
  demoUsers: AuthUserRecord[];
  onDemoLogin: (userId: string) => Promise<void>;
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (payload: {
    email: string;
    name: string;
    password: string;
    title?: string;
    department?: string;
    homeWorldSlug?: WorldSlug;
  }) => Promise<void>;
  onCancelToApp?: () => void;
}

export function AuthBlock({
  demoUsers,
  onDemoLogin,
  onLogin,
  onRegister,
  onCancelToApp,
}: AuthBlockProps) {
  const sfx = useSfx();
  const [mode, setMode] = useState<'signin' | 'register' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [title, setTitle] = useState('Operations Lead');
  const [homeWorldSlug, setHomeWorldSlug] = useState<WorldSlug>('headquarters');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onLogin(email, password);
      sfx.play('confirm');
    } catch (err) {
      sfx.play('error');
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onRegister({ email, name, password, title, homeWorldSlug });
      sfx.play('confirm');
    } catch (err) {
      sfx.play('error');
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDemoPick = async (userId: string) => {
    setError(null);
    setBusy(true);
    try {
      await onDemoLogin(userId);
      sfx.play('portal');
    } catch (err) {
      sfx.play('error');
      setError(err instanceof Error ? err.message : 'Demo sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[calc(100dvh-3.5rem)] bg-[var(--craft-canvas)] text-[var(--craft-text)] px-4 sm:px-8 py-8 flex items-center justify-center">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-5 bg-ink text-warm border-[2px] border-[var(--craft-border)] p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="font-mono text-xs text-acid">
              CRAFT Operating System · Semi-Production Demo
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight craft-headline-balance">
              One workspace for all 27 company departments.
            </h1>
            <p className="text-sm text-bone/80 leading-relaxed">
              Instead of juggling separate apps for CRM, invoicing, storefront inventory,
              warehousing, engineering, cloud infrastructure, and legal contracts, CRAFT unites
              every department on one shared live database.
            </p>

            <div className="space-y-3 pt-2 border-t border-warm/15 text-sm">
              <div className="flex items-start gap-3">
                <span className="font-mono text-xs font-bold text-signal pt-0.5">01</span>
                <p className="text-bone/85">
                  <strong className="text-warm">27 Plug-and-Play Worlds:</strong> Core,
                  Business, and Frontier modules powered by 54 live SQLite tables.
                </p>
              </div>
              <div className="flex items-start gap-3">
                <span className="font-mono text-xs font-bold text-acid pt-0.5">02</span>
                <p className="text-bone/85">
                  <strong className="text-warm">Instant Demo Sandboxes:</strong> Pick a demo
                  operator below or register your own account to test every workflow.
                </p>
              </div>
              <div className="flex items-start gap-3">
                <span className="font-mono text-xs font-bold text-signal pt-0.5">03</span>
                <p className="text-bone/85">
                  <strong className="text-warm">Zero-Migration ORM:</strong> Every edit,
                  restock, stage advance, and cross-world handoff persists live.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-4 border-t border-warm/15 font-mono text-xs text-steel">
            <span>Polyglot Monorepo · Fastify 5 + Loco.rs + Go</span>
            {onCancelToApp ? (
              <button
                type="button"
                onClick={onCancelToApp}
                className="text-acid hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                Back to App →
              </button>
            ) : null}
          </div>
        </section>

        <section className="lg:col-span-7 bg-[var(--craft-surface)] border-[2px] border-[var(--craft-border)] p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-center gap-1.5 border-b border-[var(--craft-border)]/20 pb-3 flex-wrap">
              {[
                { id: 'signin', label: 'Sign In', icon: Lock },
                { id: 'register', label: 'Create Account', icon: UserPlus },
                { id: 'reset', label: 'Reset Password', icon: KeyRound },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      sfx.play('click');
                      setMode(tab.id as typeof mode);
                      setError(null);
                      setResetSent(false);
                    }}
                    className={`px-3 py-2 text-xs font-mono font-bold inline-flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-ink text-warm border-ink dark:bg-signal dark:text-ink dark:border-signal'
                        : 'bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[var(--craft-border)]/30 hover:border-signal'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {error ? <CraftAlert tone="danger">{error}</CraftAlert> : null}

            {mode === 'signin' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-base flex items-center gap-2">
                    <Users className="w-4 h-4 text-signal" aria-hidden="true" />
                    <span>1-Click Demo Operators</span>
                  </h2>
                  <span className="font-mono text-[11px] text-[var(--craft-muted)]">
                    Instant sandbox session
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {demoUsers.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      disabled={busy}
                      onClick={() => handleDemoPick(u.id)}
                      className="text-left p-3 bg-[var(--craft-surface-alt)] border-[1.5px] border-[var(--craft-border)]/40 hover:border-signal transition-colors cursor-pointer flex flex-col justify-between gap-2 disabled:opacity-50"
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={u.avatarUrl}
                          alt={u.name}
                          className="w-9 h-9 border border-[var(--craft-border)] bg-ink object-contain p-0.5 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-display font-bold text-xs truncate">{u.name}</div>
                          <div className="font-mono text-[10px] text-rust dark:text-acid truncate">
                            {u.role}
                          </div>
                        </div>
                      </div>
                      <div className="text-[11px] text-[var(--craft-muted)] line-clamp-2">
                        {u.title}
                      </div>
                      <div className="font-mono text-[10px] font-bold text-signal inline-flex items-center gap-1">
                        <span>Enter Sandbox</span>
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {mode === 'signin' ? (
              <form
                onSubmit={handleSignIn}
                className="space-y-3.5 pt-3 border-t border-[var(--craft-border)]/20"
              >
                <div className="font-mono text-[11px] text-[var(--craft-muted)]">
                  Or sign in with a custom registered account
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <CraftField label="Email" required>
                    <CraftInput
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                    />
                  </CraftField>
                  <CraftField label="Password" required>
                    <CraftInput
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 6 characters"
                    />
                  </CraftField>
                </div>
                <CraftButton type="submit" variant="primary" disabled={busy}>
                  <span>{busy ? 'Signing in…' : 'Sign In with Email'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </CraftButton>
              </form>
            ) : null}

            {mode === 'register' ? (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <CraftField label="Full Name" required>
                    <CraftInput
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Tan"
                    />
                  </CraftField>
                  <CraftField label="Work Email" required>
                    <CraftInput
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="alex@studio.io"
                    />
                  </CraftField>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <CraftField label="Password (scrypt hashed)" required>
                    <CraftInput
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Choose password"
                    />
                  </CraftField>
                  <CraftField label="Role / Title">
                    <CraftInput
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Operations Lead"
                    />
                  </CraftField>
                </div>
                <CraftField label="Home World">
                  <CraftSelect
                    value={homeWorldSlug}
                    onChange={(e) => setHomeWorldSlug(e.target.value as WorldSlug)}
                    options={UNIVERSE_WORLDS.map((w) => ({
                      value: w.slug,
                      label: `${w.number} · ${w.name} (${w.category})`,
                    }))}
                  />
                </CraftField>
                <CraftButton type="submit" variant="primary" disabled={busy}>
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>{busy ? 'Creating Account…' : 'Create Account & Enter CRAFT'}</span>
                </CraftButton>
              </form>
            ) : null}

            {mode === 'reset' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sfx.play('confirm');
                  setResetSent(true);
                }}
                className="space-y-3.5"
              >
                <p className="text-sm text-[var(--craft-muted)]">
                  Enter your account email to simulate a password recovery dispatch in this demo
                  environment, or switch directly to a 1-Click Demo Operator.
                </p>
                <CraftField label="Account Email" required>
                  <CraftInput
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                  />
                </CraftField>
                {resetSent ? (
                  <CraftAlert tone="success" title="Recovery simulated">
                    Recovery link simulated for <strong>{email}</strong>. You can now sign in or
                    create a fresh demo account.
                  </CraftAlert>
                ) : null}
                <CraftButton type="submit" variant="ink">
                  Send Recovery Link (Demo)
                </CraftButton>
              </form>
            ) : null}
          </div>

          <div className="flex items-center gap-2 text-xs font-mono text-[var(--craft-muted)] pt-3 border-t border-[var(--craft-border)]/20">
            <ShieldCheck className="w-4 h-4 text-signal shrink-0" aria-hidden="true" />
            <span>Salted scrypt hashing · In-memory Bearer session · Local SQLite persistence</span>
          </div>
        </section>
      </div>
    </div>
  );
}
