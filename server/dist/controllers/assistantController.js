"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.chatWithAssistant = void 0;
const assistantService_1 = require("../services/assistantService");
const RATE_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 30;
const ipHits = new Map();
function isRateLimited(ip) {
    const now = Date.now();
    const timestamps = (ipHits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
    if (timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
        ipHits.set(ip, timestamps);
        return true;
    }
    timestamps.push(now);
    ipHits.set(ip, timestamps);
    return false;
}
const chatWithAssistant = async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    if (isRateLimited(clientIp)) {
        return res.status(429).json({
            message: "Too many messages sent. Please wait a moment and try again.",
        });
    }
    const { message, history, currentRoute } = req.body || {};
    if (typeof message !== "string" || !message.trim()) {
        return res.status(400).json({ message: "A non-empty message string is required." });
    }
    if (message.length > 600) {
        return res.status(400).json({ message: "Message must be 600 characters or fewer." });
    }
    const sanitizedHistory = Array.isArray(history)
        ? history
            .filter((item) => item &&
            (item.role === "user" || item.role === "assistant") &&
            typeof item.content === "string")
            .slice(-8)
            .map((item) => ({
            role: item.role,
            content: item.content.slice(0, 600),
        }))
        : [];
    const routeStr = typeof currentRoute === "string" ? currentRoute.slice(0, 80) : "/";
    try {
        const reply = await (0, assistantService_1.generateAssistantReply)(message.trim(), sanitizedHistory, routeStr);
        return res.json(reply);
    }
    catch (error) {
        console.error("Assistant error:", error);
        return res.status(500).json({
            message: "Unable to process assistant request right now.",
        });
    }
};
exports.chatWithAssistant = chatWithAssistant;
