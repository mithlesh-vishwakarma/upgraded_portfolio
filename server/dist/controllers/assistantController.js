"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.streamChatWithAssistant = exports.chatWithAssistant = void 0;
const assistantService_1 = require("../services/assistantService");
const RATE_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 30;
const MAX_TRACKED_IPS = 2000;
const ipHits = new Map();
function isRateLimited(ip) {
    const now = Date.now();
    // Prevent unbounded memory growth
    if (ipHits.size > MAX_TRACKED_IPS) {
        for (const [key, list] of ipHits.entries()) {
            const fresh = list.filter((t) => now - t < RATE_WINDOW_MS);
            if (fresh.length === 0)
                ipHits.delete(key);
            else
                ipHits.set(key, fresh);
        }
    }
    const timestamps = (ipHits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
    if (timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
        ipHits.set(ip, timestamps);
        return true;
    }
    timestamps.push(now);
    ipHits.set(ip, timestamps);
    return false;
}
function validateChatRequest(body) {
    if (!body || typeof body !== "object") {
        return { ok: false, error: "Invalid request body." };
    }
    const { message, history, currentRoute } = body;
    if (typeof message !== "string" || !message.trim()) {
        return { ok: false, error: "A non-empty message string is required." };
    }
    const trimmed = message.trim();
    if (trimmed.length > 600) {
        return { ok: false, error: "Message must be 600 characters or fewer." };
    }
    const sanitizedHistory = Array.isArray(history)
        ? history
            .filter((item) => item &&
            (item.role === "user" || item.role === "assistant") &&
            typeof item.content === "string" &&
            item.content.trim().length > 0)
            .slice(-6)
            .map((item) => ({
            role: item.role,
            content: item.content.trim().slice(0, 600),
        }))
        : [];
    const routeStr = typeof currentRoute === "string" && currentRoute.startsWith("/")
        ? currentRoute.slice(0, 80)
        : "/";
    return {
        ok: true,
        value: {
            message: trimmed,
            history: sanitizedHistory,
            currentRoute: routeStr,
        },
    };
}
const chatWithAssistant = async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    if (isRateLimited(clientIp)) {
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
        const result = await (0, assistantService_1.generateAssistantReply)(parsed.value.message, parsed.value.history, parsed.value.currentRoute, { signal: abortController.signal, stream: false });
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
    }
    catch {
        if (!res.writableEnded) {
            return res.status(500).json({
                message: "Unable to process assistant request right now.",
            });
        }
    }
    finally {
        res.off("close", onClose);
    }
};
exports.chatWithAssistant = chatWithAssistant;
const streamChatWithAssistant = async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    if (isRateLimited(clientIp)) {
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
    const writeEvent = (event, data) => {
        if (!res.writableEnded) {
            res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        }
    };
    try {
        const result = await (0, assistantService_1.generateAssistantReply)(parsed.value.message, parsed.value.history, parsed.value.currentRoute, {
            signal: abortController.signal,
            stream: true,
            onToken: (delta) => {
                writeEvent("token", { delta });
            },
        });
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
    }
    catch {
        if (!res.writableEnded) {
            writeEvent("error", { message: "Unable to process assistant request right now." });
            res.end();
        }
    }
    finally {
        res.off("close", onClose);
    }
};
exports.streamChatWithAssistant = streamChatWithAssistant;
