import { useEffect } from 'react';
import {
  CONTINENTS,
  getWorldByContinentShortcut,
  type ContinentId,
  type UniverseWorldMeta,
  type WorldSlug,
} from '../world/universeRegistry';

interface ShellShortcutOptions {
  anyOverlayOpen: boolean;
  currentWorld: UniverseWorldMeta | null;
  currentContinentId: ContinentId | null;
  onToggleCommand: () => void;
  onCloseAllOverlays: () => void;
  onOpenAtlas: () => void;
  onOpenNexus: () => void;
  onNavigateUniverse: () => void;
  onNavigateContinent: (id: ContinentId) => void;
  onNavigateWorld: (slug: WorldSlug) => void;
}

export function useShellShortcuts({
  anyOverlayOpen,
  currentWorld,
  currentContinentId,
  onToggleCommand,
  onCloseAllOverlays,
  onOpenAtlas,
  onOpenNexus,
  onNavigateUniverse,
  onNavigateContinent,
  onNavigateWorld,
}: ShellShortcutOptions) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onToggleCommand();
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isTyping) return;

      if (e.key === 'Escape') {
        if (anyOverlayOpen) {
          onCloseAllOverlays();
          return;
        }
        if (currentWorld) {
          e.preventDefault();
          onNavigateContinent(currentWorld.continent);
        } else if (currentContinentId) {
          e.preventDefault();
          onNavigateUniverse();
        }
        return;
      }

      if (anyOverlayOpen) return;

      if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        onOpenAtlas();
        return;
      }

      if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        onOpenNexus();
        return;
      }

      if (e.shiftKey && ['!', '@', '#', '1', '2', '3'].includes(e.key)) {
        const idx =
          e.key === '!' || e.key === '1' ? 0 : e.key === '@' || e.key === '2' ? 1 : 2;
        const targetContinent = CONTINENTS[idx];
        if (targetContinent) {
          e.preventDefault();
          onNavigateContinent(targetContinent.id);
          return;
        }
      }

      if (!e.shiftKey && !e.metaKey && !e.ctrlKey && /^[1-9]$/.test(e.key)) {
        const scopeContinent: ContinentId =
          currentWorld?.continent ?? currentContinentId ?? 'the-core';
        const match = getWorldByContinentShortcut(scopeContinent, e.key);
        if (match) {
          e.preventDefault();
          onNavigateWorld(match.slug);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    anyOverlayOpen,
    currentContinentId,
    currentWorld,
    onCloseAllOverlays,
    onNavigateContinent,
    onNavigateUniverse,
    onNavigateWorld,
    onOpenAtlas,
    onOpenNexus,
    onToggleCommand,
  ]);
}
