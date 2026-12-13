import { getWorkflowByCode, type WorldSlug } from '@craft/kernel';
import { AccessibleSvgNode } from '@craft/ui';

interface UniverseWorkflowLayerProps {
  workflowCode: string | null;
  activeStepIndex?: number | null;
  coords: Record<WorldSlug, { x: number; y: number; size: number }>;
  onSelectWorld?: (slug: WorldSlug) => void;
}

/**
 * Layer 05 SVG Workflow Trace Overlay.
 * Draws glowing curved arcs & numbered waypoints (1 → 2 → ...) directly across
 * the 3-Continent Universe Panorama whenever a user selects a Workflow (A–J),
 * highlighting live completed and active simulator steps.
 */
export function UniverseWorkflowLayer({
  workflowCode,
  activeStepIndex = null,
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
    .filter(
      (item): item is { step: (typeof wf.steps)[number]; pos: { x: number; y: number; size: number } } =>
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
        const isCompletedArc = activeStepIndex !== null && idx < activeStepIndex;
        const isCurrentArc = activeStepIndex !== null && idx === activeStepIndex;
        const arcStroke = isCompletedArc ? '#D9F04A' : isCurrentArc ? '#FF6A24' : '#D9F04A';
        const arcOpacity = activeStepIndex === null || isCompletedArc || isCurrentArc ? 1 : 0.35;

        return (
          <g key={`arc-${pt.step.order}-${next.step.order}`} opacity={arcOpacity}>
            <path
              d={`M ${pt.pos.x} ${pt.pos.y} Q ${midX} ${midY} ${next.pos.x} ${next.pos.y}`}
              stroke="#17191E"
              strokeWidth={isCurrentArc ? '10' : '8'}
              fill="none"
              strokeLinecap="round"
            />
            <path
              d={`M ${pt.pos.x} ${pt.pos.y} Q ${midX} ${midY} ${next.pos.x} ${next.pos.y}`}
              stroke={arcStroke}
              strokeWidth={isCurrentArc ? '5' : '4'}
              strokeDasharray={isCompletedArc ? undefined : '12 8'}
              fill="none"
              strokeLinecap="round"
            />
            {isCurrentArc && (
              <circle
                cx={midX}
                cy={midY + 24}
                r="7.5"
                fill="#FF6A24"
                stroke="#FAF8F2"
                strokeWidth="2.5"
              />
            )}
          </g>
        );
      })}

      {/* Numbered step waypoint badges */}
      {points.map(({ step, pos }, idx) => {
        const isCompleted = activeStepIndex !== null && idx < activeStepIndex;
        const isActive = activeStepIndex !== null && idx === activeStepIndex;
        const fill = isActive ? '#FF6A24' : isCompleted ? '#D9F04A' : '#FAF8F2';
        return (
          <AccessibleSvgNode
            key={`node-${step.order}`}
            transform={`translate(${pos.x + pos.size * 0.34}, ${pos.y - pos.size * 0.34})`}
            label={`${step.worldSlug} workflow step`}
            onActivate={() => onSelectWorld?.(step.worldSlug)}
          >
            {isActive && (
              <circle
                cx="0"
                cy="0"
                r="22"
                fill="none"
                stroke="#FF6A24"
                strokeWidth="3"
                strokeDasharray="6 4"
              />
            )}
            <circle cx="0" cy="0" r="14" fill={fill} stroke="#17191E" strokeWidth="3" />
            <text
              y="4"
              textAnchor="middle"
              fill="#17191E"
              fontFamily="JetBrains Mono, monospace"
              fontSize="11"
              fontWeight="900"
            >
              {isCompleted ? '✓' : step.order}
            </text>
          </AccessibleSvgNode>
        );
      })}
    </g>
  );
}
