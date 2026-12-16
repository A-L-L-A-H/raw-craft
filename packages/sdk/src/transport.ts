import type {
  CraftSdkConfig,
  CraftStreamSubscription,
  CraftValidationIssue,
} from './types.ts';

export class CraftApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly route: string;
  readonly issues: CraftValidationIssue[];

  constructor(params: {
    message: string;
    status: number;
    code?: string;
    route: string;
    issues?: CraftValidationIssue[];
  }) {
    super(params.message);
    this.name = 'CraftApiError';
    this.status = params.status;
    this.code = params.code ?? `HTTP_${params.status}`;
    this.route = params.route;
    this.issues = params.issues ?? [];
  }
}

export function normalizeBaseUrl(baseUrl?: string): string {
  if (!baseUrl) return '';
  return baseUrl.replace(/\/+$/, '');
}

export function normalizePrefix(prefix?: string): string {
  if (prefix === undefined) return '/api/control-plane';
  const trimmed = prefix.replace(/\/+$/, '');
  if (!trimmed) return '';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

export class CraftTransport {
  private readonly baseUrl: string;
  private readonly controlPlanePrefix: string;
  private readonly tokenProvider?: () => string | null | undefined;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly onUnauthorized?: () => void;
  private readonly eventSourceImpl?: typeof EventSource;
  /** Strictly memory-only Bearer session token (never written to localStorage/sessionStorage). */
  private memoryToken: string | null = null;

  constructor(config?: CraftSdkConfig) {
    this.baseUrl = normalizeBaseUrl(config?.baseUrl);
    this.controlPlanePrefix = normalizePrefix(config?.controlPlanePrefix);
    this.tokenProvider = config?.tokenProvider;
    this.fetchImpl = config?.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
    this.timeoutMs = config?.timeoutMs ?? 30_000;
    this.onUnauthorized = config?.onUnauthorized;
    this.eventSourceImpl = config?.eventSourceImpl;
  }

  setToken(token: string | null): void {
    this.memoryToken = token;
  }

  getToken(): string | null {
    const provided = this.tokenProvider?.();
    if (provided !== undefined && provided !== null) return provided;
    return this.memoryToken;
  }

  resolveUrl(path: string): string {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    return `${this.baseUrl}${normalized}`;
  }

  /**
   * The address of a stream, with the token of the caller in it.
   *
   * A stream is opened by the browser, and the browser cannot name the
   * caller — an `EventSource` sends no header of its own. So the token
   * travels in the address, the way it travels in the address of the
   * authorization of the OAuth flow.
   *
   * It used to travel nowhere — so a stream could not be opened at all
   * by a browser, and the caller had to be a program that could name
   * itself.
   */
  resolveStreamUrl(path: string): string {
    const separator = path.includes('?') ? '&' : '?';
    const token = this.getToken();
    if (!token) return this.resolveUrl(path);
    return this.resolveUrl(`${path}${separator}access_token=${encodeURIComponent(token)}`);
  }

  resolveControlPlaneUrl(cpPath: string): string {
    const normalized = cpPath.startsWith('/') ? cpPath : `/${cpPath}`;
    return `${this.baseUrl}${this.controlPlanePrefix}${normalized}`;
  }

  /**
   * The address of a stream of the control plane, with the token of the
   * caller in it.
   *
   * A stream is opened by the browser, and the browser cannot name the
   * caller — an `EventSource` sends no header of its own. So the token
   * travels in the address, the way it travels in the address of the
   * authorization of the OAuth flow.
   */
  resolveControlPlaneStreamUrl(cpPath: string): string {
    const separator = cpPath.includes('?') ? '&' : '?';
    const token = this.getToken();
    if (!token) return this.resolveControlPlaneUrl(cpPath);
    return this.resolveControlPlaneUrl(`${cpPath}${separator}access_token=${encodeURIComponent(token)}`);
  }

  private buildHeaders(initHeaders?: HeadersInit, overrideBearer?: string): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const token = overrideBearer ?? this.getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (initHeaders) {
      if (initHeaders instanceof Headers) {
        initHeaders.forEach((value, key) => {
          headers[key] = value;
        });
      } else if (Array.isArray(initHeaders)) {
        for (const [key, value] of initHeaders) {
          headers[key] = value;
        }
      } else {
        Object.assign(headers, initHeaders);
      }
    }
    return headers;
  }

  private async executeFetch(url: string, init?: RequestInit): Promise<Response> {
    try {
      if (!this.timeoutMs || this.timeoutMs <= 0 || init?.signal) {
        return await this.fetchImpl(url, init);
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        return await this.fetchImpl(url, { ...init, signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      // A network failure and a timeout are errors the caller can read.
      //
      // They used to be the raw error of the language, so a caller that
      // catches the error of the client — which carries the status and the
      // code — missed the most common failure of all.
      throw this.toCraftError(err, url);
    }
  }

  /**
   * The error of the client, out of whatever the language threw.
   *
   * A network that is not there and a wait that ran out are both a
   * failure of the request, and the caller reads them the same way it
   * reads every other failure.
   */
  private toCraftError(err: unknown, route: string): CraftApiError {
    if (err instanceof CraftApiError) return err;

    const name = err instanceof Error ? err.name : '';
    const message = err instanceof Error ? err.message : String(err);

    if (name === 'AbortError' || /abort/i.test(message)) {
      return new CraftApiError({
        message: `The request timed out after ${this.timeoutMs}ms.`,
        status: 408,
        code: 'REQUEST_TIMEOUT',
        route,
      });
    }

    return new CraftApiError({
      message: `The server could not be reached: ${message}`,
      status: 0,
      code: 'NETWORK_ERROR',
      route,
    });
  }

  /**
   * The body of an answer that carries JSON.
   *
   * An answer with nothing in it — the 204 of a change that has been
   * made — is not an error, and a body that is not JSON is an error the
   * caller can read.
   */
  private async parseJson<T>(res: Response, route: string): Promise<T> {
    if (res.status === 204 || res.status === 205) {
      return undefined as T;
    }

    const text = await res.text();
    if (!text.trim()) {
      return undefined as T;
    }

    try {
      return JSON.parse(text) as T;
    } catch {
      throw new CraftApiError({
        message: `The server answered with something that is not JSON (${res.status}).`,
        status: res.status,
        code: 'INVALID_JSON_RESPONSE',
        route,
      });
    }
  }

  private async parseError(res: Response, route: string): Promise<CraftApiError> {
    let message = `Request failed (${res.status})`;
    let code = `HTTP_${res.status}`;
    let issues: CraftValidationIssue[] = [];

    try {
      const body = (await res.json()) as {
        error?: string;
        message?: string;
        code?: string;
        issues?: Array<{ path?: unknown; message?: unknown; code?: unknown }>;
      };
      if (typeof body.error === 'string' && body.error.trim()) {
        message = body.error;
      } else if (typeof body.message === 'string' && body.message.trim()) {
        message = body.message;
      }
      if (typeof body.code === 'string' && body.code.trim()) {
        code = body.code;
      }
      if (Array.isArray(body.issues)) {
        issues = body.issues.map((issue) => ({
          path: Array.isArray(issue.path)
            ? issue.path.map(String).join('.')
            : typeof issue.path === 'string'
              ? issue.path
              : '',
          message: typeof issue.message === 'string' ? issue.message : 'Invalid field value',
          code: typeof issue.code === 'string' ? issue.code : undefined,
        }));
      }
    } catch {
      // Response body was not JSON; preserve sanitized status message.
    }

    if (res.status === 401) {
      this.onUnauthorized?.();
    }

    return new CraftApiError({ message, status: res.status, code, route, issues });
  }

  async requestJson<T>(
    path: string,
    init?: RequestInit & { bearerToken?: string }
  ): Promise<T> {
    const url = this.resolveUrl(path);
    const { bearerToken, ...rest } = init ?? {};
    const res = await this.executeFetch(url, {
      ...rest,
      headers: this.buildHeaders(rest.headers, bearerToken),
    });
    if (!res.ok) {
      throw await this.parseError(res, path);
    }
    return await this.parseJson<T>(res, path);
  }

  /**
   * Fetches a route that answers with text rather than with JSON, such as the
   * generated API documentation.
   */
  async requestText(
    path: string,
    init?: RequestInit & { bearerToken?: string }
  ): Promise<string> {
    const url = this.resolveUrl(path);
    const { bearerToken, ...rest } = init ?? {};
    const res = await this.executeFetch(url, {
      ...rest,
      headers: this.buildHeaders(rest.headers, bearerToken),
    });
    if (!res.ok) {
      throw await this.parseError(res, path);
    }
    return await res.text();
  }

  async requestControlPlaneJson<T>(
    cpPath: string,
    init?: RequestInit & { bearerToken?: string }
  ): Promise<T> {
    const url = this.resolveControlPlaneUrl(cpPath);
    const { bearerToken, ...rest } = init ?? {};
    const res = await this.executeFetch(url, {
      ...rest,
      headers: this.buildHeaders(rest.headers, bearerToken),
    });
    if (!res.ok) {
      throw await this.parseError(res, `${this.controlPlanePrefix}${cpPath}`);
    }
    return await this.parseJson<T>(res, `${this.controlPlanePrefix}${cpPath}`);
  }

  async streamPostSse<TPayload, TDone>(
    path: string,
    payload: TPayload,
    handlers: {
      onChunk?: (text: string) => void;
      onEvent?: (eventName: string, data: Record<string, unknown>) => void;
    }
  ): Promise<TDone> {
    const url = this.resolveUrl(path);
    const res = await this.fetchImpl(url, {
      method: 'POST',
      headers: this.buildHeaders(),
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw await this.parseError(res, path);
    }

    const reader = res.body?.getReader();
    if (!reader) {
      throw new CraftApiError({
        message: 'Streaming response body unavailable.',
        status: 502,
        code: 'STREAM_UNAVAILABLE',
        route: path,
      });
    }

    const decoder = new TextDecoder();
    let buffer = '';
    let donePayload: Record<string, unknown> = {};

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';

      for (const block of blocks) {
        const lines = block.split('\n');
        let eventName = 'message';
        let dataStr = '';
        for (const line of lines) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          if (line.startsWith('data:')) dataStr += line.slice(5).trim();
        }
        if (!dataStr) continue;
        // The frame is read with a guard.
        //
        // It used to be parsed without one — so a frame that was not
        // JSON — a heartbeat, a comment, a frame of another kind — threw
        // and the stream ended with the failure, and the text that had
        // already come was lost with it.
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(dataStr) as Record<string, unknown>;
        } catch {
          continue;
        }
        handlers.onEvent?.(eventName, parsed);
        if (eventName === 'error') {
          throw new CraftApiError({
            message: typeof parsed.error === 'string' ? parsed.error : 'Upstream SSE stream error.',
            status: 502,
            code: 'STREAM_ERROR',
            route: path,
          });
        }
        if (eventName === 'chunk' && typeof parsed.text === 'string') {
          handlers.onChunk?.(parsed.text);
        }
        if (eventName === 'done') {
          donePayload = parsed;
        }
      }
    }

    return donePayload as TDone;
  }

  subscribeEventSource<TEvent>(
    url: string,
    handlers: {
      /**
       * Called with the frame that arrived.
       *
       * The name of the frame comes with it, because a frame the server
       * names carries that name and the name says what the frame is. A
       * caller that listens to several kinds of event cannot tell one from
       * another without it.
       */
      onMessage: (event: TEvent, eventName?: string) => void;
      onError?: () => void;
      onOpen?: () => void;
      eventNames?: string[];
      openEventNames?: string[];
    }
  ): CraftStreamSubscription {
    const EventSourceCtor =
      this.eventSourceImpl ?? (typeof EventSource !== 'undefined' ? EventSource : undefined);
    if (!EventSourceCtor) {
      return { close: () => {} };
    }
    const es = new EventSourceCtor(url);
    const dispatchData = (raw: string, eventName?: string) => {
      try {
        const parsed = JSON.parse(raw) as TEvent;
        handlers.onMessage(parsed, eventName);
      } catch {
        // Ignore heartbeat or malformed non-JSON SSE frames
      }
    };
    es.onopen = () => {
      handlers.onOpen?.();
    };
    es.onmessage = (ev) => {
      dispatchData(ev.data);
    };
    for (const openName of handlers.openEventNames ?? []) {
      es.addEventListener(openName, () => {
        handlers.onOpen?.();
      });
    }
    for (const eventName of handlers.eventNames ?? []) {
      es.addEventListener(eventName, (ev) => {
        dispatchData((ev as MessageEvent<string>).data, eventName);
      });
    }
    es.onerror = () => {
      handlers.onError?.();
    };
    return {
      close: () => {
        es.close();
      },
    };
  }
}
