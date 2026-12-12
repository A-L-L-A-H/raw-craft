import React from 'react';
import type { ContinentId, WorldSlug } from '../world/universeRegistry';
import type { NexusEventRecord, WorkItemRecord } from '../../kernel/types';

export interface ShellActionsContextValue {
  activeWorkspaceId: string;
  activeWorkspaceName: string;
  enabledWorlds: string[];
  industryPackSlug: string;
  focusMode: boolean;
  nexusEvents: NexusEventRecord[];
  allWorkItems: WorkItemRecord[];
  showToast: (msg: string) => void;
  openCommand: () => void;
  openNexus: () => void;
  openAtlas: (workflowCode?: string) => void;
  openQuickCreate: (defaultSlug?: WorldSlug) => void;
  navigateUniverse: () => void;
  navigateContinent: (continentId: ContinentId) => void;
  navigateWorld: (slug: WorldSlug) => void;
  selectIndustryPack: (packSlug: string) => void;
  toggleWorldActive: (slug: WorldSlug) => void;
  toggleFocusMode: () => void;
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
