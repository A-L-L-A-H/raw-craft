import React, { useState } from 'react';
import { ArrowRight, KeyRound, Lock, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { CraftButton } from '@craft/ui';
import { useSfx } from '@craft/sfx';
import type { AuthUserRecord } from '@craft/kernel';
import { UNIVERSE_WORLDS, type WorldSlug } from '../../../src/app/world/universeRegistry';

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
        {/* Left Value Proposition & Visual Clarity Panel */}
        <section className="lg:col-span-5 bg-[#17191E] text-[#FAF8F2] border-[2px] border-[#17191E] dark:border-[#343A48] p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="font-mono text-xs uppercase tracking-wider text-[#D9F04A]">
              CRAFT Operating System · Semi-Production Demo
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight craft-headline-balance">
              One workspace for all 27 company departments.
            </h1>
            <p className="text-sm text-[#F1EEE6]/80 leading-relaxed">
              Instead of juggling separate apps for CRM, invoicing, storefront inventory,
              warehousing, engineering, cloud infrastructure, and legal contracts, CRAFT unites
              every department on one shared live database.
            </p>

            <div className="space-y-3 pt-2 border-t border-[#FAF8F2]/15 text-sm">
              <div className="flex items-start gap-3">
                <span className="font-mono text-xs font-bold text-[#FF6A24] pt-0.5">01</span>
                <p className="text-[#F1EEE6]/85">
                  <strong className="text-[#FAF8F2]">27 Plug-and-Play Worlds:</strong> Core,
                  Business, and Frontier modules powered by 54 live SQLite tables.
                </p>
              </div>
              <div className="flex items-start gap-3">
                <span className="font-mono text-xs font-bold text-[#D9F04A] pt-0.5">02</span>
                <p className="text-[#F1EEE6]/85">
                  <strong className="text-[#FAF8F2]">Instant Demo Sandboxes:</strong> Pick a demo
                  operator below or register your own account to test every workflow.
                </p>
              </div>
              <div className="flex items-start gap-3">
                <span className="font-mono text-xs font-bold text-[#FF6A24] pt-0.5">03</span>
                <p className="text-[#F1EEE6]/85">
                  <strong className="text-[#FAF8F2]">Zero-Migration ORM:</strong> Every edit,
                  restock, stage advance, and cross-world handoff persists live.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#FAF8F2]/15 font-mono text-xs text-[#A1A7B5]">
            <span>Polyglot Monorepo · Express + Loco.rs</span>
            {onCancelToApp ? (
              <button
                type="button"
                onClick={onCancelToApp}
                className="text-[#D9F04A] hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                Back to App →
              </button>
            ) : null}
          </div>
        </section>

        {/* Right Auth & 1-Click Demo Operator Card */}
        <section className="lg:col-span-7 bg-[var(--craft-surface)] border-[2px] border-[var(--craft-border)] p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            {/* Mode Switcher */}
            <div className="flex items-center gap-1.5 border-b border-[var(--craft-border)]/20 pb-3">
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
                    className={`px-3 py-1.5 text-xs font-mono font-bold inline-flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#17191E] text-[#FAF8F2] border-[#17191E] dark:bg-[#FF6A24] dark:text-[#17191E] dark:border-[#FF6A24]'
                        : 'bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[var(--craft-border)]/30 hover:border-[#FF6A24]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {error ? (
              <div
                role="alert"
                className="px-3.5 py-2.5 bg-[#C94D2B]/15 border border-[#C94D2B] text-xs font-medium text-[#C94D2B] dark:text-[#ff9c82]"
              >
                {error}
              </div>
            ) : null}

            {/* 1-Click Demo Operator Personas (Always visible in Sign In mode for effortless testing!) */}
            {mode === 'signin' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-base flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#FF6A24]" aria-hidden="true" />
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
                      className="text-left p-3 bg-[var(--craft-surface-alt)] border-[1.5px] border-[var(--craft-border)]/40 hover:border-[#FF6A24] transition-colors cursor-pointer flex flex-col justify-between gap-2 disabled:opacity-50"
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={u.avatarUrl}
                          alt={u.name}
                          className="w-9 h-9 border border-[var(--craft-border)] bg-[#17191E] object-contain p-0.5 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-display font-bold text-xs truncate">{u.name}</div>
                          <div className="font-mono text-[10px] text-[#C94D2B] dark:text-[#D9F04A] truncate">
                            {u.role}
                          </div>
                        </div>
                      </div>
                      <div className="text-[11px] text-[var(--craft-muted)] line-clamp-2">
                        {u.title}
                      </div>
                      <div className="font-mono text-[10px] font-bold text-[#FF6A24] inline-flex items-center gap-1">
                        <span>Enter Sandbox</span>
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Email / Password Sign-In Form */}
            {mode === 'signin' ? (
              <form onSubmit={handleSignIn} className="space-y-3.5 pt-3 border-t border-[var(--craft-border)]/20">
                <div className="font-mono text-[11px] text-[var(--craft-muted)]">
                  Or sign in with a custom registered account
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-mono text-xs font-semibold">Email</span>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="w-full px-3 py-2 text-sm bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)]/50 focus:outline-none focus:border-[#FF6A24]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-mono text-xs font-semibold">Password</span>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full px-3 py-2 text-sm bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)]/50 focus:outline-none focus:border-[#FF6A24]"
                    />
                  </label>
                </div>
                <CraftButton type="submit" variant="primary" disabled={busy}>
                  <span>{busy ? 'Signing in…' : 'Sign In with Email'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </CraftButton>
              </form>
            ) : null}

            {/* Create Account Form */}
            {mode === 'register' ? (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-mono text-xs font-semibold">Full Name *</span>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Tan"
                      className="w-full px-3 py-2 text-sm bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)]/50 focus:outline-none focus:border-[#FF6A24]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-mono text-xs font-semibold">Work Email *</span>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="alex@studio.io"
                      className="w-full px-3 py-2 text-sm bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)]/50 focus:outline-none focus:border-[#FF6A24]"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-mono text-xs font-semibold">Password (scrypt hashed) *</span>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Choose password"
                      className="w-full px-3 py-2 text-sm bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)]/50 focus:outline-none focus:border-[#FF6A24]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-mono text-xs font-semibold">Role / Title</span>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Operations Lead"
                      className="w-full px-3 py-2 text-sm bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)]/50 focus:outline-none focus:border-[#FF6A24]"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="font-mono text-xs font-semibold">Home World</span>
                  <select
                    value={homeWorldSlug}
                    onChange={(e) => setHomeWorldSlug(e.target.value as WorldSlug)}
                    className="w-full px-3 py-2 text-sm bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)]/50 focus:outline-none focus:border-[#FF6A24]"
                  >
                    {UNIVERSE_WORLDS.map((w) => (
                      <option key={w.slug} value={w.slug}>
                        {w.number} · {w.name} ({w.category})
                      </option>
                    ))}
                  </select>
                </label>
                <CraftButton type="submit" variant="primary" disabled={busy}>
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>{busy ? 'Creating Account…' : 'Create Account & Enter CRAFT'}</span>
                </CraftButton>
              </form>
            ) : null}

            {/* Demo Password Recovery */}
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
                <label className="block space-y-1">
                  <span className="font-mono text-xs font-semibold">Account Email</span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full px-3 py-2 text-sm bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)]/50 focus:outline-none focus:border-[#FF6A24]"
                  />
                </label>
                {resetSent ? (
                  <div className="p-3 bg-[#D9F04A]/25 border border-[#17191E] text-xs font-medium">
                    Recovery link simulated for <strong>{email}</strong>. You can now sign in or
                    create a fresh demo account.
                  </div>
                ) : null}
                <CraftButton type="submit" variant="ink">
                  Send Recovery Link (Demo)
                </CraftButton>
              </form>
            ) : null}
          </div>

          <div className="flex items-center gap-2 text-xs font-mono text-[var(--craft-muted)] pt-3 border-t border-[var(--craft-border)]/20">
            <ShieldCheck className="w-4 h-4 text-[#FF6A24] shrink-0" aria-hidden="true" />
            <span>Salted scrypt hashing · In-memory Bearer session · Local SQLite persistence</span>
          </div>
        </section>
      </div>
    </div>
  );
}
