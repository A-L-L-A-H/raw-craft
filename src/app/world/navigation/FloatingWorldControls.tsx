import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronDown,
  Compass,
  LayoutDashboard,
  LogIn,
  LogOut,
  Map,
  Moon,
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
import type { ContinentId, UniverseWorldMeta } from '../universeRegistry';
import { CraftCrownMark } from '../../../design/illustration/CraftBrandMarks';

interface FloatingWorldControlsProps {
  pathname: string;
  currentWorld: UniverseWorldMeta | null;
  currentContinentId: ContinentId | null;
  workspaces: WorkspaceRecord[];
  activeWorkspaceId: string;
  currentUser: AuthUserRecord | null;
  unreadCount: number;
  onSelectWorkspace: (id: string) => void;
  onNavigateOverview: () => void;
  onNavigateUniverse: () => void;
  onNavigateProfile: () => void;
  onNavigateSettings: () => void;
  onNavigateAuth: () => void;
  onSignOut: () => void;
  onOpenCommand: () => void;
  onOpenQuickCreate: () => void;
  onOpenInbox: () => void;
  onOpenAtlas: () => void;
}

export function FloatingWorldControls({
  pathname,
  currentWorld,
  currentContinentId,
  workspaces,
  activeWorkspaceId,
  currentUser,
  unreadCount,
  onSelectWorkspace,
  onNavigateOverview,
  onNavigateUniverse,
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

  const isOverview = pathname === '/' || pathname === '/dashboard';
  const isUniverse =
    pathname === '/universe' ||
    pathname.startsWith('/universe/') ||
    Boolean(currentContinentId) ||
    Boolean(currentWorld);
  const isSettings = pathname === '/settings';

  return (
    <header className="fixed top-0 inset-x-0 h-14 z-40 bg-[var(--craft-surface)] text-[var(--craft-text)] border-b-[1.5px] border-[var(--craft-border)] px-3 sm:px-5 flex items-center justify-between gap-3">
      {/* LEFT ZONE: Brand + Workspace Switcher + 4 Core Enterprise Tabs */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={() => {
            sfx.play('click');
            onNavigateOverview();
          }}
          aria-label="CRAFT Command Center"
          className="h-9 px-2.5 bg-[#17191E] text-[#FAF8F2] border-[1.5px] border-[#17191E] dark:border-[#343A48] hover:border-[#FF6A24] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <CraftCrownMark className="w-4 h-3.5" fill="#FF6A24" stroke="#FAF8F2" />
          <span className="font-display font-extrabold text-sm tracking-tight">CRAFT</span>
        </button>

        {/* Workspace Switcher */}
        <div ref={wsMenuRef} className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => {
              sfx.play('click');
              setWsOpen((v) => !v);
            }}
            aria-expanded={wsOpen}
            aria-haspopup="listbox"
            className="h-9 px-2.5 bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border border-[var(--craft-border)]/40 hover:border-[#FF6A24] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap max-w-[148px]"
          >
            <span className="truncate">{activeWorkspace?.name ?? 'Studio Zero'}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[var(--craft-muted)] shrink-0" aria-hidden="true" />
          </button>

          {wsOpen ? (
            <div
              role="listbox"
              aria-label="Switch Workspace"
              className="absolute left-0 mt-1.5 w-60 bg-[var(--craft-surface)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)] craft-ink-shadow py-1 z-50"
            >
              <div className="px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-wider text-[var(--craft-muted)] border-b border-[var(--craft-border)]/20">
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
                      sfx.play('switch');
                      onSelectWorkspace(ws.id);
                      setWsOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left transition-colors cursor-pointer ${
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

        {/* Clean 4-Item Primary Navigation */}
        <nav aria-label="Primary navigation" className="flex items-center gap-1 ml-1">
          <TopNavTab
            active={isOverview}
            icon={LayoutDashboard}
            label="Overview"
            onClick={() => {
              sfx.play('click');
              onNavigateOverview();
            }}
          />
          <TopNavTab
            active={isUniverse}
            icon={Compass}
            label="Universe"
            onClick={() => {
              sfx.play('portal');
              onNavigateUniverse();
            }}
          />
          <TopNavTab
            active={false}
            icon={Map}
            label="Atlas"
            onClick={() => {
              sfx.play('click');
              onOpenAtlas();
            }}
          />
          <TopNavTab
            active={isSettings}
            icon={Settings}
            label="Settings"
            onClick={() => {
              sfx.play('click');
              onNavigateSettings();
            }}
          />
        </nav>
      </div>

      {/* RIGHT ZONE: Command, Quick Create, Theme Toggle, SFX Toggle, Inbox, Operator Menu */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            sfx.play('click');
            onOpenCommand();
          }}
          aria-label="Open Command Palette"
          className="h-9 px-2.5 bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border border-[var(--craft-border)]/40 hover:border-[#FF6A24] inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
        >
          <Search className="w-3.5 h-3.5 text-[#FF6A24]" aria-hidden="true" />
          <span className="hidden lg:inline">Search</span>
          <kbd className="hidden xl:inline font-mono text-[10px] text-[var(--craft-muted)] border border-[var(--craft-border)]/30 px-1">
            ⌘K
          </kbd>
        </button>

        <button
          type="button"
          onClick={() => {
            sfx.play('click');
            onOpenQuickCreate();
          }}
          aria-label="Quick Create Work Item"
          className="h-9 px-2.5 bg-[#D9F04A] text-[#17191E] border-[1.5px] border-[#17191E] hover:bg-[#e5f76a] inline-flex items-center justify-center gap-1 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden md:inline">New</span>
        </button>

        <button
          type="button"
          onClick={() => {
            toggleTheme();
            sfx.play('switch');
          }}
          aria-label={`Switch to ${resolved === 'dark' ? 'Light Paper' : 'Dark Studio'} theme`}
          title={`Theme: ${resolved === 'dark' ? 'Dark Studio' : 'Light Paper'} (click to toggle)`}
          className="h-9 w-9 bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border border-[var(--craft-border)]/40 hover:border-[#FF6A24] inline-flex items-center justify-center transition-colors cursor-pointer"
        >
          {resolved === 'dark' ? (
            <Sun className="w-4 h-4 text-[#D9F04A]" aria-hidden="true" />
          ) : (
            <Moon className="w-4 h-4 text-[#17191E]" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={() => sfx.toggleEnabled()}
          aria-pressed={sfx.enabled}
          aria-label={sfx.enabled ? 'Mute UI sound effects' : 'Enable UI sound effects'}
          title={sfx.enabled ? 'SFX On (click to mute)' : 'SFX Muted (click to enable)'}
          className="hidden sm:inline-flex h-9 w-9 bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border border-[var(--craft-border)]/40 hover:border-[#FF6A24] items-center justify-center transition-colors cursor-pointer"
        >
          {sfx.enabled ? (
            <Volume2 className="w-4 h-4 text-[#FF6A24]" aria-hidden="true" />
          ) : (
            <VolumeX className="w-4 h-4 text-[var(--craft-muted)]" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            sfx.play('click');
            onOpenInbox();
          }}
          aria-label={`Open Inbox (${unreadCount} unread)`}
          className="relative h-9 w-9 bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border border-[var(--craft-border)]/40 hover:border-[#FF6A24] inline-flex items-center justify-center transition-colors cursor-pointer"
        >
          <Bell className="w-4 h-4" aria-hidden="true" />
          {unreadCount > 0 ? (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-[#FF6A24] text-[#17191E] font-mono text-[10px] font-bold flex items-center justify-center border border-[#17191E]">
              {unreadCount}
            </span>
          ) : null}
        </button>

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
              className="h-9 pl-1.5 pr-2.5 bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border border-[var(--craft-border)]/40 hover:border-[#FF6A24] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.name}
                className="w-6 h-6 bg-[#17191E] object-contain p-0.5 shrink-0"
              />
              <span className="hidden md:inline text-xs font-semibold max-w-[100px] truncate">
                {currentUser.name.split(' ')[0]}
              </span>
              <ChevronDown className="w-3 h-3 text-[var(--craft-muted)] shrink-0" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                sfx.play('click');
                onNavigateAuth();
              }}
              className="h-9 px-3 bg-[#FF6A24] text-[#17191E] border-[1.5px] border-[#17191E] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign In</span>
            </button>
          )}

          {userMenuOpen && currentUser ? (
            <div
              role="menu"
              aria-label="Operator Account Actions"
              className="absolute right-0 mt-1.5 w-60 bg-[var(--craft-surface)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)] craft-ink-shadow py-1 z-50"
            >
              <div className="px-3.5 py-2.5 border-b border-[var(--craft-border)]/20">
                <div className="font-display font-bold text-sm truncate">{currentUser.name}</div>
                <div className="font-mono text-[11px] text-[var(--craft-muted)] truncate">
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
                className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-[var(--craft-surface-alt)] flex items-center gap-2 cursor-pointer"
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
                className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-[var(--craft-surface-alt)] flex items-center gap-2 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-[#FF6A24]" aria-hidden="true" />
                <span>Theme, SFX & Settings</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  sfx.play('click');
                  setUserMenuOpen(false);
                  onNavigateAuth();
                }}
                className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-[var(--craft-surface-alt)] flex items-center gap-2 cursor-pointer"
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
                  className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#C94D2B] dark:text-[#ff9c82] hover:bg-[var(--craft-surface-alt)] flex items-center gap-2 cursor-pointer"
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
  );
}

function TopNavTab({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`h-9 px-2.5 sm:px-3 text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
        active
          ? 'bg-[#FF6A24] text-[#17191E] border-[#17191E] font-bold'
          : 'bg-transparent text-[var(--craft-text)] border-transparent hover:bg-[var(--craft-surface-alt)] hover:border-[var(--craft-border)]/30'
      }`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
