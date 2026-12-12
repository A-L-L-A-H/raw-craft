import React from 'react';
import type { ContinentId, WorldSlug } from '../world/universeRegistry';
import type {
  AuthSessionSummary,
  AuthUserRecord,
  NexusEventRecord,
  WorkItemRecord,
} from '../../kernel/types';

export interface ShellActionsContextValue {
  activeWorkspaceId: string;
  activeWorkspaceName: string;
  enabledWorlds: string[];
  industryPackSlug: string;
  focusMode: boolean;
  nexusEvents: NexusEventRecord[];
  allWorkItems: WorkItemRecord[];
  currentUser: AuthUserRecord | null;
  demoUsers: AuthUserRecord[];
  authSessions: AuthSessionSummary[];
  showToast: (msg: string) => void;
  openCommand: () => void;
  openNexus: () => void;
  openAtlas: (workflowCode?: string) => void;
  openQuickCreate: (defaultSlug?: WorldSlug) => void;
  navigateOverview: () => void;
  navigateUniverse: () => void;
  navigateContinent: (continentId: ContinentId) => void;
  navigateWorld: (slug: WorldSlug) => void;
  navigateProfile: () => void;
  navigateSettings: () => void;
  navigateAuth: () => void;
  selectIndustryPack: (packSlug: string) => void;
  toggleWorldActive: (slug: WorldSlug) => void;
  toggleFocusMode: () => void;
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
