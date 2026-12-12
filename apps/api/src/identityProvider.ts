import type { AuthSessionSummary, AuthUserRecord } from '@craft/kernel';

export type IdentityMode = 'solo-local' | 'auth-plugin';

export interface IdentityStatus {
  mode: IdentityMode;
  authPluginInstalled: boolean;
  activeAuthPluginId: string | null;
  claimed: boolean;
  providerLabel: string;
}

export interface IdentityProvider {
  readonly pluginId: string;
  readonly label: string;
  isClaimed: () => boolean;
  getSessionUser: (
    token: string | undefined
  ) => { user: AuthUserRecord; sessions: AuthSessionSummary[] } | null;
  listDemoUsers: () => AuthUserRecord[];
}
