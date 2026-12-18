import React from 'react';
import type {
  AuthSessionSummary,
  AuthUserRecord,
  ContinentId,
  InstalledPluginRecord,
  NexusEventRecord,
  WorkItemRecord,
  WorldSlug,
} from '@craft/kernel';
import type { IdentityStatusDto } from '@craft/sdk';

export interface ShellActionsContextValue {
  activeWorkspaceId: string;
  activeWorkspaceName: string;
  enabledWorlds: string[];
  industryPackSlug: string;
  focusMode: boolean;
  progressiveMode: 'focused' | 'full-99';
  graphFocusSlug?: string;
  nexusEvents: NexusEventRecord[];
  allWorkItems: WorkItemRecord[];
  /**
   * How many work items the workspace really holds.
   *
   * The list of the work items is bounded — so `allWorkItems` holds a
   * page of them and not the whole. This is the count of the server, and
   * the panels that show the number of the work show it — and say how
   * many of them they hold.
   */
  workItemsTotal: number | undefined;
  currentUser: AuthUserRecord | null;
  demoUsers: AuthUserRecord[];
  authSessions: AuthSessionSummary[];
  identityStatus: IdentityStatusDto;
  installedPlugins: InstalledPluginRecord[];
  showToast: (msg: string) => void;
  openCommand: () => void;
  openNexus: () => void;
  openAtlas: (workflowCode?: string) => void;
  openQuickCreate: (defaultSlug?: string) => void;
  navigateOverview: () => void;
  navigateUniverse: () => void;
  navigateGraph: (focusSlug?: string) => void;
  navigateContinent: (continentId: ContinentId) => void;
  navigateWorld: (slug: string) => void;
  navigateProfile: () => void;
  navigateSettings: () => void;
  navigateAuth: () => void;
  selectIndustryPack: (packSlug: string) => void;
  toggleWorldActive: (slug: WorldSlug) => void;
  installPlugin: (pluginId: string) => Promise<void>;
  refreshBootstrap: () => Promise<void>;
  toggleFocusMode: () => void;
  setProgressiveMode: (mode: 'focused' | 'full-99') => void;
  claimAdmin: (payload: {
    email: string;
    name: string;
    password: string;
    title?: string;
    homeWorldSlug?: WorldSlug;
  }) => Promise<void>;
  signInDemo: (userId: string) => Promise<void>;
  signInPassword: (email: string, password: string) => Promise<void>;
  registerAccount: (payload: {
    email: string;
    name: string;
    password: string;
    title?: string;
    department?: string;
    homeWorldSlug?: WorldSlug;
  }) => Promise<void>;
  updateProfile: (patch: {
    name?: string;
    title?: string;
    department?: string;
    homeWorldSlug?: WorldSlug;
    bio?: string;
    avatarUrl?: string;
  }) => Promise<void>;
  signOut: () => Promise<void>;
  emitNexusEvent: (payload: {
    fromWorldSlug: WorldSlug;
    toWorldSlug: WorldSlug;
    workflowCode?: string;
    eventType: string;
    summary: string;
  }) => Promise<void>;
}

export const ShellContext = React.createContext<ShellActionsContextValue | null>(null);

export function useShell(): ShellActionsContextValue {
  const ctx = React.useContext(ShellContext);
  if (!ctx) throw new Error('ShellContext missing');
  return ctx;
}
