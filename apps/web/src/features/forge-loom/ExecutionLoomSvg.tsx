import type { CodingAgentSessionDto, CodingAgentStatusDto } from '@craft/sdk';
import { AccessibleSvgNode } from '@craft/ui';

interface LiveEventItem {
  type: string;
  sessionId: string;
  timestamp: string;
  data: Record<string, unknown>;
}

interface ExecutionLoomSvgProps {
  session: CodingAgentSessionDto | null;
  subAgents: CodingAgentStatusDto['subAgents'];
  selectedRole: string | null;
  onSelectRole: (role: string) => void;
  liveEvents: LiveEventItem[];
  sseConnected: boolean;
}

const SUBAGENT_Y: Record<string, number> = {
  architect: 42,
  coder: 102,
  reviewer: 162,
  verifier: 222,
};

export function ExecutionLoomSvg({
  session,
  subAgents,
  selectedRole,
  onSelectRole,
  liveEvents,
  sseConnected,
}: ExecutionLoomSvgProps) {
  const executedRoles = new Map<string, { status: string; durationMs: number; tools: number }>();
  for (const run of session?.subAgentRuns ?? []) {
    executedRoles.set(run.role, {
      status: run.status,
      durationMs: run.durationMs,
      tools: run.toolCallsCount,
    });
  }

  const hasPatches = (session?.stagedPatchIds?.length ?? 0) > 0;
  const isCompleted = session?.status === 'completed' || session?.status === 'needs_approval';
  const isFailed = session?.status === 'failed';
  const latestEvent = liveEvents[0];

  const getNodeStroke = (role: string) => {
    const run = executedRoles.get(role);
    if (selectedRole === role) return 'var(--craft-accent)';
    if (run?.status === 'completed') return 'var(--craft-status-pass)';
    if (run?.status === 'failed') return 'var(--craft-status-fail)';
    return 'var(--craft-border)';
  };

  return (
    <div
      data-testid="forge-loom-execution-dag"
      className="border border-[var(--craft-border)] bg-[var(--craft-surface)]"
    >
      <div className="px-3.5 py-2 border-b border-[var(--craft-hairline)] bg-[var(--craft-surface-alt)] flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px]">
        <span className="font-bold uppercase tracking-[0.12em] text-[var(--craft-text)]">
          LIVE EXECUTION DAG LOOM · NEURAL DRAFTING TABLE
        </span>
        <span className="text-[var(--craft-muted)]">
          SSE STREAM:{' '}
          <strong className={sseConnected ? 'text-[var(--craft-status-pass)]' : 'text-signal'}>
            {sseConnected ? 'CONNECTED' : 'STANDBY'}
          </strong>
          {latestEvent ? ` · LAST: ${latestEvent.type}` : ''}
        </span>
      </div>

      <div className="p-2.5">
        <svg
          viewBox="0 0 920 264"
          className="w-full h-auto block"
          role="img"
          aria-label="CRAFT Forge Loom Execution DAG"
        >
          <defs>
            <pattern id="loomGrid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="var(--craft-hairline)"
                strokeWidth="0.7"
                opacity="0.65"
              />
            </pattern>
            <marker
              id="loomArrow"
              markerWidth="7"
              markerHeight="7"
              refX="6"
              refY="3.5"
              orient="auto"
            >
              <polygon points="0 0, 7 3.5, 0 7" fill="var(--craft-accent)" />
            </marker>
            <marker
              id="loomArrowMuted"
              markerWidth="7"
              markerHeight="7"
              refX="6"
              refY="3.5"
              orient="auto"
            >
              <polygon points="0 0, 7 3.5, 0 7" fill="var(--craft-muted)" opacity="0.65" />
            </marker>
          </defs>

          <rect x="0" y="0" width="920" height="264" fill="url(#loomGrid)" />

          {/* Edges: Orchestrator -> 4 Sub-Agents */}
          {(['architect', 'coder', 'reviewer', 'verifier'] as const).map((role) => {
            const y = SUBAGENT_Y[role];
            const active = executedRoles.has(role);
            return (
              <path
                key={`edge-in-${role}`}
                d={`M 164 132 C 218 132, 224 ${y}, 276 ${y}`}
                fill="none"
                stroke={active ? 'var(--craft-accent)' : 'var(--craft-border)'}
                strokeWidth={active ? 2 : 1.2}
                strokeDasharray={active ? undefined : '4 4'}
                markerEnd={active ? 'url(#loomArrow)' : 'url(#loomArrowMuted)'}
              />
            );
          })}

          {/* Edges: 4 Sub-Agents -> Policy Guard Seal */}
          {(['architect', 'coder', 'reviewer', 'verifier'] as const).map((role) => {
            const y = SUBAGENT_Y[role];
            const active = executedRoles.has(role);
            return (
              <path
                key={`edge-out-${role}`}
                d={`M 454 ${y} C 498 ${y}, 504 132, 546 132`}
                fill="none"
                stroke={active ? 'var(--craft-accent)' : 'var(--craft-border)'}
                strokeWidth={active ? 1.8 : 1}
                strokeDasharray={active ? undefined : '3 4'}
                markerEnd={active ? 'url(#loomArrow)' : 'url(#loomArrowMuted)'}
              />
            );
          })}

          {/* Edges: Policy Seal -> HITL & Auto-Verify -> Rollback Anchor */}
          <line
            x1="674"
            y1="132"
            x2="710"
            y2="132"
            stroke={hasPatches || isCompleted ? 'var(--craft-accent)' : 'var(--craft-border)'}
            strokeWidth={hasPatches || isCompleted ? 2 : 1.2}
            markerEnd={hasPatches || isCompleted ? 'url(#loomArrow)' : 'url(#loomArrowMuted)'}
          />
          <line
            x1="802"
            y1="164"
            x2="802"
            y2="196"
            stroke={isCompleted ? 'var(--craft-status-pass)' : 'var(--craft-border)'}
            strokeWidth={1.5}
            strokeDasharray="3 3"
          />

          {/* Node 1: Lead Orchestrator */}
          <g transform="translate(18, 92)">
            <rect
              width="146"
              height="80"
              fill="var(--craft-surface-alt)"
              stroke={session ? 'var(--craft-accent)' : 'var(--craft-border)'}
              strokeWidth={session ? 2 : 1.2}
            />
            <text
              x="12"
              y="22"
              fill="var(--craft-accent)"
              fontSize="9.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              01 · ORCHESTRATOR
            </text>
            <text
              x="12"
              y="42"
              fill="var(--craft-text)"
              fontSize="12"
              fontWeight="800"
              fontFamily="Bricolage Grotesque, sans-serif"
            >
              Forge Loom Lead
            </text>
            <text
              x="12"
              y="62"
              fill="var(--craft-muted)"
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
            >
              {session ? `${session.provider ?? 'local'} · ${session.durationMs}ms` : 'Ready to dispatch'}
            </text>
          </g>

          {/* Nodes 2-5: Specialized Sub-Agents (Clickable) */}
          {(['architect', 'coder', 'reviewer', 'verifier'] as const).map((role) => {
            const y = SUBAGENT_Y[role] - 24;
            const info = subAgents.find((s) => s.role === role);
            const run = executedRoles.get(role);
            const isSelected = selectedRole === role;
            return (
              <AccessibleSvgNode
                key={role}
                transform={`translate(278, ${y})`}
                label={`${role} sub-agent`}
                onActivate={() => onSelectRole(role)}
              >
                <rect
                  width="176"
                  height="48"
                  fill={isSelected ? 'var(--craft-surface-alt)' : 'var(--craft-surface)'}
                  stroke={getNodeStroke(role)}
                  strokeWidth={isSelected || run ? 2 : 1.1}
                />
                <text
                  x="10"
                  y="18"
                  fill={run ? 'var(--craft-accent)' : 'var(--craft-text)'}
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {role.toUpperCase()}
                </text>
                <text
                  x="166"
                  y="18"
                  textAnchor="end"
                  fill={run?.status === 'failed' ? 'var(--craft-status-fail)' : run ? 'var(--craft-status-pass)' : 'var(--craft-muted)'}
                  fontSize="9"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {run ? `${run.status.toUpperCase()} · ${run.durationMs}ms` : info?.readOnly ? 'READ-ONLY' : 'STAGED DIFF'}
                </text>
                <text
                  x="10"
                  y="36"
                  fill="var(--craft-muted)"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {(info?.mountedSkills?.length ?? 0)} skills · {(info?.mountedMcpServers?.length ?? 0)} MCP
                </text>
              </AccessibleSvgNode>
            );
          })}

          {/* Node 6: Policy Guard Seal */}
          <g transform="translate(548, 92)">
            <rect
              width="126"
              height="80"
              fill="var(--craft-surface-alt)"
              stroke={isFailed ? 'var(--craft-status-fail)' : 'var(--craft-accent)'}
              strokeWidth="1.5"
            />
            <text
              x="10"
              y="22"
              fill="var(--craft-accent)"
              fontSize="9.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              03 · POLICY GUARD
            </text>
            <text
              x="10"
              y="42"
              fill="var(--craft-text)"
              fontSize="11.5"
              fontWeight="800"
              fontFamily="Bricolage Grotesque, sans-serif"
            >
              Rules-as-Code
            </text>
            <text
              x="10"
              y="62"
              fill="var(--craft-muted)"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              Globs + Diff Ceiling
            </text>
          </g>

          {/* Node 7: HITL Gate & Auto-Verify */}
          <g transform="translate(712, 84)">
            <rect
              width="186"
              height="80"
              fill="var(--craft-surface)"
              stroke={hasPatches ? 'var(--craft-accent)' : isCompleted ? 'var(--craft-status-pass)' : 'var(--craft-border)'}
              strokeWidth={hasPatches || isCompleted ? 2 : 1.2}
            />
            <text
              x="10"
              y="22"
              fill="var(--craft-accent)"
              fontSize="9.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              04 · HITL + AUTO-VERIFY
            </text>
            <text
              x="10"
              y="42"
              fill="var(--craft-text)"
              fontSize="11.5"
              fontWeight="800"
              fontFamily="Bricolage Grotesque, sans-serif"
            >
              Split Diff &amp; Gates
            </text>
            <text
              x="10"
              y="62"
              fill="var(--craft-muted)"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              {hasPatches
                ? `${session?.stagedPatchIds.length} patch(es) staged`
                : isCompleted
                  ? 'Verified · Zero Drift'
                  : 'Awaiting staged diff'}
            </text>
          </g>

          {/* Node 8: Rollback Anchor */}
          <g transform="translate(712, 196)">
            <rect
              width="186"
              height="48"
              fill="var(--craft-surface-alt)"
              stroke="var(--craft-border)"
              strokeWidth="1.2"
            />
            <text
              x="10"
              y="19"
              fill="var(--craft-text)"
              fontSize="9.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              05 · SQLITE SNAPSHOT ANCHOR
            </text>
            <text
              x="10"
              y="36"
              fill="var(--craft-muted)"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              1-Click / Auto-Rollback Safe
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
}
