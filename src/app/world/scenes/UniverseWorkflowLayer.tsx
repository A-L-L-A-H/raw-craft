import { getWorkflowByCode, type WorldSlug } from '../universeRegistry';

interface UniverseWorkflowLayerProps {
  workflowCode: string | null;
  coords: Record<WorldSlug, { x: number; y: number; size: number }>;
  onSelectWorld?: (slug: WorldSlug) => void;
}

/**
 * Layer 05 SVG Workflow Trace Overlay.
 * Draws glowing curved arcs & numbered waypoints (1 → 2 → ...) directly across
 * the 3-Continent Universe Panorama whenever a user selects a Workflow (A–J).
 */
export function UniverseWorkflowLayer({
  workflowCode,
  coords,
  onSelectWorld,
}: UniverseWorkflowLayerProps) {
  if (!workflowCode) return null;
  const wf = getWorkflowByCode(workflowCode);
  if (!wf || wf.steps.length === 0) return null;

  const points = wf.steps
    .map((step) => ({
      step,
      pos: coords[step.worldSlug],
    }))
    .filter((item): item is { step: (typeof wf.steps)[number]; pos: { x: number; y: number; size: number } } =>
      Boolean(item.pos)
    );

  return (
    <g data-workflow-trace={wf.code}>
      {/* Connecting curved workflow arcs */}
      {points.map((pt, idx) => {
        const next = points[idx + 1];
        if (!next) return null;
        const midX = (pt.pos.x + next.pos.x) / 2;
        const midY = (pt.pos.y + next.pos.y) / 2 - 48;
        return (
          <g key={`arc-${pt.step.order}-${next.step.order}`}>
            <path
              d={`M ${pt.pos.x} ${pt.pos.y} Q ${midX} ${midY} ${next.pos.x} ${next.pos.y}`}
              stroke="#17191E"
              strokeWidth="8"
              fill="none"
              strokeLinecap="round"
            />
            <path
              d={`M ${pt.pos.x} ${pt.pos.y} Q ${midX} ${midY} ${next.pos.x} ${next.pos.y}`}
              stroke="#D9F04A"
              strokeWidth="4"
              strokeDasharray="12 8"
              fill="none"
              strokeLinecap="round"
              className="animate-craft-pulse"
            />
          </g>
        );
      })}

      {/* Numbered step waypoint badges */}
      {points.map(({ step, pos }) => (
        <g
          key={`node-${step.order}`}
          transform={`translate(${pos.x + pos.size * 0.34}, ${pos.y - pos.size * 0.34})`}
          onClick={() => onSelectWorld?.(step.worldSlug)}
          style={{ cursor: onSelectWorld ? 'pointer' : 'default' }}
        >
          <circle cx="0" cy="0" r="14" fill="#D9F04A" stroke="#17191E" strokeWidth="3" />
          <text
            y="4"
            textAnchor="middle"
            fill="#17191E"
            fontFamily="JetBrains Mono, monospace"
            fontSize="11"
            fontWeight="900"
          >
            {step.order}
          </text>
        </g>
      ))}
    </g>
  );
}
