import crypto from 'node:crypto';
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type FunctionDeclaration,
} from '@google/genai';
import {
  UNIVERSE_WORLDS,
} from '@craft/kernel';
import {
  getAnyBellumWorldBySlug,
  isValid99WorldSlug,
} from '@craft/kernel';
import type { CraftDatabase } from './db.ts';

export const GEMINI_SIGNAL_MODEL = 'gemini-4-hydrogen';

export const ALLOWLISTED_AGENT_TOOLS = [
  'create_work_item',
  'handoff_work_item',
  'emit_nexus_pulse',
  'activate_world_addon',
] as const;

export type AllowlistedAgentTool = (typeof ALLOWLISTED_AGENT_TOOLS)[number];

export interface AiSessionRecord {
  id: string;
  workspaceId: string;
  worldSlug: string;
  title: string;
  model: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiMessageRecord {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface AgentProposalRecord {
  id: string;
  workspaceId: string;
  agentPersona: string;
  missionPrompt: string;
  toolName: AllowlistedAgentTool;
  toolArgs: Record<string, unknown>;
  rationale: string;
  status: 'pending' | 'executed' | 'rejected';
  executionResult: string | null;
  createdAt: string;
  decidedAt: string | null;
}

/**
 * Pure validation helper enforcing strict allowlisting and valid World slugs
 * for every tool call proposed by Crew District agents before persistence or execution.
 */
export function validateAgentToolCall(
  toolName: string,
  rawArgs: Record<string, unknown>
): { toolName: AllowlistedAgentTool; args: Record<string, unknown> } {
  if (!ALLOWLISTED_AGENT_TOOLS.includes(toolName as AllowlistedAgentTool)) {
    throw new Error(`Disallowed agent tool "${toolName}".`);
  }

  const name = toolName as AllowlistedAgentTool;

  switch (name) {
    case 'create_work_item': {
      const destinationSlug = String(rawArgs.destinationSlug ?? '').trim();
      const title = String(rawArgs.title ?? '').trim();
      if (!isValid99WorldSlug(destinationSlug)) {
        throw new Error(`Invalid destinationSlug "${destinationSlug}" for create_work_item.`);
      }
      if (!title || title.length > 180) {
        throw new Error('create_work_item requires a non-empty title (<= 180 chars).');
      }
      const allowedKinds = new Set(['task', 'issue', 'note', 'agent-run']);
      const allowedPriorities = new Set(['low', 'normal', 'high', 'urgent']);
      const kind = allowedKinds.has(String(rawArgs.kind)) ? String(rawArgs.kind) : 'task';
      const priority = allowedPriorities.has(String(rawArgs.priority))
        ? String(rawArgs.priority)
        : 'high';
      const assignee =
        typeof rawArgs.assignee === 'string' && rawArgs.assignee.trim()
          ? rawArgs.assignee.trim().slice(0, 80)
          : 'Crew Agent';
      return {
        toolName: name,
        args: { destinationSlug, title, kind, priority, assignee },
      };
    }

    case 'handoff_work_item': {
      const workItemId = String(rawArgs.workItemId ?? '').trim();
      const toWorldSlug = String(rawArgs.toWorldSlug ?? '').trim();
      if (!workItemId) {
        throw new Error('handoff_work_item requires workItemId.');
      }
      if (!isValid99WorldSlug(toWorldSlug)) {
        throw new Error(`Invalid toWorldSlug "${toWorldSlug}" for handoff_work_item.`);
      }
      const note =
        typeof rawArgs.note === 'string' ? rawArgs.note.trim().slice(0, 240) : 'Crew handoff';
      const workflowCode =
        typeof rawArgs.workflowCode === 'string' && /^[A-J]$/i.test(rawArgs.workflowCode.trim())
          ? rawArgs.workflowCode.trim().toUpperCase()
          : 'F';
      return {
        toolName: name,
        args: { workItemId, toWorldSlug, note, workflowCode },
      };
    }

    case 'emit_nexus_pulse': {
      const fromWorldSlug = String(rawArgs.fromWorldSlug ?? '').trim();
      const toWorldSlug = String(rawArgs.toWorldSlug ?? '').trim();
      const summary = String(rawArgs.summary ?? '').trim();
      if (!isValid99WorldSlug(fromWorldSlug) || !isValid99WorldSlug(toWorldSlug)) {
        throw new Error('emit_nexus_pulse requires valid fromWorldSlug and toWorldSlug.');
      }
      if (!summary || summary.length > 260) {
        throw new Error('emit_nexus_pulse requires a non-empty summary (<= 260 chars).');
      }
      const workflowCode =
        typeof rawArgs.workflowCode === 'string' && /^[A-J]$/i.test(rawArgs.workflowCode.trim())
          ? rawArgs.workflowCode.trim().toUpperCase()
          : 'F';
      return {
        toolName: name,
        args: { fromWorldSlug, toWorldSlug, workflowCode, summary },
      };
    }

    case 'activate_world_addon': {
      const worldSlug = String(rawArgs.worldSlug ?? '').trim();
      if (!isValid99WorldSlug(worldSlug)) {
        throw new Error(`Invalid worldSlug "${worldSlug}" for activate_world_addon.`);
      }
      return {
        toolName: name,
        args: { worldSlug },
      };
    }
  }
}

const AGENT_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'create_work_item',
    description: 'Propose creating a new operational work item inside a specific CRAFT World.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        destinationSlug: {
          type: Type.STRING,
          description:
            'Valid CRAFT World slug (e.g. mission-yard, garage, commerce-harbor, supply-yard, guardian-citadel, observatory).',
        },
        title: { type: Type.STRING, description: 'Actionable title for the work item.' },
        kind: {
          type: Type.STRING,
          description: 'One of: task, issue, note, agent-run.',
        },
        priority: {
          type: Type.STRING,
          description: 'One of: low, normal, high, urgent.',
        },
        assignee: { type: Type.STRING, description: 'Suggested owner or agent role.' },
      },
      required: ['destinationSlug', 'title'],
    },
  },
  {
    name: 'emit_nexus_pulse',
    description:
      'Propose emitting a live cross-world Nexus event pulse connecting two CRAFT Worlds.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fromWorldSlug: { type: Type.STRING, description: 'Origin CRAFT World slug.' },
        toWorldSlug: { type: Type.STRING, description: 'Target CRAFT World slug.' },
        workflowCode: { type: Type.STRING, description: 'Workflow code A through J.' },
        summary: { type: Type.STRING, description: 'Short operational event summary.' },
      },
      required: ['fromWorldSlug', 'toWorldSlug', 'summary'],
    },
  },
  {
    name: 'activate_world_addon',
    description: 'Propose activating a dormant CRAFT World blueprint in the current workspace.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        worldSlug: { type: Type.STRING, description: 'Valid CRAFT World slug to activate.' },
      },
      required: ['worldSlug'],
    },
  },
  {
    name: 'handoff_work_item',
    description: 'Propose handing off an existing SQLite work item to another CRAFT World.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        workItemId: { type: Type.STRING, description: 'Exact ID of an existing work item.' },
        toWorldSlug: { type: Type.STRING, description: 'Target CRAFT World slug.' },
        note: { type: Type.STRING, description: 'Short handoff rationale.' },
        workflowCode: { type: Type.STRING, description: 'Workflow code A through J.' },
      },
      required: ['workItemId', 'toWorldSlug'],
    },
  },
];

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error(
      'GEMINI_API_KEY is not set on the server. Configure GEMINI_API_KEY in Settings > Secrets to use live Gemini AI in Signal Tower and Crew District.'
    );
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export class CraftAiService {
  private readonly db: CraftDatabase;

  constructor(db: CraftDatabase) {
    this.db = db;
    this.ensureSchema();
  }

  private ensureSchema(): void {
    const raw = this.db.getRawDb();
    raw.exec(`
      CREATE TABLE IF NOT EXISTS ai_sessions (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        world_slug TEXT NOT NULL,
        title TEXT NOT NULL,
        model TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_messages (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (session_id) REFERENCES ai_sessions(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS agent_proposals (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        agent_persona TEXT NOT NULL,
        mission_prompt TEXT NOT NULL,
        tool_name TEXT NOT NULL,
        tool_args_json TEXT NOT NULL,
        rationale TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('pending', 'executed', 'rejected')),
        execution_result TEXT,
        created_at TEXT NOT NULL,
        decided_at TEXT
      );
    `);
  }

  public isConfigured(): boolean {
    return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
  }

  public listSessions(workspaceId: string): Array<AiSessionRecord & { messages: AiMessageRecord[] }> {
    const raw = this.db.getRawDb();
    const sessions = raw
      .prepare(
        `SELECT id, workspace_id, world_slug, title, model, created_at, updated_at
         FROM ai_sessions
         WHERE workspace_id = ?
         ORDER BY updated_at DESC
         LIMIT 15`
      )
      .all(workspaceId) as Array<{
      id: string;
      workspace_id: string;
      world_slug: string;
      title: string;
      model: string;
      created_at: string;
      updated_at: string;
    }>;

    const selectMsgs = raw.prepare(
      `SELECT id, session_id, role, content, created_at
       FROM ai_messages
       WHERE session_id = ?
       ORDER BY created_at ASC`
    );

    return sessions.map((s) => {
      const msgs = selectMsgs.all(s.id) as Array<{
        id: string;
        session_id: string;
        role: 'user' | 'assistant';
        content: string;
        created_at: string;
      }>;
      return {
        id: s.id,
        workspaceId: s.workspace_id,
        worldSlug: s.world_slug,
        title: s.title,
        model: s.model,
        createdAt: s.created_at,
        updatedAt: s.updated_at,
        messages: msgs.map((m) => ({
          id: m.id,
          sessionId: m.session_id,
          role: m.role,
          content: m.content,
          createdAt: m.created_at,
        })),
      };
    });
  }

  /**
   * Streams a real Gemini 4 Hydrogen response for 07 The Signal Tower, grounded in live SQLite context.
   */
  public async streamSignalTowerPrompt(
    params: {
      workspaceId: string;
      worldSlug: string;
      prompt: string;
      sessionId?: string;
    },
    onChunk: (text: string) => void
  ): Promise<{ sessionId: string; assistantText: string; model: string }> {
    const promptText = params.prompt.trim();
    if (!promptText) {
      throw new Error('Prompt cannot be empty.');
    }

    const ai = createGeminiClient();
    const raw = this.db.getRawDb();
    const now = new Date().toISOString();
    const worldSlug = isValid99WorldSlug(params.worldSlug) ? params.worldSlug : 'signal-tower';
    const world = getAnyBellumWorldBySlug(worldSlug);

    let sessionId = params.sessionId?.trim();
    if (!sessionId) {
      sessionId = `ais-${crypto.randomUUID().slice(0, 8)}`;
      raw
        .prepare(
          `INSERT INTO ai_sessions (id, workspace_id, world_slug, title, model, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          sessionId,
          params.workspaceId,
          worldSlug,
          promptText.slice(0, 64),
          GEMINI_SIGNAL_MODEL,
          now,
          now
        );
    } else {
      raw
        .prepare(`UPDATE ai_sessions SET updated_at = ? WHERE id = ?`)
        .run(now, sessionId);
    }

    // Persist user message
    raw
      .prepare(
        `INSERT INTO ai_messages (id, session_id, role, content, created_at)
         VALUES (?, ?, 'user', ?, ?)`
      )
      .run(`aim-${crypto.randomUUID().slice(0, 8)}`, sessionId, promptText, now);

    // Build compact grounded workspace context from live SQLite tables (99 Bellum)
    const workItems = this.db.listWorkItems(params.workspaceId, worldSlug).slice(0, 8);
    const nexusEvents = this.db.listNexusEvents(params.workspaceId, 6);
    const safeToken = worldSlug.replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').toLowerCase();
    const subModelName = `bellum.${safeToken}`;
    const subLedgerRows = this.db.kernel.getModel(subModelName)
      ? this.db.orm.search(subModelName, { workspaceId: params.workspaceId, limit: 6 })
      : [];

    const systemInstruction = [
      'You are the CRAFT Signal Tower AI Co-Pilot operating inside the 99-Bellum CRAFT Operating Universe (3 Continents, 27 Primary Worlds, 72 Expansion Worlds, 1 Shared Nexus).',
      `Active World Context: ${world ? `${world.number} ${world.name} (${world.category})` : worldSlug}.`,
      world && 'parentWorldSlug' in world ? `Parent Primary World: ${world.parentWorldSlug}.` : '',
      world ? `Owned Entities: ${world.ownedEntities.join(', ')}.` : '',
      subLedgerRows.length > 0
        ? `Live SQLite Ledger Rows (${subLedgerRows.length}): ${subLedgerRows
            .map((r) => `[${String(r.stage ?? '')}] ${String(r.ref_code ?? '')} ${String(r.title ?? '')}`)
            .join('; ')}.`
        : '',
      `Open SQLite Work Items in this World (${workItems.length}): ${
        workItems.map((w) => `[${w.status}/${w.priority}] ${w.title}`).join('; ') || 'None'
      }.`,
      `Recent Nexus Pulses: ${
        nexusEvents.map((e) => `WF-${e.workflowCode}: ${e.summary}`).join('; ') || 'None'
      }.`,
      'Respond clearly, concisely, and operationally using markdown bullets or concrete next actions grounded in the 99-Bellum CRAFT Universe.',
    ]
      .filter(Boolean)
      .join('\n');

    const responseStream = await ai.models.generateContentStream({
      model: GEMINI_SIGNAL_MODEL,
      contents: promptText,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    let fullText = '';
    let failure: Error | null = null;
    try {
      for await (const chunk of responseStream) {
        const piece = chunk.text ?? '';
        if (piece) {
          fullText += piece;
          onChunk(piece);
        }
      }
    } catch (err) {
      failure = err instanceof Error ? err : new Error(String(err));
    }

    const finishedAt = new Date().toISOString();

    // What was written before the failure is kept.
    //
    // It used to be lost: the answer was written only after the stream
    // ended without a failure, so a provider that died half way through
    // left the beginning of the answer in nobody's hands — while the
    // browser had already shown it.
    if (fullText) {
      raw
        .prepare(
          `INSERT INTO ai_messages (id, session_id, role, content, created_at)
           VALUES (?, ?, 'assistant', ?, ?)`
        )
        .run(`aim-${crypto.randomUUID().slice(0, 8)}`, sessionId, fullText, finishedAt);
    }
    raw
      .prepare(`UPDATE ai_sessions SET updated_at = ? WHERE id = ?`)
      .run(finishedAt, sessionId);

    // A failure is reported as a failure.
    if (failure) {
      throw failure;
    }

    // An answer that says nothing is not an answer, and it used to be
    // stored as one — so the interface showed a conversation that had
    // finished, with nothing in it.
    if (!fullText.trim()) {
      throw new Error('The model answered with nothing.');
    }

    return {
      sessionId,
      assistantText: fullText,
      model: GEMINI_SIGNAL_MODEL,
    };
  }

  public listProposals(workspaceId: string): AgentProposalRecord[] {
    const raw = this.db.getRawDb();
    const rows = raw
      .prepare(
        `SELECT id, workspace_id, agent_persona, mission_prompt, tool_name, tool_args_json,
                rationale, status, execution_result, created_at, decided_at
         FROM agent_proposals
         WHERE workspace_id = ?
         ORDER BY created_at DESC
         LIMIT 30`
      )
      .all(workspaceId) as Array<{
      id: string;
      workspace_id: string;
      agent_persona: string;
      mission_prompt: string;
      tool_name: AllowlistedAgentTool;
      tool_args_json: string;
      rationale: string;
      status: 'pending' | 'executed' | 'rejected';
      execution_result: string | null;
      created_at: string;
      decided_at: string | null;
    }>;

    return rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      agentPersona: r.agent_persona,
      missionPrompt: r.mission_prompt,
      toolName: r.tool_name,
      toolArgs: JSON.parse(r.tool_args_json) as Record<string, unknown>,
      rationale: r.rationale,
      status: r.status,
      executionResult: r.execution_result,
      createdAt: r.created_at,
      decidedAt: r.decided_at,
    }));
  }

  /**
   * Uses real Gemini Function Calling (gemini-4-hydrogen) to generate 1–3 structured
   * Crew District agent action proposals held in a Human-in-the-Loop approval gate.
   */
  public async planCrewAgentMission(params: {
    workspaceId: string;
    agentPersona: string;
    missionPrompt: string;
  }): Promise<{ proposals: AgentProposalRecord[]; summary: string }> {
    const missionPrompt = params.missionPrompt.trim();
    if (!missionPrompt) {
      throw new Error('Mission prompt cannot be empty.');
    }

    const ai = createGeminiClient();
    const existingItems = this.db.listWorkItems(params.workspaceId).slice(0, 10);
    const validSlugs = UNIVERSE_WORLDS.map((w) => `${w.slug} (${w.number} ${w.name})`).join(', ');

    const systemInstruction = [
      `You are ${params.agentPersona}, an operational AI agent stationed in 04 The Crew District of CRAFT.`,
      'Analyze the operator mission and propose 1 to 3 concrete tool calls using ONLY the provided function declarations.',
      'Every tool call will be reviewed and approved by a human operator before execution.',
      `Valid CRAFT World slugs: ${validSlugs}.`,
      `Current open work items: ${
        existingItems.map((i) => `${i.id}: "${i.title}" @ ${i.destinationSlug}`).join('; ') || 'None'
      }.`,
    ].join('\n');

    const response = await ai.models.generateContent({
      model: GEMINI_SIGNAL_MODEL,
      contents: missionPrompt,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: AGENT_TOOL_DECLARATIONS }],
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const calls = response.functionCalls ?? [];
    const summary = response.text?.trim() || `Proposed ${calls.length} action(s) for operator review.`;

    if (calls.length === 0) {
      throw new Error(
        `Agent responded without tool proposals: ${summary}. Try specifying a concrete World action (e.g., create a task, emit a Nexus pulse, or activate a World).`
      );
    }

    const raw = this.db.getRawDb();
    const now = new Date().toISOString();
    const created: AgentProposalRecord[] = [];

    for (const call of calls.slice(0, 4)) {
      const validated = validateAgentToolCall(
        String(call.name ?? ''),
        (call.args ?? {}) as Record<string, unknown>
      );
      const id = `agp-${crypto.randomUUID().slice(0, 8)}`;
      const rationale = summary.slice(0, 260);

      raw
        .prepare(
          `INSERT INTO agent_proposals
            (id, workspace_id, agent_persona, mission_prompt, tool_name, tool_args_json, rationale, status, execution_result, created_at, decided_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', NULL, ?, NULL)`
        )
        .run(
          id,
          params.workspaceId,
          params.agentPersona,
          missionPrompt,
          validated.toolName,
          JSON.stringify(validated.args),
          rationale,
          now
        );

      created.push({
        id,
        workspaceId: params.workspaceId,
        agentPersona: params.agentPersona,
        missionPrompt,
        toolName: validated.toolName,
        toolArgs: validated.args,
        rationale,
        status: 'pending',
        executionResult: null,
        createdAt: now,
        decidedAt: null,
      });
    }

    return { proposals: created, summary };
  }

  /**
   * Executes an approved proposal against the real SQLite database and marks it executed.
   */
  public approveProposal(
    proposalId: string,
    workspaceId?: string
  ): AgentProposalRecord {
    const raw = this.db.getRawDb();
    const row = raw
      .prepare(
        `SELECT id, workspace_id, agent_persona, mission_prompt, tool_name, tool_args_json,
                rationale, status, execution_result, created_at, decided_at
         FROM agent_proposals WHERE id = ? AND (? IS NULL OR workspace_id = ?)`
      )
      .get(proposalId, workspaceId ?? null, workspaceId ?? null) as
      | {
          id: string;
          workspace_id: string;
          agent_persona: string;
          mission_prompt: string;
          tool_name: string;
          tool_args_json: string;
          rationale: string;
          status: 'pending' | 'executed' | 'rejected';
          execution_result: string | null;
          created_at: string;
          decided_at: string | null;
        }
      | undefined;

    if (!row) {
      throw new Error(`Proposal "${proposalId}" not found.`);
    }
    if (row.status !== 'pending') {
      throw new Error(`Proposal "${proposalId}" is already ${row.status}.`);
    }

    const parsedArgs = JSON.parse(row.tool_args_json) as Record<string, unknown>;
    const validated = validateAgentToolCall(row.tool_name, parsedArgs);
    let executionResult = '';

    switch (validated.toolName) {
      case 'create_work_item': {
        const item = this.db.createWorkItem({
          workspaceId: row.workspace_id,
          destinationSlug: String(validated.args.destinationSlug),
          title: String(validated.args.title),
          kind: validated.args.kind as 'task' | 'issue' | 'note' | 'agent-run',
          priority: validated.args.priority as 'low' | 'normal' | 'high' | 'urgent',
          assignee: String(validated.args.assignee ?? row.agent_persona),
        });
        executionResult = `Created work item ${item.id} ("${item.title}") in ${item.destinationSlug}.`;
        break;
      }
      case 'handoff_work_item': {
        const res = this.db.handoffWorkItem(
          String(validated.args.workItemId),
          String(validated.args.toWorldSlug),
          {
            workspaceId: row.workspace_id,
            note: String(validated.args.note ?? ''),
            workflowCode: String(validated.args.workflowCode ?? 'F'),
          }
        );
        if (!res) {
          throw new Error(`Work item "${validated.args.workItemId}" not found for handoff.`);
        }
        executionResult = `Handed off ${res.item.id} → ${res.item.destinationSlug}.`;
        break;
      }
      case 'emit_nexus_pulse': {
        const ev = this.db.emitNexusEvent({
          workspaceId: row.workspace_id,
          fromWorldSlug: String(validated.args.fromWorldSlug),
          toWorldSlug: String(validated.args.toWorldSlug),
          workflowCode: String(validated.args.workflowCode ?? 'F'),
          eventType: 'agent.approved_pulse',
          summary: String(validated.args.summary),
        });
        executionResult = `Emitted Nexus pulse ${ev.id} (${ev.fromWorldSlug} → ${ev.toWorldSlug}).`;
        break;
      }
      case 'activate_world_addon': {
        const slug = String(validated.args.worldSlug);
        const settings = this.db.getWorkspaceSettings(row.workspace_id);
        // The world is looked for in both lists.
        //
        // Only the primary worlds were looked for, so the world of an
        // expansion was never found — and the change was made anyway,
        // which for a world that was already on meant turning it off.
        const alreadyActive =
          settings.enabledWorlds.includes(slug) ||
          (settings.enabledSubWorlds ?? []).includes(slug);
        if (!alreadyActive) {
          this.db.toggleWorldAddon(row.workspace_id, slug);
          executionResult = `Activated World blueprint "${slug}" in workspace.`;
        } else {
          executionResult = `World blueprint "${slug}" was already active.`;
        }
        break;
      }
    }

    const now = new Date().toISOString();
    raw
      .prepare(
        `UPDATE agent_proposals
         SET status = 'executed', execution_result = ?, decided_at = ?
         WHERE id = ?`
      )
      .run(executionResult, now, proposalId);

    return {
      id: row.id,
      workspaceId: row.workspace_id,
      agentPersona: row.agent_persona,
      missionPrompt: row.mission_prompt,
      toolName: validated.toolName,
      toolArgs: validated.args,
      rationale: row.rationale,
      status: 'executed',
      executionResult,
      createdAt: row.created_at,
      decidedAt: now,
    };
  }

  public rejectProposal(
    proposalId: string,
    workspaceId?: string
  ): AgentProposalRecord {
    const raw = this.db.getRawDb();
    const now = new Date().toISOString();
    const res = raw
      .prepare(
        `UPDATE agent_proposals
         SET status = 'rejected', execution_result = 'Rejected by human operator.', decided_at = ?
         WHERE id = ? AND status = 'pending'`
      )
      .run(now, proposalId);

    if (res.changes === 0) {
      throw new Error(`Pending proposal "${proposalId}" not found.`);
    }

    const updated = this.listProposals('ws-studio-zero').find((p) => p.id === proposalId);
    if (updated) return updated;

    const row = raw
      .prepare(
        `SELECT id, workspace_id, agent_persona, mission_prompt, tool_name, tool_args_json,
                rationale, status, execution_result, created_at, decided_at
         FROM agent_proposals WHERE id = ? AND (? IS NULL OR workspace_id = ?)`
      )
      .get(proposalId, workspaceId ?? null, workspaceId ?? null) as {
      id: string;
      workspace_id: string;
      agent_persona: string;
      mission_prompt: string;
      tool_name: AllowlistedAgentTool;
      tool_args_json: string;
      rationale: string;
      status: 'rejected';
      execution_result: string;
      created_at: string;
      decided_at: string;
    };

    return {
      id: row.id,
      workspaceId: row.workspace_id,
      agentPersona: row.agent_persona,
      missionPrompt: row.mission_prompt,
      toolName: row.tool_name,
      toolArgs: JSON.parse(row.tool_args_json) as Record<string, unknown>,
      rationale: row.rationale,
      status: row.status,
      executionResult: row.execution_result,
      createdAt: row.created_at,
      decidedAt: row.decided_at,
    };
  }
}
