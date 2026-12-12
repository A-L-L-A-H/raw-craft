import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  ChevronDown,
  Map,
  Pause,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import type { WorkspaceRecord } from '../../../kernel/types';
import {
  getContinentById,
  type ContinentId,
  type UniverseWorldMeta,
} from '../universeRegistry';
import { CraftCrownMark } from '../../../design/illustration/CraftBrandMarks';

interface FloatingWorldControlsProps {
  currentWorld: UniverseWorldMeta | null;
  currentContinentId: ContinentId | null;
  workspaces: WorkspaceRecord[];
  activeWorkspaceId: string;
  unreadCount: number;
  focusMode: boolean;
  backendHealthy: boolean | null;
  onSelectWorkspace: (id: string) => void;
  onReturnToUniverse: () => void;
  onSelectContinent: (continentId: ContinentId) => void;
  onToggleFocusMode: () => void;
  onOpenCommand: () => void;
  onOpenQuickCreate: () => void;
  onOpenInbox: () => void;
  onOpenAtlas: () => void;
  onOpenSystem: () => void;
}

export function FloatingWorldControls({
  currentWorld,
  currentContinentId,
  workspaces,
  activeWorkspaceId,
  unreadCount,
  focusMode,
  backendHealthy,
  onSelectWorkspace,
  onReturnToUniverse,
  onSelectContinent,
  onToggleFocusMode,
  onOpenCommand,
  onOpenQuickCreate,
  onOpenInbox,
  onOpenAtlas,
  onOpenSystem,
}: FloatingWorldControlsProps) {
  const [wsOpen, setWsOpen] = useState(false);
  const wsMenuRef = useRef<HTMLDivElement | null>(null);
  const activeWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];

  useEffect(() => {
    if (!wsOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (wsMenuRef.current && !wsMenuRef.current.contains(e.target as Node)) {
        setWsOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [wsOpen]);

  const effectiveContinentId = currentWorld?.continent ?? currentContinentId;
  const activeContinent = effectiveContinentId ? getContinentById(effectiveContinentId) : null;

  return (
    <header className="fixed top-3 left-3 right-3 z-40 pointer-events-none flex items-center justify-between gap-2">
      {/* LEFT FLOATING STAMP: Spatial Breadcrumb (Universe → Continent → World) + Workspace */}
      <div className="pointer-events-auto flex items-center gap-1.5 min-w-0">
        {currentWorld ? (
          <button
            type="button"
            onClick={() => onSelectContinent(currentWorld.continent)}
            className="h-9 sm:h-10 px-2.5 sm:px-3 bg-[#FF6A24] text-[#17191E] border-[2px] border-[#17191E] craft-ink-shadow-sm font-display font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 hover:bg-[#ff7d40] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{activeContinent?.name.replace('The ', '') ?? 'Continent'}</span>
          </button>
        ) : currentContinentId ? (
          <button
            type="button"
            onClick={onReturnToUniverse}
            className="h-9 sm:h-10 px-2.5 sm:px-3 bg-[#FF6A24] text-[#17191E] border-[2px] border-[#17191E] craft-ink-shadow-sm font-display font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 hover:bg-[#ff7d40] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Universe</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onReturnToUniverse}
            aria-label="CRAFT Universe Home"
            className="h-9 sm:h-10 px-2 sm:px-2.5 bg-[#17191E]/95 text-[#FAF8F2] border-[1.5px] border-[#FAF8F2]/25 hover:border-[#FF6A24] inline-flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <CraftCrownMark className="w-4 h-3.5 sm:w-5 sm:h-4" fill="#FF6A24" stroke="#FAF8F2" />
            <span className="font-display font-extrabold text-xs sm:text-sm tracking-tight">
              CRAFT
            </span>
          </button>
        )}

        {/* Workspace Switcher */}
        <div ref={wsMenuRef} className="relative min-w-0">
          <button
            type="button"
            onClick={() => setWsOpen((v) => !v)}
            aria-expanded={wsOpen}
            aria-haspopup="listbox"
            className="h-9 sm:h-10 px-2 sm:px-2.5 bg-[#17191E]/92 text-[#F1EEE6] border-[1.5px] border-[#F1EEE6]/25 hover:border-[#D9F04A] text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap max-w-[100px] sm:max-w-[168px]"
          >
            <span className="truncate">{activeWorkspace?.name ?? 'Studio Zero'}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#81858D] shrink-0" aria-hidden="true" />
          </button>

          {wsOpen ? (
            <div
              role="listbox"
              aria-label="Switch Workspace"
              className="absolute left-0 mt-1.5 w-60 bg-[#F1EEE6] text-[#17191E] border-[2px] border-[#17191E] craft-ink-shadow py-1 z-50"
            >
              <div className="px-3 py-1.5 font-mono text-[11px] text-[#81858D] border-b border-[#17191E]/12">
                Workspaces (SQLite)
              </div>
              {workspaces.map((ws) => {
                const selected = ws.id === activeWorkspaceId;
                return (
                  <button
                    key={ws.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onSelectWorkspace(ws.id);
                      setWsOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#FF6A24] text-[#17191E]'
                        : 'hover:bg-[#FAF8F2] text-[#17191E]'
                    }`}
                  >
                    <div className="font-display font-bold text-sm">{ws.name}</div>
                    <div className="text-[11px] opacity-80 truncate">{ws.motto}</div>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Spatial Breadcrumb Trail (Desktop lg+) */}
        {(activeContinent || currentWorld) && (
          <nav
            aria-label="Spatial Breadcrumb"
            className="hidden lg:flex items-center gap-1.5 h-10 px-3 bg-[#17191E]/92 text-[#F1EEE6] border-[1.5px] border-[#F1EEE6]/20 text-xs whitespace-nowrap"
          >
            <button
              type="button"
              onClick={onReturnToUniverse}
              className="font-mono text-[11px] text-[#A5A9B3] hover:text-[#FF6A24] cursor-pointer"
            >
              Universe
            </button>
            {activeContinent && (
              <>
                <span aria-hidden="true" className="text-[#81858D]">/</span>
                <button
                  type="button"
                  onClick={() => onSelectContinent(activeContinent.id)}
                  className="font-mono text-[11px] font-bold text-[#D9F04A] hover:underline cursor-pointer"
                >
                  {activeContinent.roman} · {activeContinent.name}
                </button>
              </>
            )}
            {currentWorld && (
              <>
                <span aria-hidden="true" className="text-[#81858D]">/</span>
                <span className="font-display font-bold text-[#FAF8F2]">
                  {currentWorld.number} {currentWorld.name}
                </span>
              </>
            )}
          </nav>
        )}
      </div>

      {/* RIGHT FLOATING UTILITY CLUSTER: Focus Stillness, Command, Quick Create, Atlas, Inbox, System */}
      <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleFocusMode}
          aria-pressed={focusMode}
          aria-label={focusMode ? 'Resume ambient motion' : 'Enable Focus & Stillness Mode'}
          title={focusMode ? 'Stillness Mode Active (click to resume motion)' : 'Focus & Stillness Mode'}
          className={`hidden md:inline-flex h-10 w-10 items-center justify-center border-[1.5px] transition-colors cursor-pointer shrink-0 ${
            focusMode
              ? 'bg-[#D9F04A] text-[#17191E] border-[#17191E]'
              : 'bg-[#17191E]/92 text-[#F1EEE6] border-[#F1EEE6]/25 hover:border-[#D9F04A]'
          }`}
        >
          {focusMode ? (
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Pause className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenCommand}
          aria-label="Open Command Palette"
          className="h-9 w-9 sm:h-10 sm:w-auto sm:px-3 bg-[#17191E]/92 text-[#F1EEE6] border-[1.5px] border-[#F1EEE6]/25 hover:border-[#D9F04A] inline-flex items-center justify-center gap-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Search className="w-3.5 h-3.5 text-[#FF6A24]" aria-hidden="true" />
          <span className="hidden sm:inline">Command</span>
          <kbd className="hidden md:inline font-mono text-[10px] text-[#81858D] border border-[#81858D]/40 px-1">
            ⌘K
          </kbd>
        </button>

        <button
          type="button"
          onClick={onOpenQuickCreate}
          aria-label="Quick Create Work Item"
          className="h-9 w-9 sm:h-10 sm:w-auto sm:px-3 bg-[#D9F04A] text-[#17191E] border-[1.5px] border-[#17191E] craft-ink-shadow-sm hover:bg-[#e5f76a] inline-flex items-center justify-center gap-1.5 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">New</span>
        </button>

        <button
          type="button"
          onClick={onOpenAtlas}
          aria-label="Open 27-World Atlas"
          className="hidden sm:inline-flex h-10 w-10 xl:w-auto xl:px-2.5 bg-[#17191E]/92 text-[#F1EEE6] border-[1.5px] border-[#F1EEE6]/25 hover:border-[#FF6A24] items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Map className="w-4 h-4 text-[#D9F04A]" aria-hidden="true" />
          <span className="hidden xl:inline">Atlas</span>
        </button>

        <button
          type="button"
          onClick={onOpenInbox}
          aria-label={`Open Inbox (${unreadCount} unread)`}
          className="relative h-9 w-9 sm:h-10 sm:w-10 bg-[#17191E]/92 text-[#F1EEE6] border-[1.5px] border-[#F1EEE6]/25 hover:border-[#FF6A24] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <Bell className="w-4 h-4" aria-hidden="true" />
          {unreadCount > 0 ? (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-[#FF6A24] text-[#17191E] font-mono text-[10px] font-bold flex items-center justify-center border border-[#17191E]">
              {unreadCount}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          onClick={onOpenSystem}
          aria-label="Open Profile and Backend Health"
          className="h-9 px-2 sm:h-10 sm:px-2.5 bg-[#17191E]/92 text-[#F1EEE6] border-[1.5px] border-[#F1EEE6]/25 hover:border-[#FF6A24] inline-flex items-center gap-1.5 text-xs font-mono transition-colors cursor-pointer shrink-0"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#F1EEE6]" aria-hidden="true" />
          <span
            className="w-2 h-2 border border-[#17191E] shrink-0"
            style={{
              backgroundColor:
                backendHealthy === true
                  ? '#D9F04A'
                  : backendHealthy === false
                    ? '#C94D2B'
                    : '#81858D',
            }}
            aria-hidden="true"
          />
        </button>
      </div>
    </header>
  );
}
