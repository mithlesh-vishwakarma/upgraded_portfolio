import { Request, Response } from "express";
import { createRateLimiter } from "../config/security";
import { ALLOWED_ROUTES, generateAssistantReply, isAllowedRoute } from "../services/assistantService";

const assistantRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 20,
  maxTrackedIps: 2000,
  message: "Too many messages sent. Please wait a moment and try again.",
});

export interface ParsedChatRequest {
  message: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  currentRoute: string;
}

export function validateChatRequest(
  body: unknown
): { ok: true; value: ParsedChatRequest } | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Invalid request body." };
  }

  const { message, history, currentRoute } = body as Record<string, unknown>;

  if (typeof message !== "string" || !message.trim()) {
    return { ok: false, error: "A non-empty message string is required." };
  }

  const trimmed = message.trim();
  if (trimmed.length > 600) {
    return { ok: false, error: "Message must be 600 characters or fewer." };
  }

  const sanitizedHistory = Array.isArray(history)
    ? history
        .filter(
          (item: any) =>
            item &&
            (item.role === "user" || item.role === "assistant") &&
            typeof item.content === "string" &&
            item.content.trim().length > 0
        )
        .slice(-6)
        .map((item: any) => ({
          role: item.role as "user" | "assistant",
          content: item.content.trim().slice(0, 600),
        }))
    : [];

  // Strictly accept only verified public routes to prevent prompt injection
  const normalizedRoute =
    typeof currentRoute === "string" && isAllowedRoute(currentRoute.trim())
      ? currentRoute.trim()
      : ALLOWED_ROUTES[0];

  return {
    ok: true,
    value: {
      message: trimmed,
      history: sanitizedHistory,
      currentRoute: normalizedRoute,
    },
  };
}

export const chatWithAssistant = async (req: Request, res: Response) => {
  const clientIp = req.ip || req.socket?.remoteAddress || "unknown";
  const rate = assistantRateLimiter.check(clientIp);
  if (rate.limited) {
    res.setHeader("Retry-After", String(rate.retryAfterSeconds));
    return res.status(429).json({
      message: "Too many messages sent. Please wait a moment and try again.",
    });
  }

  const parsed = validateChatRequest(req.body);
  if (!parsed.ok) {
    return res.status(400).json({ message: parsed.error });
  }

  const abortController = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };
  res.on("close", onClose);

  try {
    const result = await generateAssistantReply(
      parsed.value.message,
      parsed.value.history,
      parsed.value.currentRoute,
      { signal: abortController.signal, stream: false }
    );

    if (res.writableEnded || abortController.signal.aborted) {
      return;
    }

    return res.json({
      reply: result.reply,
      emotion: result.emotion,
      animation: result.animation,
      action: result.action,
      source: result.source,
    });
  } catch {
    if (!res.writableEnded) {
      return res.status(500).json({
        message: "Unable to process assistant request right now.",
      });
    }
  } finally {
    res.off("close", onClose);
  }
};

export const streamChatWithAssistant = async (req: Request, res: Response) => {
  const clientIp = req.ip || req.socket?.remoteAddress || "unknown";
  const rate = assistantRateLimiter.check(clientIp);
  if (rate.limited) {
    res.setHeader("Retry-After", String(rate.retryAfterSeconds));
    return res.status(429).json({
      message: "Too many messages sent. Please wait a moment and try again.",
    });
  }

  const parsed = validateChatRequest(req.body);
  if (!parsed.ok) {
    return res.status(400).json({ message: parsed.error });
  }

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const abortController = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };
  res.on("close", onClose);

  const writeEvent = (event: string, data: unknown) => {
    if (!res.writableEnded) {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    }
  };

  try {
    const result = await generateAssistantReply(
      parsed.value.message,
      parsed.value.history,
      parsed.value.currentRoute,
      {
        signal: abortController.signal,
        stream: true,
        onToken: (delta) => {
          writeEvent("token", { delta });
        },
      }
    );

    if (!res.writableEnded && !abortController.signal.aborted) {
      writeEvent("final", {
        reply: result.reply,
        emotion: result.emotion,
        animation: result.animation,
        action: result.action,
        source: result.source,
      });
      res.end();
    }
  } catch {
    if (!res.writableEnded) {
      writeEvent("error", { message: "Unable to process assistant request right now." });
      res.end();
    }
  } finally {
    res.off("close", onClose);
  }
};
