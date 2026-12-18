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
  Shield,
  Sun,
  Unlock,
  User,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';

import { useTheme } from '@craft/theme';
import { useSfx } from '@craft/sfx';
import { useTranslation } from '@craft/ts-addon-i18n';
import type { AuthUserRecord, WorkspaceRecord } from '@craft/kernel';
import type { IdentityStatusDto } from '@craft/sdk';
import { resolveSpineSection } from '@craft/kernel';
import { CraftCrownMark, CraftIconButton } from '@craft/ui';

interface FloatingWorldControlsProps {
  pathname: string;
  currentWorld: { number: string; name: string } | null;
  /** The name of the workspace — it is written on the crest. */
  workspaceName?: string;
  workspaces: WorkspaceRecord[];
  activeWorkspaceId: string;
  currentUser: AuthUserRecord | null;
  identityStatus?: IdentityStatusDto;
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
  workspaceName,
  workspaces,
  activeWorkspaceId,
  currentUser,
  identityStatus = {
    mode: 'solo-local',
    authPluginInstalled: false,
    activeAuthPluginId: null,
    claimed: false,
    providerLabel: 'Solo Local Mode',
  },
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
  const { locale, setLocale, t } = useTranslation();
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
            : 'hidden md:flex sticky top-0 inset-x-0 z-40 h-[50px] px-4 bg-ink text-warm border-b-[2px] border-signal/85 items-center justify-between gap-3 select-none'
        }
      >
        {/* TOP-LEFT FLOATING NAV CLUSTER: Universe | Atlas | Command | Dispatch */}
        <nav
          aria-label="Primary spatial navigation"
          className={`pointer-events-auto flex items-center ${
            isSpatialScene
              ? 'bg-ink/95 border-[2px] border-bone/60 shadow-[4px_4px_0_var(--craft-ink)] p-1 gap-1'
              : 'gap-1'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              sfx.play('portal');
              onNavigateUniverse();
            }}
            aria-current={activeSection === 'universe' ? 'page' : undefined}
            className={`px-2.5 py-1.5 font-display font-extrabold text-xs tracking-wide inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
              activeSection === 'universe'
                ? 'bg-signal text-ink border-ink'
                : 'bg-charcoal text-warm border-slate-line hover:border-signal'
            }`}
          >
            <CraftCrownMark
              className="w-4 h-3.5 shrink-0"
              fill={activeSection === 'universe' ? 'var(--craft-ink)' : 'var(--craft-accent)'}
              stroke={activeSection === 'universe' ? 'var(--craft-paper)' : 'var(--craft-ink)'}
            />
            <span className="hidden lg:inline">{t('nav.universe')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sfx.play('click');
              onNavigateGraph();
            }}
            aria-current={activeSection === 'graph' ? 'page' : undefined}
            title="Open 99-Node Living Constellation Graph"
            className={`px-2.5 py-1.5 font-mono text-[11px] font-bold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
              pathname === '/graph'
                ? 'bg-signal text-ink border-ink'
                : 'bg-charcoal hover:bg-slate-ink text-warm border-slate-line hover:border-acid'
            }`}
          >
            <Network
              className={`w-3.5 h-3.5 ${pathname === '/graph' ? 'text-ink' : 'text-acid'}`}
              aria-hidden="true"
            />
            <span className="hidden lg:inline">{t('nav.graph')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sfx.play('click');
              onOpenAtlas();
            }}
            title="Open 99-Bellum Vector Atlas (M)"
            className="px-2.5 py-1.5 bg-charcoal hover:bg-slate-ink text-warm border border-slate-line hover:border-acid font-mono text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Map className="w-3.5 h-3.5 text-acid" aria-hidden="true" />
            <span className="hidden lg:inline">{t('nav.atlas')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sfx.play('click');
              onOpenCommand();
            }}
            title="Open Command Palette (Cmd/Ctrl + K)"
            className="px-2.5 py-1.5 bg-charcoal hover:bg-slate-ink text-warm border border-slate-line hover:border-signal font-mono text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Command className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
            <span className="hidden lg:inline">{t('nav.command')}</span>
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
                ? 'bg-acid text-ink border-ink'
                : 'bg-charcoal text-ash border-slate-line hover:text-warm hover:border-signal'
            }`}
          >
            <Newspaper className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">{t('nav.dispatch')}</span>
          </button>
        </nav>

        {/* CENTER WORKSPACE BADGE (non-spatial pages only, keeping universe sky center open) */}
        {!isSpatialScene && (
          <div className="hidden xl:flex items-center gap-2 font-mono text-[11px] text-ash">
            <span className="font-display font-extrabold text-sm text-warm tracking-wider">
              CRAFT
            </span>
            <span className="text-signal" aria-hidden="true">·</span>
            {currentWorld ? (
              <span className="text-acid font-bold">
                {currentWorld.number} {currentWorld.name.toUpperCase()}
              </span>
            ) : (
              <span>MAKE WORK MOVE.</span>
            )}
          </div>
        )}

        {/* TOP-CENTER CREST — it sits BETWEEN the two clusters of the
            header, so the layout of the header decides where it goes.

            It was drawn in the middle of the canvas of the panorama, at a
            fixed coordinate — and the clusters of the header are HTML
            that floats over the canvas, and they grew towards the middle
            as the search box appeared. So the cluster of the right
            covered the right half of the wordmark, and the name of the
            workspace was under it.

            So the crest is here now — and the flex of the header keeps
            it in the space that is left. */}
        <div
          className={`pointer-events-none hidden lg:flex min-w-0 flex-1 justify-center ${
            isSpatialScene ? '' : 'text-ink'
          }`}
        >
          <div
            className="min-w-0 max-w-full px-3 py-1 text-center"
            style={{
              background: isSpatialScene ? 'var(--craft-ink)' : 'transparent',
              border: isSpatialScene ? '2px solid var(--craft-paper)' : 'none',
              clipPath: isSpatialScene
                ? 'polygon(2% 0, 98% 4%, 95% 96%, 4% 100%)'
                : undefined,
            }}
          >
            <div
              className="font-display font-extrabold tracking-[0.28em] leading-none"
              style={{ color: isSpatialScene ? 'var(--craft-paper)' : 'inherit', fontSize: '1.35rem' }}
            >
              CRAFT
            </div>
            {/* The line under the wordmark is short when there is not
                enough room for it — so it is never cut in the middle
                of a word. */}
            <div
              className="font-mono font-extrabold tracking-[0.12em] truncate"
              style={{ color: 'var(--craft-signal)', fontSize: '0.58rem' }}
            >
              <span className="hidden xl:inline">
                MAKE WORK MOVE · 99 BELLUM · {(workspaceName ?? 'Studio Zero').toUpperCase()}
              </span>
              <span className="xl:hidden">99 BELLUM</span>
            </div>
          </div>
        </div>

        {/* TOP-RIGHT FLOATING UTILITY CLUSTER: Search | Workspace | Create | Focus/Theme/SFX/Inbox | Operator */}
        <div
          className={`pointer-events-auto flex items-center gap-1.5 min-w-0 shrink ${
            isSpatialScene
              ? 'bg-ink/95 border-[2px] border-bone/60 shadow-[4px_4px_0_var(--craft-ink)] p-1'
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
            className="hidden xl:inline-flex items-center gap-2 px-2.5 py-1.5 bg-obsidian hover:bg-charcoal text-ash hover:text-warm border border-slate-line hover:border-signal font-mono text-[11px] transition-colors cursor-pointer min-w-[162px] justify-between"
          >
            <span className="inline-flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
              <span className="hidden lg:inline">{t('nav.searchWorld')}</span>
            </span>
            <kbd className="text-[9.5px] px-1 py-0.5 bg-charcoal text-acid border border-slate-line">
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
              className="px-2.5 py-1.5 bg-charcoal hover:bg-slate-ink text-warm border border-slate-line hover:border-acid font-mono text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {/* The name of the workspace is short in the band where
                  there is not enough room for it — so the cluster of the
                  right fits, and nothing is pushed off the edge. */}
              <span className="max-w-[106px] truncate">
                <span className="hidden xl:inline">{activeWorkspace?.name ?? 'Studio Zero'}</span>
                <span className="xl:hidden">{(activeWorkspace?.name ?? 'Studio Zero').split(' ')[0]}</span>
              </span>
              <ChevronDown className="w-3 h-3 text-signal" aria-hidden="true" />
            </button>

            {wsOpen ? (
              <div
                role="listbox"
                aria-label="Switch Workspace"
                className="absolute right-0 top-[calc(100%+8px)] w-64 bg-[var(--craft-surface)] text-[var(--craft-text)] border-[2px] border-[var(--craft-border)] craft-ink-shadow py-1 z-50"
              >
                <div className="px-3.5 py-2 bg-ink text-acid font-mono text-[10.5px] font-bold uppercase tracking-wider">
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
                          ? 'bg-signal text-ink'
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
            className="w-8 h-8 bg-acid hover:bg-acid text-ink border border-ink flex items-center justify-center transition-colors cursor-pointer"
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
              <EyeOff className="w-3.5 h-3.5 text-acid" aria-hidden="true" />
            ) : (
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </HudIconButton>

          {/* Language Quick Switcher (EN | ID) */}
          <button
            type="button"
            onClick={() => {
              sfx.play('switch');
              setLocale(locale === 'en' ? 'id' : 'en');
            }}
            aria-label={`Switch language (${locale.toUpperCase()})`}
            title={`${t('common.language')}: ${locale === 'en' ? 'English → Bahasa Indonesia' : 'Bahasa Indonesia → English'}`}
            className="px-2 h-8 bg-charcoal hover:bg-slate-ink text-acid border border-slate-line hover:border-acid font-mono text-[11px] font-bold transition-colors cursor-pointer"
          >
            {locale.toUpperCase()}
          </button>

          {/* Theme Toggle */}
          <HudIconButton
            label={`Switch to ${resolved === 'dark' ? 'Light Paper' : 'Dark Studio'} theme`}
            onClick={() => {
              toggleTheme();
              sfx.play('switch');
            }}
          >
            {resolved === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-acid" aria-hidden="true" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-warm" aria-hidden="true" />
            )}
          </HudIconButton>

          {/* SFX Toggle */}
          <HudIconButton
            label={sfx.enabled ? 'Mute UI sound effects' : 'Enable UI sound effects'}
            onClick={() => sfx.toggleEnabled()}
          >
            {sfx.enabled ? (
              <Volume2 className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-steel" aria-hidden="true" />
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
                className="w-8 h-8 bg-charcoal border-[1.5px] border-signal hover:border-acid p-0.5 flex items-center justify-center transition-colors cursor-pointer"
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
                className="w-8 h-8 bg-charcoal border border-slate-line flex items-center justify-center"
              >
                <User className="w-3.5 h-3.5 text-steel" aria-hidden="true" />
              </div>
            ) : identityStatus.mode === 'solo-local' ? (
              <button
                type="button"
                onClick={() => {
                  sfx.play('click');
                  onNavigateAuth();
                }}
                aria-label="Solo Local Mode (Install Auth Plugin)"
                title="Solo Local Mode · Click to configure optional Auth plugin"
                className="px-2 h-8 bg-charcoal hover:bg-slate-ink text-acid border border-acid/60 font-mono text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Unlock className="w-3 h-3" aria-hidden="true" />
                <span className="hidden lg:inline">Solo</span>
              </button>
            ) : !identityStatus.claimed ? (
              <button
                type="button"
                onClick={() => {
                  sfx.play('click');
                  onNavigateAuth();
                }}
                aria-label="Claim Admin Account"
                title="Claim First Admin Account"
                className="px-2 h-8 bg-acid text-ink border border-ink font-mono text-[10.5px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Shield className="w-3 h-3" aria-hidden="true" />
                <span className="hidden lg:inline">Claim</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  sfx.play('click');
                  onNavigateAuth();
                }}
                aria-label="Sign In"
                title="Sign In"
                className="w-8 h-8 bg-signal text-ink border border-ink flex items-center justify-center cursor-pointer"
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
                <div className="px-3.5 py-2.5 bg-ink text-warm">
                  <div className="font-display font-bold text-sm truncate">{currentUser.name}</div>
                  <div className="font-mono text-[10.5px] text-acid truncate">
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
                  <User className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                  <span>{t('nav.profile')}</span>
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
                  <Settings className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                  <span>{t('nav.settings')}</span>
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
                  <Users className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                  <span>{t('nav.switchOperator')}</span>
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
                    className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-rust dark:text-signal hover:bg-[var(--craft-surface-alt)] flex items-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('nav.signOut')}</span>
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
        className="md:hidden fixed bottom-0 inset-x-0 h-14 z-40 bg-ink text-warm border-t-[2px] border-signal px-2 grid grid-cols-6 items-center"
      >
        <MobileDockButton
          active={activeSection === 'universe'}
          label={t('nav.universe')}
          onClick={() => {
            sfx.play('portal');
            onNavigateUniverse();
          }}
        >
          <Compass className="w-4 h-4" aria-hidden="true" />
        </MobileDockButton>
        <MobileDockButton
          active={activeSection === 'graph'}
          label={t('nav.graph')}
          onClick={() => {
            sfx.play('click');
            onNavigateGraph();
          }}
        >
          <Network className="w-4 h-4" aria-hidden="true" />
        </MobileDockButton>
        <MobileDockButton
          active={false}
          label={t('nav.atlas')}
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
          className="mx-auto w-10 h-10 bg-acid text-ink border-[1.5px] border-ink flex items-center justify-center cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
        </button>
        <MobileDockButton
          active={false}
          label={t('nav.searchWorld')}
          onClick={() => {
            sfx.play('click');
            onOpenCommand();
          }}
        >
          <Search className="w-4 h-4" aria-hidden="true" />
        </MobileDockButton>
        <MobileDockButton
          active={activeSection === 'settings'}
          label={t('nav.settings')}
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

/**
 * The icon button of the heads-up display.
 *
 * It is the shared one, so the control looks the same everywhere it
 * appears and the badge and the active state behave the same way.
 */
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
    <CraftIconButton
      label={label}
      active={active}
      badge={badge}
      size="compact"
      onClick={onClick}
      className={
        active
          ? 'bg-slate-ink text-acid border-acid'
          : 'bg-charcoal hover:bg-slate-ink text-warm border-slate-line hover:border-signal'
      }
    >
      {children}
    </CraftIconButton>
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
        active ? 'text-signal' : 'text-ash hover:text-warm'
      }`}
    >
      {children}
      <span className="font-mono text-[9px] font-bold tracking-wider">{label}</span>
    </button>
  );
}
