import { ArrowRight, Plus } from 'lucide-react';
import type { UniverseWorldMeta, WorldSlug } from '../universeRegistry';

interface UniverseHoverCardProps {
  world: UniverseWorldMeta;
  pos: { x: number; y: number };
  isActive: boolean;
  openItemCount: number;
  onEnter: (slug: WorldSlug) => void;
  onActivate: (slug: WorldSlug) => void;
  onKeepOpen: () => void;
  onLeave: () => void;
}

/**
 * Diegetic Punk-Zine Floating World Preview Card on the Universe Panorama.
 * Smartly flips anchor above/below and left/right so it never clips off-stage.
 */
export function UniverseHoverCard({
  world,
  pos,
  isActive,
  openItemCount,
  onEnter,
  onActivate,
  onKeepOpen,
  onLeave,
}: UniverseHoverCardProps) {
  const leftPct = (pos.x / 1600) * 100;
  const topPct = (pos.y / 960) * 100;
  const flipBelow = topPct < 30;
  const alignRight = leftPct > 76;
  const alignLeft = leftPct < 24;

  const translateX = alignRight ? '-85%' : alignLeft ? '-15%' : '-50%';
  const translateY = flipBelow ? '22px' : 'calc(-100% - 26px)';

  return (
    <div
      role="region"
      aria-label={`${world.name} preview`}
      onMouseEnter={onKeepOpen}
      onMouseLeave={onLeave}
      style={{
        left: `${leftPct}%`,
        top: `${topPct}%`,
        transform: `translate(${translateX}, ${translateY})`,
      }}
      className="pointer-events-auto absolute z-30 w-64 bg-[#F1EEE6] text-[#17191E] border-[2px] border-[#17191E] p-3 shadow-[5px_5px_0_#17191E] transition-opacity"
    >
      <div className="flex items-start gap-2.5">
        <img
          src={world.svgAssetPath}
          alt=""
          className="w-11 h-11 object-contain bg-[#17191E] border border-[#17191E] p-1 shrink-0"
        />
        <div className="min-w-0 flex-1">
          <div className="font-mono text-[10px] font-bold text-[#C94D2B] flex items-center gap-1.5">
            <span>{world.number}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{world.category}</span>
          </div>
          <h3 className="font-display font-extrabold text-sm text-[#17191E] truncate">
            {world.name}
          </h3>
          <div className="font-mono text-[10px] text-[#20232A]/75 mt-0.5 tabular-nums">
            <span>{isActive ? 'Installed Add-On' : 'Dormant Blueprint'}</span>
            <span className="mx-1" aria-hidden="true">·</span>
            <strong className="text-[#17191E]">{openItemCount} live items</strong>
          </div>
        </div>
      </div>

      <p className="text-[11px] text-[#20232A]/85 leading-snug mt-2 line-clamp-2">
        {world.description}
      </p>

      <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-[#17191E]/15">
        {!isActive ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onActivate(world.slug);
            }}
            className="flex items-center gap-1 px-2.5 py-1 bg-[#D9F04A] hover:bg-[#e5f870] text-[#17191E] border border-[#17191E] font-mono text-[10px] font-extrabold cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Activate Add-On</span>
          </button>
        ) : (
          <span className="font-mono text-[10px] font-bold text-[#17191E]">
            SQLite ORM Ready
          </span>
        )}
        <button
          type="button"
          onClick={() => onEnter(world.slug)}
          className="flex items-center gap-1 px-2.5 py-1 bg-[#17191E] hover:bg-[#FF6A24] text-[#FAF8F2] hover:text-[#17191E] font-mono text-[10px] font-extrabold cursor-pointer transition-colors"
        >
          <span>Enter</span>
          <ArrowRight className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}
