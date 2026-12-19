import api from "../api/api";
import {
  validateAction,
  validateAnimation,
  validateEmotion,
  validateMovementAction,
  validateNavigationAction,
} from "./actionValidation";
import {
  extractStreamedReplyText,
  parseSseBuffer,
  safeParseJsonObject,
} from "./sseParser";
import type { AssistantResponsePayload, ConversationTurn } from "./types";

const CLIENT_REQUEST_TIMEOUT_MS = 15000;
const FALLBACK_DEFAULT_REPLY = "I'm here to help you explore OrdinaryCoder!";

export interface StreamAssistantOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  onReplyText?: (text: string) => void;
  fetchImpl?: typeof fetch;
  streamUrlOverride?: string;
  fallbackFn?: (
    message: string,
    history: ConversationTurn[],
    currentRoute: string,
    options?: { signal?: AbortSignal }
  ) => Promise<AssistantResponsePayload>;
}

function getStreamEndpointUrl(): string {
  const base = (api.defaults.baseURL || "/api").replace(/\/+$/, "");
  return `${base}/assistant/chat/stream`;
}

export function normalizeAssistantPayload(data: unknown): AssistantResponsePayload {
  const obj = data && typeof data === "object" ? (data as Record<string, unknown>) : {};

  const safeReply =
    typeof obj.reply === "string" && obj.reply.trim().length > 0
      ? obj.reply.trim()
      : typeof obj.response === "string" && obj.response.trim().length > 0
      ? obj.response.trim()
      : FALLBACK_DEFAULT_REPLY;

  const action = validateAction(obj.action);
  const navigationAction =
    action.type === "navigate" && action.target
      ? { type: "navigate" as const, path: action.target }
      : validateNavigationAction(obj.navigationAction);

  return {
    reply: safeReply,
    response: safeReply,
    emotion: validateEmotion(obj.emotion),
    animation: validateAnimation(obj.animation),
    action,
    navigationAction,
    movementAction: validateMovementAction(obj.movementAction),
    source:
      obj.source === "llm" || obj.source === "knowledge-base"
        ? obj.source
        : undefined,
  };
}

function createAbortError(): Error {
  const err = new Error("Assistant request aborted");
  err.name = "AbortError";
  return err;
}

function createCombinedAbort(
  timeoutMs: number,
  externalSignal?: AbortSignal
): { signal: AbortSignal; cleanup: () => void; wasTimedOut: () => boolean } {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    wasTimedOut: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    },
  };
}

export async function sendAssistantMessage(
  message: string,
  history: ConversationTurn[],
  currentRoute: string,
  options?: { signal?: AbortSignal }
): Promise<AssistantResponsePayload> {
  const { data } = await api.post(
    "/assistant/chat",
    {
      message,
      history,
      currentRoute,
    },
    {
      signal: options?.signal,
      timeout: CLIENT_REQUEST_TIMEOUT_MS,
    }
  );

  return normalizeAssistantPayload(data);
}

/**
 * Streams assistant response tokens via SSE from POST /api/assistant/chat/stream.
 * Emits only extracted visible reply prose via `onReplyText` (never raw JSON or actions).
 * Only the validated `final` event is returned for emotion/animation/navigation execution.
 * Falls back to POST /api/assistant/chat if SSE fails, times out, errors, or ends incomplete.
 */
export class AssistantHttpError extends Error {
  public readonly status: number;
  public readonly retryAfterSeconds?: number;

  constructor(message: string, status: number, retryAfterSeconds?: number) {
    super(message);
    this.name = "AssistantHttpError";
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const NON_RETRYABLE_STATUS_CODES = new Set([400, 401, 403, 413, 429]);

function parseRetryAfterHeader(header: string | null): number | undefined {
  if (!header) return undefined;
  const trimmed = header.trim();
  if (/^\d+$/.test(trimmed)) {
    const secs = Number.parseInt(trimmed, 10);
    return secs > 0 ? secs : undefined;
  }
  const dateMs = Date.parse(trimmed);
  if (!Number.isNaN(dateMs)) {
    const diff = Math.ceil((dateMs - Date.now()) / 1000);
    return diff > 0 ? diff : undefined;
  }
  return undefined;
}

export async function streamAssistantMessage(
  message: string,
  history: ConversationTurn[],
  currentRoute: string,
  options: StreamAssistantOptions = {}
): Promise<AssistantResponsePayload> {
  const timeoutMs = options.timeoutMs ?? CLIENT_REQUEST_TIMEOUT_MS;
  const fetchFn = options.fetchImpl ?? fetch;
  const streamUrl = options.streamUrlOverride ?? getStreamEndpointUrl();
  const fallbackFn = options.fallbackFn ?? sendAssistantMessage;

  if (options.signal?.aborted) {
    throw createAbortError();
  }

  const { signal, cleanup, wasTimedOut } = createCombinedAbort(timeoutMs, options.signal);

  let finalPayload: AssistantResponsePayload | null = null;
  let streamErrorMessage: string | null = null;
  let rawJsonBuffer = "";
  let lastEmittedReply = "";
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;

  try {
    const res = await fetchFn(streamUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({ message, history, currentRoute }),
      signal,
    });

    if (!res.ok) {
      const retryAfter = parseRetryAfterHeader(res.headers.get("Retry-After"));
      if (NON_RETRYABLE_STATUS_CODES.has(res.status)) {
        const msg =
          res.status === 429
            ? retryAfter
              ? `Too many messages sent. Please wait ${retryAfter}s and try again.`
              : "Too many messages sent. Please wait a moment and try again."
            : res.status === 400
            ? "Invalid message request. Please shorten or rephrase your message."
            : `Assistant request rejected (HTTP ${res.status}).`;
        throw new AssistantHttpError(msg, res.status, retryAfter);
      }
      throw new Error(`SSE HTTP ${res.status}`);
    }

    if (!res.body) {
      throw new Error("SSE response body missing");
    }

    reader = res.body.getReader();
    const decoder = new TextDecoder();
    let sseBuffer = "";

    const handleEvents = (events: ReturnType<typeof parseSseBuffer>["events"], emitTokens: boolean) => {
      for (const evt of events) {
        const parsed = safeParseJsonObject(evt.data);
        if (!parsed) {
          // Ignore malformed SSE event payload safely
          continue;
        }

        if (emitTokens && evt.event === "token") {
          const delta = typeof parsed.delta === "string" ? parsed.delta : "";
          if (!delta) continue;
          rawJsonBuffer += delta;
          const visibleText = extractStreamedReplyText(rawJsonBuffer);
          if (visibleText && visibleText !== lastEmittedReply) {
            lastEmittedReply = visibleText;
            options.onReplyText?.(visibleText);
          }
        } else if (evt.event === "final") {
          finalPayload = normalizeAssistantPayload(parsed);
        } else if (evt.event === "error") {
          streamErrorMessage =
            typeof parsed.message === "string"
              ? parsed.message
              : "SSE error event received";
        }
      }
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value, { stream: true });
      const { events, rest } = parseSseBuffer(sseBuffer, chunk);
      sseBuffer = rest;
      handleEvents(events, true);
    }

    // Flush any remaining trailing SSE frame
    if (sseBuffer.trim()) {
      const { events } = parseSseBuffer(sseBuffer, "\n\n");
      handleEvents(events, false);
    }

    if (finalPayload && (finalPayload as AssistantResponsePayload).reply.trim().length > 0) {
      return finalPayload;
    }

    // Empty or incomplete stream without a final event -> fall back to JSON endpoint
    if (streamErrorMessage) {
      throw new Error(streamErrorMessage);
    }
    throw new Error("Incomplete SSE stream: missing final event");
  } catch (err) {
    // Never fall back when the visitor intentionally cancelled the request
    if (options.signal?.aborted) {
      throw createAbortError();
    }

    // Never retry non-retryable HTTP errors (e.g. 400, 429) on the fallback endpoint
    if (err instanceof AssistantHttpError && NON_RETRYABLE_STATUS_CODES.has(err.status)) {
      throw err;
    }

    // Do not chain a second full 15s timeout on top of an SSE timeout
    if (wasTimedOut()) {
      throw new Error("Assistant request timed out. Please try again.");
    }

    if (err instanceof Error && err.name === "AbortError") {
      throw createAbortError();
    }

    // Preserve existing JSON endpoint as fallback only for transient SSE transport failures
    return await fallbackFn(message, history, currentRoute, {
      signal: options.signal,
    });
  } finally {
    if (reader) {
      try {
        await reader.cancel();
      } catch {
        // ignore
      }
      try {
        reader.releaseLock();
      } catch {
        // ignore
      }
    }
    cleanup();
  }
}
