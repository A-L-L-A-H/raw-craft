import { GoogleGenAI, Type, type Content, type FunctionDeclaration } from '@google/genai';

export type DualProviderId = 'gemini' | 'openai-compatible';

export interface DualToolSpec {
  name: string;
  description: string;
  properties: Record<string, { type: 'string' | 'number' | 'boolean'; description: string }>;
  required?: string[];
}

export interface NormalizedToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface DualTurnMessage {
  role: 'user' | 'assistant' | 'tool';
  text?: string;
  toolCalls?: NormalizedToolCall[];
  toolCallId?: string;
  toolName?: string;
  toolResult?: Record<string, unknown>;
  rawGeminiContent?: Content;
}

export interface DualTurnResponse {
  text: string;
  toolCalls: NormalizedToolCall[];
  tokenCount: number;
  rawGeminiContent?: Content;
}

export interface ProviderStatusInfo {
  id: DualProviderId;
  label: string;
  model: string;
  configured: boolean;
  endpoint: string;
  note: string;
}

export const GEMINI_CODING_MODEL = 'gemini-4-hydrogen';

/**
 * How long the OpenAI-compatible upstream is given to answer, and how often
 * it is asked again.
 *
 * The request used to have no deadline at all, so an upstream that accepted
 * the connection and never answered held the whole session open, one turn
 * after another.
 */
const OPENAI_COMPATIBLE_TIMEOUT_MS = 120_000;
const OPENAI_COMPATIBLE_MAX_ATTEMPTS = 3;
const OPENAI_COMPATIBLE_RETRY_DELAY_MS = 1_500;

function getOpenAiBaseUrl(): string {
  return (process.env.CRAFT_OPENAI_BASE_URL ?? '').trim().replace(/\/+$/, '');
}

function getOpenAiModel(): string {
  return (process.env.CRAFT_OPENAI_MODEL ?? 'qwen2.5-coder:14b').trim();
}

export function getDualProvidersStatus(): ProviderStatusInfo[] {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const openAiBaseUrl = getOpenAiBaseUrl();
  const openAiConfigured = openAiBaseUrl.length > 0;

  return [
    {
      id: 'gemini',
      label: 'Gemini 4 Hydrogen',
      model: GEMINI_CODING_MODEL,
      configured: geminiConfigured,
      endpoint: 'Google GenAI Server SDK',
      note: geminiConfigured
        ? 'Server-side GEMINI_API_KEY active.'
        : 'Set GEMINI_API_KEY on server to run autonomous Gemini coding sessions.',
    },
    {
      id: 'openai-compatible',
      label: 'OpenAI-Compatible (Local / Custom)',
      model: getOpenAiModel(),
      configured: openAiConfigured,
      endpoint: openAiBaseUrl || 'Unconfigured (set CRAFT_OPENAI_BASE_URL, e.g. http://localhost:11434/v1)',
      note: openAiConfigured
        ? `Connected to ${openAiBaseUrl} (${getOpenAiModel()}).`
        : 'Set CRAFT_OPENAI_BASE_URL (Ollama / LM Studio / vLLM) on server for 100% local LLM coding.',
    },
  ];
}

function toGeminiDeclarations(tools: DualToolSpec[]): FunctionDeclaration[] {
  return tools.map((t) => ({
    name: t.name,
    description: t.description,
    parameters: {
      type: Type.OBJECT,
      properties: Object.fromEntries(
        Object.entries(t.properties).map(([k, v]) => [
          k,
          {
            type: v.type === 'number' ? Type.NUMBER : v.type === 'boolean' ? Type.BOOLEAN : Type.STRING,
            description: v.description,
          },
        ])
      ),
      required: t.required,
    },
  }));
}

function toOpenAiTools(tools: DualToolSpec[]) {
  return tools.map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: {
        type: 'object',
        properties: Object.fromEntries(
          Object.entries(t.properties).map(([k, v]) => [
            k,
            { type: v.type, description: v.description },
          ])
        ),
        required: t.required ?? [],
      },
    },
  }));
}

/**
 * Executes a single tool-calling turn against either Gemini 4 Hydrogen OR
 * an OpenAI-Compatible Chat Completions endpoint (Ollama, LM Studio, vLLM, etc.).
 * Never fabricates fake LLM output when credentials/endpoints are missing or failing.
 */
export async function executeDualProviderTurn(input: {
  provider: DualProviderId;
  systemInstruction: string;
  history: DualTurnMessage[];
  tools: DualToolSpec[];
}): Promise<DualTurnResponse> {
  if (input.provider === 'gemini') {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error(
        'GEMINI_API_KEY is not configured on the server. Switch to OpenAI-Compatible (CRAFT_OPENAI_BASE_URL) or run Deterministic Local Sandbox.'
      );
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const contents: Content[] = [];
    for (const msg of input.history) {
      if (msg.rawGeminiContent) {
        contents.push(msg.rawGeminiContent);
      } else if (msg.role === 'user') {
        contents.push({ role: 'user', parts: [{ text: msg.text ?? '' }] });
      } else if (msg.role === 'tool' && msg.toolName) {
        contents.push({
          role: 'user',
          parts: [
            {
              functionResponse: {
                id: msg.toolCallId,
                name: msg.toolName,
                response: msg.toolResult ?? {},
              },
            },
          ],
        });
      } else if (msg.role === 'assistant' && msg.text) {
        contents.push({ role: 'model', parts: [{ text: msg.text }] });
      }
    }

    const response = await ai.models.generateContent({
      model: GEMINI_CODING_MODEL,
      contents,
      config: {
        systemInstruction: input.systemInstruction,
        tools: [{ functionDeclarations: toGeminiDeclarations(input.tools) }],
      },
    });

    const calls: NormalizedToolCall[] = (response.functionCalls ?? []).map((fc, idx) => ({
      id: fc.id ?? `gem_call_${idx}_${Date.now()}`,
      name: fc.name ?? '',
      args: (fc.args ?? {}) as Record<string, unknown>,
    }));

    return {
      text: response.text?.trim() ?? '',
      toolCalls: calls,
      // The count of the tokens is the one the provider reported.
      //
      // It used to be a number of its own when the provider reported
      // none — so the count of the tokens of a turn was a number that
      // was never measured, and the dashboard of the workspace showed it
      // as if it had been.
      tokenCount: response.usageMetadata?.totalTokenCount ?? 0,
      rawGeminiContent: response.candidates?.[0]?.content,
    };
  }

  // OpenAI-Compatible Provider (Ollama / LM Studio / vLLM / OpenAI-compatible server)
  const baseUrl = getOpenAiBaseUrl();
  if (!baseUrl) {
    throw new Error(
      'CRAFT_OPENAI_BASE_URL is not configured on the server. Set e.g. CRAFT_OPENAI_BASE_URL=http://localhost:11434/v1 for local Ollama or LM Studio.'
    );
  }
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(`${baseUrl}/chat/completions`);
  } catch {
    throw new Error(`Invalid CRAFT_OPENAI_BASE_URL: '${baseUrl}'.`);
  }
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new Error('CRAFT_OPENAI_BASE_URL must use http:// or https://.');
  }

  const openAiMessages: Array<Record<string, unknown>> = [
    { role: 'system', content: input.systemInstruction },
  ];

  for (const msg of input.history) {
    if (msg.role === 'user') {
      openAiMessages.push({ role: 'user', content: msg.text ?? '' });
    } else if (msg.role === 'assistant') {
      openAiMessages.push({
        role: 'assistant',
        content: msg.text || null,
        ...(msg.toolCalls?.length
          ? {
              tool_calls: msg.toolCalls.map((tc) => ({
                id: tc.id,
                type: 'function',
                function: {
                  name: tc.name,
                  arguments: JSON.stringify(tc.args),
                },
              })),
            }
          : {}),
      });
    } else if (msg.role === 'tool') {
      openAiMessages.push({
        role: 'tool',
        tool_call_id: msg.toolCallId ?? 'tool_call',
        name: msg.toolName ?? 'tool',
        content: JSON.stringify(msg.toolResult ?? {}),
      });
    }
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const apiKey = process.env.CRAFT_OPENAI_API_KEY?.trim();
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const body = JSON.stringify({
    model: getOpenAiModel(),
    messages: openAiMessages,
    tools: toOpenAiTools(input.tools),
    tool_choice: 'auto',
  });

  // The upstream is given a deadline and a few attempts, so a server that
  // accepts the connection but never answers cannot hang the whole session.
  const attempts = OPENAI_COMPATIBLE_MAX_ATTEMPTS;
  let res: Response | null = null;
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      res = await fetch(parsedUrl.toString(), {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(OPENAI_COMPATIBLE_TIMEOUT_MS),
      });
      break;
    } catch (err) {
      lastError = err;
      if (attempt === attempts) break;
      // A short pause before the next attempt, so a struggling upstream is not
      // hammered.
      await new Promise((resolve) => setTimeout(resolve, OPENAI_COMPATIBLE_RETRY_DELAY_MS));
    }
  }

  if (!res) {
    const detail = lastError instanceof Error ? lastError.message : String(lastError);
    throw new Error(
      `OpenAI-Compatible upstream did not answer after ${attempts} attempts: ${detail.slice(0, 260)}`
    );
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `OpenAI-Compatible upstream error (${res.status}): ${errText.slice(0, 260) || res.statusText}`
    );
  }

  const data = (await res.json()) as {
    choices?: Array<{
      message?: {
        content?: string | null;
        tool_calls?: Array<{
          id?: string;
          function?: { name?: string; arguments?: string };
        }>;
      };
    }>;
    usage?: { total_tokens?: number };
  };

  const choiceMsg = data.choices?.[0]?.message;
  const hasContent = typeof choiceMsg?.content === 'string' && choiceMsg.content.trim().length > 0;
  const hasToolCalls = (choiceMsg?.tool_calls ?? []).length > 0;
  if (!hasContent && !hasToolCalls) {
    // A successful response that carries neither text nor a tool call is not
    // an answer, so it must not be recorded as a completed turn.
    throw new Error(
      'OpenAI-Compatible upstream returned no content and no tool call.'
    );
  }

  const toolCalls: NormalizedToolCall[] = (choiceMsg?.tool_calls ?? []).map((tc, idx) => {    let parsedArgs: Record<string, unknown> = {};
    try {
      parsedArgs = tc.function?.arguments ? (JSON.parse(tc.function.arguments) as Record<string, unknown>) : {};
    } catch {
      parsedArgs = {};
    }
    return {
      id: tc.id ?? `oai_call_${idx}_${Date.now()}`,
      name: tc.function?.name ?? '',
      args: parsedArgs,
    };
  });

  return {
    text: (choiceMsg?.content ?? '').trim(),
    toolCalls,
    // The count of the tokens is the one the provider reported.
    //
    // It used to be a number of its own when the provider reported none
    // — so the count of the tokens of a turn was a number that was never
    // measured.
    tokenCount: data.usage?.total_tokens ?? 0,
  };
}
