import { useState } from 'react';
import { Shield, ShieldCheck, ShieldOff, Unlock } from 'lucide-react';
import { craftApi } from '@craft/sdk';
import {
  CraftAlert,
  CraftButton,
  CraftConfirmDialog,
  CraftField,
  CraftInput,
  CraftKeyValueList,
  CraftPanel,
} from '@craft/ui';
import { useShell } from '../../app/shell/ShellContext';

export function AuthPluginPanel({ onNotify }: { onNotify?: (msg: string) => void }) {
  const {
    activeWorkspaceId,
    identityStatus,
    currentUser,
    claimAdmin,
    signInPassword,
    signOut,
    refreshBootstrap,
    navigateProfile,
  } = useShell();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmUninstall, setConfirmUninstall] = useState(false);

  // Whether the operator may sign in — and not only claim.
  //
  // The claim of the operator is single-use — so a person who comes
  // back to a workspace that has an operator is told "the operator
  // account has already been claimed", and the answer was shown in a
  // box and nothing else. So the person was told to sign in, and there
  // was no form to sign in with.
  //
  // So the answer of the claim carries the person to the form.
  const [signInIsTheWay, setSignInIsTheWay] = useState(false);

  // Claim Admin / Login form fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const notify = onNotify ?? (() => undefined);

  const handleInstallAuth = async () => {
    setBusy(true);
    setError(null);
    try {
      await craftApi.installMarketplacePlugin('auth.local', activeWorkspaceId);
      await refreshBootstrap();
      notify('Installed auth.local WASM plugin. Claim your Admin account to activate fail-closed Auth.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to install auth.local');
    } finally {
      setBusy(false);
    }
  };

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await claimAdmin({ name: name.trim(), email: email.trim(), password });
      setPassword('');
    } catch (err) {
      // The operator is already there — so the form of the sign-in is
      // what the person needs, and not the form of the claim.
      const code = (err as { code?: string } | null)?.code;
      if (code === 'ALREADY_CLAIMED') {
        setSignInIsTheWay(true);
        setError('This workspace already has an operator. Sign in with those credentials.');
      } else {
        setError(err instanceof Error ? err.message : 'Admin claim failed');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signInPassword(email.trim(), password);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid credentials');
    } finally {
      setBusy(false);
    }
  };

  const handleUninstallAuth = async () => {
    setBusy(true);
    setError(null);
    try {
      await craftApi.uninstallMarketplacePlugin('auth.local', activeWorkspaceId, false);
      await refreshBootstrap();
      setConfirmUninstall(false);
      notify('auth.local uninstalled. Workspace returned to Solo Local Mode.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to uninstall auth.local');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {error ? (
        <CraftAlert tone="danger" title="Identity Plugin Notice" onDismiss={() => setError(null)}>
          {error}
        </CraftAlert>
      ) : null}

      {identityStatus.mode === 'solo-local' && !identityStatus.claimed && !signInIsTheWay ? (
        <CraftPanel
          variant="elevated"
          title="Solo Local Mode Active"
          subtitle="Zero login required · Zero auth tables loaded in kernel"
          headerAction={
            <span className="font-mono text-[11px] font-bold text-rust dark:text-acid inline-flex items-center gap-1">
              <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
              SOLO LOCAL
            </span>
          }
        >
          <div className="space-y-4">
            <p className="text-sm text-[var(--craft-muted)] leading-relaxed">
              CRAFT runs cleanly in single-operator Solo Local Mode without any authentication
              tables or login gates. Install the optional <code className="font-mono">auth.local</code>{' '}
              WASM component when you want password-protected Admin Claim and fail-closed RBAC.
            </p>
            <CraftButton variant="primary" size="sm" disabled={busy} onClick={handleInstallAuth}>
              <Shield className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{busy ? 'Installing auth.local…' : 'Install auth.local (WASM)'}</span>
            </CraftButton>
          </div>
        </CraftPanel>
      ) : !identityStatus.claimed ? (
        <CraftPanel
          variant="elevated"
          title="Claim First Admin Account"
          subtitle="auth.local WASM mounted · Single-use claim locks demo access & enables fail-closed RBAC"
          headerAction={
            <span className="font-mono text-[11px] font-bold text-signal">
              UNCLAIMED
            </span>
          }
        >
          <form onSubmit={handleClaimAdmin} className="space-y-3">
            <CraftField label="Admin Name" required>
              <CraftInput
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Arya Pratama"
                required
              />
            </CraftField>
            <CraftField label="Admin Email" required>
              <CraftInput
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@studio.local"
                required
              />
            </CraftField>
            <CraftField label="Password" hint="Minimum 8 characters (salted scrypt)" required>
              <CraftInput
                type="password"
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
            </CraftField>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <CraftButton type="submit" variant="primary" size="sm" disabled={busy}>
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{busy ? 'Claiming Admin…' : 'Claim Admin & Lock Workspace'}</span>
              </CraftButton>
              <CraftButton
                type="button"
                variant="paper"
                size="sm"
                disabled={busy}
                onClick={() => setConfirmUninstall(true)}
              >
                Return to Solo Local
              </CraftButton>
            </div>
          </form>
        </CraftPanel>
      ) : currentUser ? (
        <CraftPanel
          variant="elevated"
          title="Fail-Closed Identity Active"
          subtitle="Signed-in operator session backed by auth.local (salted scrypt)"
          headerAction={
            <span className="font-mono text-[11px] font-bold text-acid inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              CLAIMED
            </span>
          }
        >
          <div className="space-y-4">
            <CraftKeyValueList
              items={[
                { label: 'Operator', value: currentUser.name },
                { label: 'Role', value: currentUser.role, mono: true },
                { label: 'Email', value: currentUser.email, mono: true },
                { label: 'Plugin', value: identityStatus.activeAuthPluginId ?? 'auth.local', mono: true },
              ]}
            />
            <div className="flex flex-wrap items-center gap-2">
              <CraftButton variant="paper" size="sm" onClick={navigateProfile}>
                Open Profile
              </CraftButton>
              <CraftButton variant="ink" size="sm" onClick={() => void signOut()}>
                Sign Out
              </CraftButton>
              <CraftButton
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => setConfirmUninstall(true)}
              >
                <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Uninstall Auth</span>
              </CraftButton>
            </div>
          </div>
        </CraftPanel>
      ) : (
        <CraftPanel
          variant="elevated"
          title="Operator Sign In Required"
          subtitle="Admin claimed · Sign in to modify workspace state or install plugins"
          headerAction={
            <span className="font-mono text-[11px] font-bold text-rust dark:text-signal">
              LOCKED (401/403)
            </span>
          }
        >
          <form onSubmit={handleSignIn} className="space-y-3">
            <CraftField label="Email" required>
              <CraftInput
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@studio.local"
                required
              />
            </CraftField>
            <CraftField label="Password" required>
              <CraftInput
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
            </CraftField>
            <CraftButton type="submit" variant="primary" size="sm" disabled={busy}>
              {busy ? 'Signing In…' : 'Sign In'}
            </CraftButton>
          </form>
        </CraftPanel>
      )}

      <CraftConfirmDialog
        open={confirmUninstall}
        tone="danger"
        busy={busy}
        title="Uninstall auth.local plugin?"
        description="Uninstalling auth.local returns CRAFT immediately to Solo Local Mode (zero login required). Existing user records are preserved unless purged via Bazaar."
        confirmLabel="Uninstall Auth"
        onConfirm={() => void handleUninstallAuth()}
        onCancel={() => setConfirmUninstall(false)}
      />
    </div>
  );
}
