import crypto from "crypto";
import type { Request, Response, NextFunction } from "express";

const FORBIDDEN_JWT_SECRETS = new Set([
  "fallback_secret_key",
  "secret",
  "changeme",
  "your_jwt_secret",
]);

const FORBIDDEN_RESET_KEYS = new Set([
  "fallback_admin_reset_key",
  "changeme",
]);

const DEFAULT_PROD_ORIGINS = [
  "https://ordinarycoder.com",
  "https://www.ordinarycoder.com",
];

const DEFAULT_DEV_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
];

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new Error("JWT_SECRET environment variable is required.");
  }
  if (FORBIDDEN_JWT_SECRETS.has(secret) || secret.length < 16) {
    throw new Error("JWT_SECRET must be a strong secret (at least 16 characters) and not a default placeholder.");
  }
  return secret;
}

export function getAdminResetKey(): string | null {
  const key = process.env.ADMIN_RESET_KEY?.trim();
  if (!key || FORBIDDEN_RESET_KEYS.has(key) || key.length < 12) {
    return null;
  }
  return key;
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    // Still perform a dummy comparison to avoid trivial length-timing signals
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Parses TRUST_PROXY safely:
 * - Numeric hop count (e.g., "1", "2") -> integer hop count
 * - "false" or unset -> false
 * - Never blindly enables trust proxy for arbitrary client headers
 */
export function parseTrustProxy(raw?: string): number | false {
  if (!raw) return false;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "false" || trimmed === "0" || trimmed === "") return false;
  if (/^\d+$/.test(trimmed)) {
    const hops = Number.parseInt(trimmed, 10);
    return hops > 0 && hops <= 5 ? hops : false;
  }
  return false;
}

export function getAllowedOrigins(): string[] {
  const configured = (process.env.CORS_ORIGINS || "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter((o) => o.startsWith("https://") || o.startsWith("http://"));

  const isProd = process.env.NODE_ENV === "production";
  const merged = new Set<string>([
    ...DEFAULT_PROD_ORIGINS,
    ...(isProd ? [] : DEFAULT_DEV_ORIGINS),
    ...configured,
  ]);
  return Array.from(merged);
}

export function isOriginAllowed(origin: string | undefined, allowedOrigins: string[]): boolean {
  if (!origin) return true; // Non-browser clients / same-origin curl / server-to-server
  const normalized = origin.trim().replace(/\/+$/, "");
  return allowedOrigins.includes(normalized);
}

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  maxTrackedIps?: number;
  message?: string;
}

export interface RateLimiterResult {
  limited: boolean;
  retryAfterSeconds: number;
}

export function createRateLimiter(options: RateLimiterOptions) {
  const { windowMs, max, maxTrackedIps = 2000, message = "Too many requests. Please wait a moment and try again." } = options;
  const hits = new Map<string, number[]>();

  const check = (key: string): RateLimiterResult => {
    const now = Date.now();
    if (hits.size > maxTrackedIps) {
      for (const [k, list] of hits.entries()) {
        const fresh = list.filter((t) => now - t < windowMs);
        if (fresh.length === 0) hits.delete(k);
        else hits.set(k, fresh);
      }
    }

    const timestamps = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (timestamps.length >= max) {
      hits.set(key, timestamps);
      const oldest = timestamps[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
      return { limited: true, retryAfterSeconds };
    }

    timestamps.push(now);
    hits.set(key, timestamps);
    return { limited: false, retryAfterSeconds: 0 };
  };

  const middleware = (req: Request, res: Response, next: NextFunction) => {
    const clientIp = req.ip || req.socket?.remoteAddress || "unknown";
    const result = check(clientIp);
    if (result.limited) {
      res.setHeader("Retry-After", String(result.retryAfterSeconds));
      return res.status(429).json({ message });
    }
    return next();
  };

  return { check, middleware, reset: () => hits.clear() };
}

/**
 * Validates required security configuration at server startup.
 * Fails fast if JWT_SECRET is missing or weak.
 */
export function validateSecurityEnv(): void {
  getJwtSecret();

  if (process.env.NODE_ENV === "production") {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in production.");
    }
  }

  if (!getAdminResetKey() && process.env.NODE_ENV !== "test") {
    console.warn("[security] ADMIN_RESET_KEY is unset or weak; password reset endpoint is disabled.");
  }
}
