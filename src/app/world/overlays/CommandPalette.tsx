import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import {
  buildCommandEntries,
  filterCommandEntries,
  type CommandEntry,
  type DestinationSlug,
} from '../destinations';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigateWorld: () => void;
  onNavigateDestination: (slug: DestinationSlug) => void;
  onOpenAtlas: () => void;
  onOpenQuickCreate: () => void;
  onOpenInbox: () => void;
  onOpenSystem: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onNavigateWorld,
  onNavigateDestination,
  onOpenAtlas,
  onOpenQuickCreate,
  onOpenInbox,
  onOpenSystem,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const allEntries = useMemo(() => buildCommandEntries(), []);
  const filtered = useMemo(() => filterCommandEntries(allEntries, query), [allEntries, query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 15);
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const executeEntry = (entry: CommandEntry) => {
    onClose();
    switch (entry.actionType) {
      case 'navigate-destination':
        if (entry.destinationSlug) onNavigateDestination(entry.destinationSlug);
        break;
      case 'navigate-world':
        onNavigateWorld();
        break;
      case 'open-atlas':
        onOpenAtlas();
        break;
      case 'open-quick-create':
        onOpenQuickCreate();
        break;
      case 'open-inbox':
        onOpenInbox();
        break;
      case 'open-system':
        onOpenSystem();
        break;
    }
  };

  if (!open) return null;

  const destinationItems = filtered.filter((e) => e.group === 'Destinations');
  const actionItems = filtered.filter((e) => e.group === 'World & Actions');

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-[#17191E]/78 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="CRAFT Command Palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[#F1EEE6] text-[#17191E] border-[2px] border-[#17191E] craft-ink-shadow overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 bg-[#17191E] text-[#FAF8F2] border-b-[2px] border-[#17191E]">
          <Search className="w-4 h-4 text-[#FF6A24] shrink-0" aria-hidden="true" />
          <label htmlFor="craft-command-search" className="sr-only">
            Search CRAFT destinations and actions
          </label>
          <input
            ref={inputRef}
            id="craft-command-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  filtered.length > 0 ? (prev + 1) % filtered.length : 0
                );
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
                );
              } else if (e.key === 'Enter' && filtered[selectedIndex]) {
                e.preventDefault();
                executeEntry(filtered[selectedIndex]);
              }
            }}
            placeholder="Jump to a district, OS capability, or action…"
            className="w-full bg-transparent text-sm text-[#FAF8F2] placeholder:text-[#81858D] focus:outline-none"
          />
          <kbd className="font-mono text-[11px] text-[#81858D] border border-[#81858D]/40 px-1.5 py-0.5 shrink-0">
            ESC
          </kbd>
        </div>

        <div className="max-h-[58vh] overflow-y-auto divide-y divide-[#17191E]/12">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#20232A]/75">
              No CRAFT district or action matched &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <>
              {destinationItems.length > 0 && (
                <div className="py-2">
                  <div className="px-4 py-1 font-mono text-[11px] font-semibold text-[#81858D]">
                    Destinations
                  </div>
                  {destinationItems.map((entry) => {
                    const flatIdx = filtered.indexOf(entry);
                    const isSelected = flatIdx === selectedIndex;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => executeEntry(entry)}
                        onMouseEnter={() => setSelectedIndex(flatIdx)}
                        className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-4 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#FF6A24] text-[#17191E]'
                            : 'hover:bg-[#FAF8F2] text-[#17191E]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-display font-bold text-sm truncate">
                            {entry.label}
                          </div>
                          <div
                            className={`text-xs truncate ${
                              isSelected ? 'text-[#17191E]/85' : 'text-[#20232A]/70'
                            }`}
                          >
                            {entry.subtitle}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {entry.shortcut ? (
                            <kbd
                              className={`font-mono text-[11px] px-1.5 py-0.5 border ${
                                isSelected
                                  ? 'border-[#17191E] bg-[#FAF8F2] text-[#17191E]'
                                  : 'border-[#17191E]/25 text-[#20232A]/75'
                              }`}
                            >
                              {entry.shortcut}
                            </kbd>
                          ) : null}
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {actionItems.length > 0 && (
                <div className="py-2">
                  <div className="px-4 py-1 font-mono text-[11px] font-semibold text-[#81858D]">
                    World &amp; Actions
                  </div>
                  {actionItems.map((entry) => {
                    const flatIdx = filtered.indexOf(entry);
                    const isSelected = flatIdx === selectedIndex;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => executeEntry(entry)}
                        onMouseEnter={() => setSelectedIndex(flatIdx)}
                        className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-4 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#D9F04A] text-[#17191E]'
                            : 'hover:bg-[#FAF8F2] text-[#17191E]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-display font-bold text-sm truncate">
                            {entry.label}
                          </div>
                          <div className="text-xs text-[#20232A]/75 truncate">
                            {entry.subtitle}
                          </div>
                        </div>
                        {entry.shortcut ? (
                          <kbd className="font-mono text-[11px] px-1.5 py-0.5 border border-[#17191E]/30 text-[#17191E] shrink-0">
                            {entry.shortcut}
                          </kbd>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        <div className="px-4 py-2 bg-[#FAF8F2] border-t border-[#17191E]/15 flex items-center justify-between text-[11px] font-mono text-[#20232A]/70">
          <span>↑↓ Navigate · Enter Open</span>
          <span>CRAFT Command</span>
        </div>
      </div>
    </div>
  );
}
