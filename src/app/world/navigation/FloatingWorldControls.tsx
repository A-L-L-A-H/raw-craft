import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronDown,
  Command,
  Compass,
  Eye,
  EyeOff,
  LogIn,
  LogOut,
  Map,
  Moon,
  Network,
  Newspaper,
  Plus,
  Search,
  Settings,
  Sun,
  User,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useTheme } from '@craft/theme';
import { useSfx } from '@craft/sfx';
import type { AuthUserRecord, WorkspaceRecord } from '../../../kernel/types';
import type { ContinentId } from '../universeRegistry';
import { resolveSpineSection } from '../../shell/layoutEngine';
import { CraftCrownMark } from '@craft/ui';

interface FloatingWorldControlsProps {
  pathname: string;
  currentWorld: { number: string; name: string } | null;
  currentContinentId: ContinentId | null;
  workspaces: WorkspaceRecord[];
  activeWorkspaceId: string;
  currentUser: AuthUserRecord | null;
  authBootstrapping?: boolean;
  unreadCount: number;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  onSelectWorkspace: (id: string) => void;
  onNavigateOverview: () => void;
  onNavigateUniverse: () => void;
  onNavigateGraph: () => void;
  onNavigateProfile: () => void;
  onNavigateSettings: () => void;
  onNavigateAuth: () => void;
  onSignOut: () => void;
  onOpenCommand: () => void;
  onOpenQuickCreate: () => void;
  onOpenInbox: () => void;
  onOpenAtlas: () => void;
}

/**
 * CRAFT Spatial Floating HUD (Desktop) + Compact Tactile Bottom Dock (Mobile).
 * Follows Prompt 03 §13: zero permanent left sidebar—unobstructed 100vw living
 * universe canvas framed by bevelled graphic-novel floating top HUD clusters.
 */
export function FloatingWorldControls({
  pathname,
  currentWorld,
  workspaces,
  activeWorkspaceId,
  currentUser,
  authBootstrapping = false,
  unreadCount,
  focusMode,
  onToggleFocusMode,
  onSelectWorkspace,
  onNavigateOverview,
  onNavigateUniverse,
  onNavigateGraph,
  onNavigateProfile,
  onNavigateSettings,
  onNavigateAuth,
  onSignOut,
  onOpenCommand,
  onOpenQuickCreate,
  onOpenInbox,
  onOpenAtlas,
}: FloatingWorldControlsProps) {
  const { resolved, toggleTheme } = useTheme();
  const sfx = useSfx();
  const [wsOpen, setWsOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const wsMenuRef = useRef<HTMLDivElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  const activeWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];

  useEffect(() => {
    if (!wsOpen && !userMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (wsOpen && wsMenuRef.current && !wsMenuRef.current.contains(target)) {
        setWsOpen(false);
      }
      if (userMenuOpen && userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [wsOpen, userMenuOpen]);

  const activeSection = resolveSpineSection(pathname);
  const isSpatialScene =
    pathname === '/' || pathname === '/universe' || pathname.startsWith('/universe/');

  return (
    <>
      {/* ===================================================================== */}
      {/* DESKTOP FLOATING SPATIAL HUD (md+ — zero permanent left sidebar!)     */}
      {/* On spatial scenes: floats cleanly over upper sky corners so the       */}
      {/* living 3-Continent / 27-World panorama owns 100vw × 100dvh.           */}
      {/* On workspace/utility pages: anchors as a compact 50px ink top strip.  */}
      {/* ===================================================================== */}
      <header
        aria-label="CRAFT Floating Spatial Controls"
        className={
          isSpatialScene
            ? 'hidden md:flex fixed top-3 inset-x-4 z-40 items-center justify-between gap-3 pointer-events-none select-none'
            : 'hidden md:flex sticky top-0 inset-x-0 z-40 h-[50px] px-4 bg-[#17191E] text-[#FAF8F2] border-b-[2px] border-[#FF6A24]/85 items-center justify-between gap-3 select-none'
        }
      >
        {/* TOP-LEFT FLOATING NAV CLUSTER: Universe | Atlas | Command | Dispatch */}
        <nav
          aria-label="Primary spatial navigation"
          className={`pointer-events-auto flex items-center ${
            isSpatialScene
              ? 'bg-[#17191E]/95 border-[2px] border-[#F1EEE6]/60 shadow-[4px_4px_0_#0B0C10] p-1 gap-1'
              : 'gap-1'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              sfx.play('portal');
              onNavigateUniverse();
            }}
            aria-current={activeSection === 'universe' && pathname !== '/graph' ? 'page' : undefined}
            className={`px-2.5 py-1.5 font-display font-extrabold text-xs tracking-wide inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
              activeSection === 'universe' && pathname !== '/graph'
                ? 'bg-[#FF6A24] text-[#17191E] border-[#17191E]'
                : 'bg-[#20232A] text-[#FAF8F2] border-[#343A48] hover:border-[#FF6A24]'
            }`}
          >
            <CraftCrownMark
              className="w-4 h-3.5 shrink-0"
              fill={activeSection === 'universe' && pathname !== '/graph' ? '#17191E' : '#FF6A24'}
              stroke={activeSection === 'universe' && pathname !== '/graph' ? '#FAF8F2' : '#17191E'}
            />
            <span>Universe</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sfx.play('click');
              onNavigateGraph();
            }}
            aria-current={pathname === '/graph' ? 'page' : undefined}
            title="Open 99-Node Living Constellation Graph"
            className={`px-2.5 py-1.5 font-mono text-[11px] font-bold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
              pathname === '/graph'
                ? 'bg-[#FF6A24] text-[#17191E] border-[#17191E]'
                : 'bg-[#20232A] hover:bg-[#2B303B] text-[#FAF8F2] border-[#343A48] hover:border-[#D9F04A]'
            }`}
          >
            <Network
              className={`w-3.5 h-3.5 ${pathname === '/graph' ? 'text-[#17191E]' : 'text-[#D9F04A]'}`}
              aria-hidden="true"
            />
            <span>Graph</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sfx.play('click');
              onOpenAtlas();
            }}
            title="Open 99-Bellum Vector Atlas (M)"
            className="px-2.5 py-1.5 bg-[#20232A] hover:bg-[#2B303B] text-[#FAF8F2] border border-[#343A48] hover:border-[#D9F04A] font-mono text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Map className="w-3.5 h-3.5 text-[#D9F04A]" aria-hidden="true" />
            <span>Atlas</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sfx.play('click');
              onOpenCommand();
            }}
            title="Open Command Palette (Cmd/Ctrl + K)"
            className="px-2.5 py-1.5 bg-[#20232A] hover:bg-[#2B303B] text-[#FAF8F2] border border-[#343A48] hover:border-[#FF6A24] font-mono text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Command className="w-3.5 h-3.5 text-[#FF6A24]" aria-hidden="true" />
            <span>Command</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sfx.play('click');
              onNavigateOverview();
            }}
            aria-current={activeSection === 'broadsheet' ? 'page' : undefined}
            title="Open Broadsheet Dispatch"
            className={`px-2.5 py-1.5 font-mono text-[11px] font-bold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
              activeSection === 'broadsheet'
                ? 'bg-[#D9F04A] text-[#17191E] border-[#17191E]'
                : 'bg-[#20232A] text-[#C8CBD3] border-[#343A48] hover:text-[#FAF8F2] hover:border-[#FF6A24]'
            }`}
          >
            <Newspaper className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">Dispatch</span>
          </button>
        </nav>

        {/* CENTER WORKSPACE BADGE (non-spatial pages only, keeping universe sky center open) */}
        {!isSpatialScene && (
          <div className="hidden xl:flex items-center gap-2 font-mono text-[11px] text-[#C8CBD3]">
            <span className="font-display font-extrabold text-sm text-[#FAF8F2] tracking-wider">
              CRAFT
            </span>
            <span className="text-[#FF6A24]" aria-hidden="true">·</span>
            {currentWorld ? (
              <span className="text-[#D9F04A] font-bold">
                {currentWorld.number} {currentWorld.name.toUpperCase()}
              </span>
            ) : (
              <span>MAKE WORK MOVE.</span>
            )}
          </div>
        )}

        {/* TOP-RIGHT FLOATING UTILITY CLUSTER: Search | Workspace | Create | Focus/Theme/SFX/Inbox | Operator */}
        <div
          className={`pointer-events-auto flex items-center gap-1.5 ${
            isSpatialScene
              ? 'bg-[#17191E]/95 border-[2px] border-[#F1EEE6]/60 shadow-[4px_4px_0_#0B0C10] p-1'
              : ''
          }`}
        >
          {/* Search World trigger (mirrors reference HUD) */}
          <button
            type="button"
            onClick={() => {
              sfx.play('click');
              onOpenCommand();
            }}
            aria-label="Search Worlds and Actions (Cmd+K)"
            className="hidden xl:inline-flex items-center gap-2 px-2.5 py-1.5 bg-[#111318] hover:bg-[#20232A] text-[#C8CBD3] hover:text-[#FAF8F2] border border-[#343A48] hover:border-[#FF6A24] font-mono text-[11px] transition-colors cursor-pointer min-w-[162px] justify-between"
          >
            <span className="inline-flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-[#FF6A24]" aria-hidden="true" />
              <span>Search World…</span>
            </span>
            <kbd className="text-[9.5px] px-1 py-0.5 bg-[#20232A] text-[#D9F04A] border border-[#343A48]">
              ⌘K
            </kbd>
          </button>

          {/* Workspace Switcher Dropdown */}
          <div ref={wsMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                sfx.play('click');
                setWsOpen((v) => !v);
              }}
              aria-expanded={wsOpen}
              aria-haspopup="listbox"
              aria-label={`Switch Workspace (${activeWorkspace?.name ?? 'Studio Zero'})`}
              className="px-2.5 py-1.5 bg-[#20232A] hover:bg-[#2B303B] text-[#FAF8F2] border border-[#343A48] hover:border-[#D9F04A] font-mono text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span className="max-w-[106px] truncate">{activeWorkspace?.name ?? 'Studio Zero'}</span>
              <ChevronDown className="w-3 h-3 text-[#FF6A24]" aria-hidden="true" />
            </button>

            {wsOpen ? (
              <div
                role="listbox"
                aria-label="Switch Workspace"
                className="absolute right-0 top-[calc(100%+8px)] w-64 bg-[var(--craft-surface)] text-[var(--craft-text)] border-[2px] border-[var(--craft-border)] craft-ink-shadow py-1 z-50"
              >
                <div className="px-3.5 py-2 bg-[#17191E] text-[#D9F04A] font-mono text-[10.5px] font-bold uppercase tracking-wider">
                  Workspace Press · SQLite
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
                        sfx.play('switch');
                        onSelectWorkspace(ws.id);
                        setWsOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 text-left transition-colors cursor-pointer border-b border-[var(--craft-border)]/15 last:border-b-0 ${
                        selected
                          ? 'bg-[#FF6A24] text-[#17191E]'
                          : 'hover:bg-[var(--craft-surface-alt)] text-[var(--craft-text)]'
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

          {/* Quick Create */}
          <button
            type="button"
            onClick={() => {
              sfx.play('click');
              onOpenQuickCreate();
            }}
            aria-label="Quick Create Work Item"
            title="Quick Create Work Item"
            className="w-8 h-8 bg-[#D9F04A] hover:bg-[#e7f875] text-[#17191E] border border-[#17191E] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
          </button>

          {/* Focus / Stillness Toggle */}
          <HudIconButton
            label={focusMode ? 'Disable Focus Stillness Mode' : 'Enable Focus Stillness Mode'}
            active={focusMode}
            onClick={() => {
              sfx.play('switch');
              onToggleFocusMode();
            }}
          >
            {focusMode ? (
              <EyeOff className="w-3.5 h-3.5 text-[#D9F04A]" aria-hidden="true" />
            ) : (
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </HudIconButton>

          {/* Theme Toggle */}
          <HudIconButton
            label={`Switch to ${resolved === 'dark' ? 'Light Paper' : 'Dark Studio'} theme`}
            onClick={() => {
              toggleTheme();
              sfx.play('switch');
            }}
          >
            {resolved === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-[#D9F04A]" aria-hidden="true" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-[#FAF8F2]" aria-hidden="true" />
            )}
          </HudIconButton>

          {/* SFX Toggle */}
          <HudIconButton
            label={sfx.enabled ? 'Mute UI sound effects' : 'Enable UI sound effects'}
            onClick={() => sfx.toggleEnabled()}
          >
            {sfx.enabled ? (
              <Volume2 className="w-3.5 h-3.5 text-[#FF6A24]" aria-hidden="true" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-[#81858D]" aria-hidden="true" />
            )}
          </HudIconButton>

          {/* Inbox */}
          <HudIconButton
            label={`Open Inbox (${unreadCount} unread)`}
            badge={unreadCount > 0 ? unreadCount : undefined}
            onClick={() => {
              sfx.play('click');
              onOpenInbox();
            }}
          >
            <Bell className="w-3.5 h-3.5" aria-hidden="true" />
          </HudIconButton>

          {/* Operator Account Menu */}
          <div ref={userMenuRef} className="relative">
            {currentUser ? (
              <button
                type="button"
                onClick={() => {
                  sfx.play('click');
                  setUserMenuOpen((v) => !v);
                }}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                aria-label={`Operator menu for ${currentUser.name}`}
                title={`${currentUser.name} · ${currentUser.role}`}
                className="w-8 h-8 bg-[#20232A] border-[1.5px] border-[#FF6A24] hover:border-[#D9F04A] p-0.5 flex items-center justify-center transition-colors cursor-pointer"
              >
                <img
                  src={currentUser.avatarUrl}
                  alt={currentUser.name}
                  className="w-6 h-6 object-contain"
                />
              </button>
            ) : authBootstrapping ? (
              <div
                aria-label="Loading operator session"
                className="w-8 h-8 bg-[#20232A] border border-[#343A48] flex items-center justify-center"
              >
                <User className="w-3.5 h-3.5 text-[#81858D]" aria-hidden="true" />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  sfx.play('click');
                  onNavigateAuth();
                }}
                aria-label="Sign In"
                title="Sign In"
                className="w-8 h-8 bg-[#FF6A24] text-[#17191E] border border-[#17191E] flex items-center justify-center cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}

            {userMenuOpen && currentUser ? (
              <div
                role="menu"
                aria-label="Operator Account Actions"
                className="absolute right-0 top-[calc(100%+8px)] w-64 bg-[var(--craft-surface)] text-[var(--craft-text)] border-[2px] border-[var(--craft-border)] craft-ink-shadow py-1 z-50"
              >
                <div className="px-3.5 py-2.5 bg-[#17191E] text-[#FAF8F2]">
                  <div className="font-display font-bold text-sm truncate">{currentUser.name}</div>
                  <div className="font-mono text-[10.5px] text-[#D9F04A] truncate">
                    {currentUser.role} · {currentUser.email}
                  </div>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    sfx.play('click');
                    setUserMenuOpen(false);
                    onNavigateProfile();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-medium hover:bg-[var(--craft-surface-alt)] flex items-center gap-2 cursor-pointer"
                >
                  <User className="w-3.5 h-3.5 text-[#FF6A24]" aria-hidden="true" />
                  <span>Operator Profile</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    sfx.play('click');
                    setUserMenuOpen(false);
                    onNavigateSettings();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-medium hover:bg-[var(--craft-surface-alt)] flex items-center gap-2 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5 text-[#FF6A24]" aria-hidden="true" />
                  <span>Theme, SFX &amp; Settings</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    sfx.play('click');
                    setUserMenuOpen(false);
                    onNavigateAuth();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-medium hover:bg-[var(--craft-surface-alt)] flex items-center gap-2 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-[#FF6A24]" aria-hidden="true" />
                  <span>Switch Operator / Auth</span>
                </button>
                <div className="border-t border-[var(--craft-border)]/20 mt-1 pt-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      sfx.play('switch');
                      setUserMenuOpen(false);
                      onSignOut();
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-[#C94D2B] dark:text-[#ff9c82] hover:bg-[var(--craft-surface-alt)] flex items-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {/* ===================================================================== */}
      {/* MOBILE TACTILE BOTTOM DOCK (< md, single compact 56px thumb strip)    */}
      {/* ===================================================================== */}
      <nav
        aria-label="CRAFT Mobile Dock"
        className="md:hidden fixed bottom-0 inset-x-0 h-14 z-40 bg-[#17191E] text-[#FAF8F2] border-t-[2px] border-[#FF6A24] px-2 grid grid-cols-6 items-center"
      >
        <MobileDockButton
          active={activeSection === 'universe'}
          label="Universe"
          onClick={() => {
            sfx.play('portal');
            onNavigateUniverse();
          }}
        >
          <Compass className="w-4 h-4" aria-hidden="true" />
        </MobileDockButton>
        <MobileDockButton
          active={pathname === '/graph'}
          label="Graph"
          onClick={() => {
            sfx.play('click');
            onNavigateGraph();
          }}
        >
          <Network className="w-4 h-4" aria-hidden="true" />
        </MobileDockButton>
        <MobileDockButton
          active={false}
          label="Atlas"
          onClick={() => {
            sfx.play('click');
            onOpenAtlas();
          }}
        >
          <Map className="w-4 h-4" aria-hidden="true" />
        </MobileDockButton>
        <button
          type="button"
          onClick={() => {
            sfx.play('click');
            onOpenQuickCreate();
          }}
          aria-label="Quick Create Work Item"
          className="mx-auto w-10 h-10 bg-[#D9F04A] text-[#17191E] border-[1.5px] border-[#17191E] flex items-center justify-center cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
        </button>
        <MobileDockButton
          active={false}
          label="Search"
          onClick={() => {
            sfx.play('click');
            onOpenCommand();
          }}
        >
          <Search className="w-4 h-4" aria-hidden="true" />
        </MobileDockButton>
        <MobileDockButton
          active={activeSection === 'settings'}
          label="Settings"
          onClick={() => {
            sfx.play('click');
            onNavigateSettings();
          }}
        >
          <Settings className="w-4 h-4" aria-hidden="true" />
        </MobileDockButton>
      </nav>
    </>
  );
}

function HudIconButton({
  label,
  active,
  badge,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  badge?: number;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={`relative w-8 h-8 border flex items-center justify-center transition-colors cursor-pointer ${
        active
          ? 'bg-[#2B303B] text-[#D9F04A] border-[#D9F04A]'
          : 'bg-[#20232A] hover:bg-[#2B303B] text-[#FAF8F2] border-[#343A48] hover:border-[#FF6A24]'
      }`}
    >
      {children}
      {badge !== undefined ? (
        <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 bg-[#FF6A24] text-[#17191E] font-mono text-[9.5px] font-extrabold flex items-center justify-center border border-[#17191E] tabular-nums">
          {badge}
        </span>
      ) : null}
    </button>
  );
}

function MobileDockButton({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={`h-11 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
        active ? 'text-[#FF6A24]' : 'text-[#C8CBD3] hover:text-[#FAF8F2]'
      }`}
    >
      {children}
      <span className="font-mono text-[9px] font-bold tracking-wider">{label}</span>
    </button>
  );
}
