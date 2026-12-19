import { supabase } from "../config/supabase";

export const ALLOWED_EMOTIONS = [
  "neutral",
  "happy",
  "excited",
  "sad",
  "angry",
  "surprised",
  "curious",
  "confused",
  "thinking",
  "laughing",
  "sleepy",
] as const;

export const ALLOWED_ANIMATIONS = [
  "idle",
  "talking",
  "thinking",
  "waving",
  "reacting",
  "walking",
  "running",
  "jumping",
  "sitting",
  "dancing",
] as const;

export const ALLOWED_ACTIONS = ["none", "navigate"] as const;

/**
 * Verified public static routes from client/src/App.tsx.
 * Admin routes and parameterized dynamic routes are intentionally excluded.
 */
export const ALLOWED_ROUTES = [
  "/",
  "/about",
  "/projects",
  "/articles",
  "/contact",
  "/resume-mithlesh",
  "/web-development",
  "/wordpress-development",
  "/saas-development",
  "/ai-agent-development",
  "/shopify-development",
  "/ecommerce-development",
  "/web-app-development",
  "/android-app-development",
] as const;

export type CompanionEmotion = (typeof ALLOWED_EMOTIONS)[number];
export type CompanionAnimation = (typeof ALLOWED_ANIMATIONS)[number];
export type AllowedActionType = (typeof ALLOWED_ACTIONS)[number];
export type AllowedRoute = (typeof ALLOWED_ROUTES)[number];

export interface AssistantAction {
  type: AllowedActionType;
  target: AllowedRoute | null;
}

export interface AssistantResponse {
  reply: string;
  emotion: CompanionEmotion;
  animation: CompanionAnimation;
  action: AssistantAction;
  source: "llm" | "knowledge-base";
}

export interface AssistantTimings {
  snapshotMs: number;
  llmMs: number;
  ttftMs: number | null;
  parseMs: number;
  totalMs: number;
}

export interface AssistantResult extends AssistantResponse {
  timings: AssistantTimings;
}

export interface PortfolioSnapshot {
  fetchedAt: number;
  projects: Array<{ name: string; description: string; tech_stack?: string; live_url?: string }>;
  skills: Array<{ name: string; percentage?: number }>;
  experience: Array<{ role: string; company: string; duration?: string }>;
  education: Array<{ title: string; institution: string; year?: string; grade?: string }>;
}

export interface GenerateAssistantOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  snapshotOverride?: PortfolioSnapshot;
  modelOverride?: string;
  apiKeyOverride?: string;
  onToken?: (delta: string) => void;
  stream?: boolean;
}

const DEFAULT_GEMINI_MODEL = "gemini-3.1-flash-lite";
const DEFAULT_TIMEOUT_MS = 12000;
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_REPLY_LENGTH = 800;
const DEFAULT_GEMINI_DAILY_BUDGET = 1000;

const SAFE_DEFAULT_REPLY =
  "Hi! I'm Tufrilla, OrdinaryCoder's AI companion. I can share verified details about Mithlesh's projects, skills, experience, education, or services.";

let cachedSnapshot: PortfolioSnapshot | null = null;
let geminiUsageDay = new Date().toISOString().slice(0, 10);
let geminiUsageCount = 0;

export function getGeminiUsageStats(): { day: string; count: number; dailyBudget: number } {
  const today = new Date().toISOString().slice(0, 10);
  if (geminiUsageDay !== today) {
    geminiUsageDay = today;
    geminiUsageCount = 0;
  }
  const budget = Math.max(
    1,
    Number.parseInt(process.env.GEMINI_DAILY_BUDGET || String(DEFAULT_GEMINI_DAILY_BUDGET), 10) ||
      DEFAULT_GEMINI_DAILY_BUDGET
  );
  return { day: geminiUsageDay, count: geminiUsageCount, dailyBudget: budget };
}

export function resetGeminiUsageStats(): void {
  geminiUsageDay = new Date().toISOString().slice(0, 10);
  geminiUsageCount = 0;
}

function consumeGeminiBudget(): boolean {
  const stats = getGeminiUsageStats();
  if (stats.count >= stats.dailyBudget) {
    return false;
  }
  geminiUsageCount += 1;
  return true;
}

/**
 * Static facts verified against the portfolio repository.
 * Dynamic lists (projects, skills, experience, education) are sourced from Supabase.
 */
const STATIC_PORTFOLIO_FACTS = {
  creator: "Mithlesh Vishwakarma (OrdinaryCoder)",
  role: "Full Stack Engineer & Software Developer",
  location: "Surat, Gujarat, India (Available globally for remote work)",
  email: "mithlesh.workplace@gmail.com",
  services: [
    "Custom Web Development",
    "SaaS Product Development",
    "AI Agent & LLM Integration",
    "Shopify Store Development",
    "E-Commerce Development",
    "Custom Web Applications",
    "Android App Development",
    "WordPress Development",
  ],
};

/**
 * Clear in-memory snapshot cache (useful for tests or manual refresh).
 */
export function clearPortfolioSnapshotCache(): void {
  cachedSnapshot = null;
}

export async function getPortfolioSnapshot(
  client: typeof supabase = supabase
): Promise<PortfolioSnapshot> {
  if (cachedSnapshot && Date.now() - cachedSnapshot.fetchedAt < CACHE_TTL_MS) {
    return cachedSnapshot;
  }

  const snapshot: PortfolioSnapshot = {
    fetchedAt: Date.now(),
    projects: [],
    skills: [],
    experience: [],
    education: [],
  };

  let hadError = false;
  let successfulQueries = 0;

  try {
    const [projRes, skillRes, expRes, eduRes] = await Promise.all([
      client.from("projects").select("name, short_description, tech_stack, live_url").limit(20),
      client.from("skills").select("name, percentage").limit(50),
      client.from("experience").select("role, company, duration").limit(20),
      client.from("education").select("title, institution, year, grade").limit(20),
    ]);

    if (projRes.error) {
      hadError = true;
    } else if (projRes.data) {
      successfulQueries += 1;
      snapshot.projects = projRes.data.map((p: any) => ({
        name: String(p.name || "").trim(),
        description: String(p.short_description || "").trim(),
        tech_stack: Array.isArray(p.tech_stack)
          ? p.tech_stack.join(", ")
          : p.tech_stack
          ? String(p.tech_stack).trim()
          : undefined,
        live_url: p.live_url ? String(p.live_url).trim() : undefined,
      })).filter((p) => p.name.length > 0);
    }

    if (skillRes.error) {
      hadError = true;
    } else if (skillRes.data) {
      successfulQueries += 1;
      snapshot.skills = skillRes.data
        .map((s: any) => ({
          name: String(s.name || "").trim(),
          percentage: typeof s.percentage === "number" ? s.percentage : undefined,
        }))
        .filter((s) => s.name.length > 0);
    }

    if (expRes.error) {
      hadError = true;
    } else if (expRes.data) {
      successfulQueries += 1;
      snapshot.experience = expRes.data
        .map((e: any) => ({
          role: String(e.role || "").trim(),
          company: String(e.company || "").trim(),
          duration: e.duration ? String(e.duration).trim() : undefined,
        }))
        .filter((e) => e.role.length > 0 && e.company.length > 0);
    }

    if (eduRes.error) {
      hadError = true;
    } else if (eduRes.data) {
      successfulQueries += 1;
      snapshot.education = eduRes.data
        .map((ed: any) => ({
          title: String(ed.title || "").trim(),
          institution: String(ed.institution || "").trim(),
          year: ed.year ? String(ed.year).trim() : undefined,
          grade: ed.grade ? String(ed.grade).trim() : undefined,
        }))
        .filter((ed) => ed.title.length > 0 && ed.institution.length > 0);
    }
  } catch {
    hadError = true;
    if (process.env.NODE_ENV !== "test") {
      console.warn("[assistant] Supabase snapshot query failed; skipping cache.");
    }
  }

  // Only cache complete, error-free snapshots so transient DB failures never poison the cache
  if (!hadError && successfulQueries === 4) {
    cachedSnapshot = snapshot;
  } else if (hadError && process.env.NODE_ENV !== "test") {
    console.warn(
      `[assistant] Partial/failed Supabase snapshot (${successfulQueries}/4 succeeded); not cached.`
    );
  }
  return snapshot;
}

const ROUTE_INTENT_PATTERNS: Array<{ route: AllowedRoute; pattern: RegExp }> = [
  // Check specific service routes before generic /projects (\bwork\b)
  { route: "/web-development", pattern: /\bweb development\b/i },
  { route: "/wordpress-development", pattern: /\bwordpress\b/i },
  { route: "/saas-development", pattern: /\bsaas\b/i },
  { route: "/ai-agent-development", pattern: /\bai agent\b/i },
  { route: "/shopify-development", pattern: /\bshopify\b/i },
  { route: "/ecommerce-development", pattern: /\b(ecommerce|e-commerce|store)\b/i },
  { route: "/web-app-development", pattern: /\bweb app\b/i },
  { route: "/android-app-development", pattern: /\bandroid\b/i },
  { route: "/resume-mithlesh", pattern: /\b(resume|cv)\b/i },
  { route: "/about", pattern: /\b(about|bio|background|story)\b/i },
  { route: "/contact", pattern: /\b(contact|reach out|hire|message|email page)\b/i },
  { route: "/articles", pattern: /\b(articles?|blog|posts?)\b/i },
  { route: "/projects", pattern: /\b(projects?|work|case stud(?:y|ies)|portfolio items?)\b/i },
  { route: "/", pattern: /\b(home|homepage|home page|start page|main page)\b/i },
];

const EXPLICIT_NAV_VERB_PATTERN =
  /^\s*(?:please\s+|can you\s+|could you\s+|would you\s+|hey\s+\w+,?\s+|hi\s+\w+,?\s+|ok(?:ay)?,?\s+|sure,?\s+)?(?:go to|open|show me|show|take me to|take me|navigate to|navigate|visit|head to|bring me to)\b/i;

/**
 * Returns a target route ONLY when the visitor unambiguously asks to navigate
 * to a specific existing public route. Otherwise returns null.
 */
export function detectExplicitNavigationTarget(message: string): AllowedRoute | null {
  const trimmed = message.trim();
  if (!trimmed) return null;

  // Reject pure questions (e.g., "What projects have you built?", "Can you tell me about...")
  if (/\?\s*$/.test(trimmed) && !/^(?:can|could|would)\s+you\s+(?:go to|open|show|take me|navigate|visit)\b/i.test(trimmed)) {
    return null;
  }

  // Must start with an unambiguous navigation verb phrase
  if (!EXPLICIT_NAV_VERB_PATTERN.test(trimmed)) {
    return null;
  }

  // Reject ambiguous phrasing like "maybe show me something" / "maybe go to"
  if (/\b(maybe|perhaps|might|not sure|something|somewhere|anything|page you think)\b/i.test(trimmed)) {
    return null;
  }

  // Exclude "show me how" / "show me what" / "show me your skills" (not a route)
  if (/\bshow\s+(?:me\s+)?(?:how|what|why|when|where|who|which|if|whether|a joke)\b/i.test(trimmed)) {
    return null;
  }

  for (const entry of ROUTE_INTENT_PATTERNS) {
    if (entry.pattern.test(trimmed)) {
      return entry.route;
    }
  }

  return null;
}

/**
 * Guard that verifies an LLM-proposed navigate action is both an allowed route
 * AND matches explicit user navigation intent.
 */
export function isNavigationAllowedForMessage(message: string, target: AllowedRoute): boolean {
  const explicitTarget = detectExplicitNavigationTarget(message);
  return explicitTarget !== null && explicitTarget === target;
}

export function isAllowedRoute(path: unknown): path is AllowedRoute {
  return typeof path === "string" && (ALLOWED_ROUTES as readonly string[]).includes(path);
}

export function parseJsonSafely(rawText: string): unknown | null {
  if (typeof rawText !== "string") return null;
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

/**
 * Strictly validates and normalizes an assistant response object into the
 * enforced schema: { reply, emotion, animation, action: { type, target }, source }.
 * Invalid values are rejected and replaced with safe defaults.
 */
export function sanitizeAssistantResponse(
  raw: unknown,
  source: "llm" | "knowledge-base",
  userMessage?: string
): AssistantResponse {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  // Accept strict `reply` field (never execute arbitrary code/HTML)
  const rawReply = typeof obj.reply === "string" ? obj.reply.trim() : "";
  const reply =
    rawReply.length > 0 ? rawReply.slice(0, MAX_REPLY_LENGTH) : SAFE_DEFAULT_REPLY;

  const emotion: CompanionEmotion = (ALLOWED_EMOTIONS as readonly string[]).includes(
    obj.emotion as string
  )
    ? (obj.emotion as CompanionEmotion)
    : "neutral";

  const animation: CompanionAnimation = (ALLOWED_ANIMATIONS as readonly string[]).includes(
    obj.animation as string
  )
    ? (obj.animation as CompanionAnimation)
    : "idle";

  let action: AssistantAction = { type: "none", target: null };
  const rawAction = obj.action;
  if (rawAction && typeof rawAction === "object") {
    const candidate = rawAction as Record<string, unknown>;
    if (candidate.type === "navigate" && isAllowedRoute(candidate.target)) {
      if (userMessage === undefined || isNavigationAllowedForMessage(userMessage, candidate.target)) {
        action = {
          type: "navigate",
          target: candidate.target,
        };
      }
    }
  }

  return {
    reply,
    emotion,
    animation,
    action,
    source,
  };
}

function getRouteLabel(route: AllowedRoute): string {
  switch (route) {
    case "/":
      return "Home";
    case "/about":
      return "About";
    case "/projects":
      return "Projects";
    case "/contact":
      return "Contact";
    case "/articles":
      return "Articles";
    case "/resume-mithlesh":
      return "Resume";
    default:
      return route.replace(/^\//, "").replace(/-/g, " ");
  }
}

export function buildKnowledgeBaseReply(
  message: string,
  snapshot: PortfolioSnapshot
): AssistantResponse {
  const q = message.toLowerCase().trim();

  // Explicit navigation intents only
  const explicitTarget = detectExplicitNavigationTarget(message);
  if (explicitTarget) {
    return sanitizeAssistantResponse(
      {
        reply: `Opening the ${getRouteLabel(explicitTarget)} page for you!`,
        emotion: "happy",
        animation: "waving",
        action: { type: "navigate", target: explicitTarget },
      },
      "knowledge-base",
      message
    );
  }

  // Greetings
  if (/^(hi|hello|hey|good morning|good afternoon|good evening|yo|sup)\b/.test(q)) {
    return sanitizeAssistantResponse(
      {
        reply:
          "Hello! I'm Tufrilla, OrdinaryCoder's AI companion. Ask me about Mithlesh's projects, skills, experience, education, or services!",
        emotion: "happy",
        animation: "waving",
        action: { type: "none", target: null },
      },
      "knowledge-base",
      message
    );
  }

  // Jokes
  if (/\bjoke\b|\bfunny\b|\bmake me laugh\b/.test(q)) {
    return sanitizeAssistantResponse(
      {
        reply:
          "Why do programmers prefer dark mode? Because light attracts bugs! Haha, hope that gave you a smile.",
        emotion: "laughing",
        animation: "reacting",
        action: { type: "none", target: null },
      },
      "knowledge-base",
      message
    );
  }

  // Playful character commands (no navigation)
  if (/\bjump\b/.test(q)) {
    return sanitizeAssistantResponse(
      { reply: "Here I go!", emotion: "excited", animation: "jumping", action: { type: "none", target: null } },
      "knowledge-base",
      message
    );
  }
  if (/\bdance\b/.test(q)) {
    return sanitizeAssistantResponse(
      { reply: "Let's dance a little!", emotion: "laughing", animation: "dancing", action: { type: "none", target: null } },
      "knowledge-base",
      message
    );
  }
  if (/\bsit\b/.test(q)) {
    return sanitizeAssistantResponse(
      { reply: "Taking a quick breather!", emotion: "happy", animation: "sitting", action: { type: "none", target: null } },
      "knowledge-base",
      message
    );
  }

  // Who / creator
  if (/\b(who|creator|owner|behind)\b/.test(q) && /\b(ordinarycoder|portfolio|site|this|mithlesh|developer|made|built|created)\b/.test(q)) {
    return sanitizeAssistantResponse(
      {
        reply: `${STATIC_PORTFOLIO_FACTS.creator} is a ${STATIC_PORTFOLIO_FACTS.role} based in ${STATIC_PORTFOLIO_FACTS.location}.`,
        emotion: "happy",
        animation: "talking",
        action: { type: "none", target: null },
      },
      "knowledge-base",
      message
    );
  }

  // Skills
  if (/\b(skills?|tech|stack|technologies|languages?|frameworks?)\b/.test(q)) {
    const dbSkills = snapshot.skills.map((s) => s.name).filter(Boolean);
    if (dbSkills.length > 0) {
      return sanitizeAssistantResponse(
        {
          reply: `Mithlesh's listed skills include: ${dbSkills.slice(0, 15).join(", ")}.`,
          emotion: "curious",
          animation: "talking",
          action: { type: "none", target: null },
        },
        "knowledge-base",
        message
      );
    }
    return sanitizeAssistantResponse(
      {
        reply:
          "Detailed skills data isn't currently available from the portfolio database. You can check the About page to view the latest list.",
        emotion: "neutral",
        animation: "talking",
        action: { type: "none", target: null },
      },
      "knowledge-base",
      message
    );
  }

  // Projects
  if (/\b(projects?|built|case stud(?:y|ies)|portfolio)\b/.test(q)) {
    const dbProjects = snapshot.projects.map((p) => p.name).filter(Boolean);
    if (dbProjects.length > 0) {
      return sanitizeAssistantResponse(
        {
          reply: `Mithlesh's portfolio includes: ${dbProjects.slice(0, 6).join(", ")}. Ask "show me your projects" if you'd like me to open the Projects page.`,
          emotion: "excited",
          animation: "talking",
          action: { type: "none", target: null },
        },
        "knowledge-base",
        message
      );
    }
    return sanitizeAssistantResponse(
      {
        reply:
          "Project records aren't currently available from the portfolio database. You can say \"show me your projects\" to open the Projects page.",
        emotion: "neutral",
        animation: "talking",
        action: { type: "none", target: null },
      },
      "knowledge-base",
      message
    );
  }

  // Experience / Education
  if (/\b(experience|career|job|work history|company|companies)\b/.test(q)) {
    if (snapshot.experience.length > 0) {
      const expText = snapshot.experience
        .slice(0, 4)
        .map((e) => (e.duration ? `${e.role} at ${e.company} (${e.duration})` : `${e.role} at ${e.company}`))
        .join("; ");
      return sanitizeAssistantResponse(
        {
          reply: `Mithlesh's listed experience includes: ${expText}.`,
          emotion: "thinking",
          animation: "talking",
          action: { type: "none", target: null },
        },
        "knowledge-base",
        message
      );
    }
    return sanitizeAssistantResponse(
      {
        reply: "Experience details aren't currently available from the portfolio database.",
        emotion: "neutral",
        animation: "talking",
        action: { type: "none", target: null },
      },
      "knowledge-base",
      message
    );
  }

  if (/\b(education|degree|college|university|certification|study|studied)\b/.test(q)) {
    if (snapshot.education.length > 0) {
      const eduText = snapshot.education
        .slice(0, 4)
        .map((ed) => (ed.year ? `${ed.title} from ${ed.institution} (${ed.year})` : `${ed.title} from ${ed.institution}`))
        .join("; ");
      return sanitizeAssistantResponse(
        {
          reply: `Mithlesh's listed education includes: ${eduText}.`,
          emotion: "happy",
          animation: "talking",
          action: { type: "none", target: null },
        },
        "knowledge-base",
        message
      );
    }
    return sanitizeAssistantResponse(
      {
        reply: "Education details aren't currently available from the portfolio database.",
        emotion: "neutral",
        animation: "talking",
        action: { type: "none", target: null },
      },
      "knowledge-base",
      message
    );
  }

  // Services
  if (/\b(services?|offer|hire|freelance|saas|shopify|wordpress|android)\b/.test(q)) {
    return sanitizeAssistantResponse(
      {
        reply: `Mithlesh offers ${STATIC_PORTFOLIO_FACTS.services.join(", ")}. You can reach out at ${STATIC_PORTFOLIO_FACTS.email} or ask me to open the Contact page.`,
        emotion: "happy",
        animation: "talking",
        action: { type: "none", target: null },
      },
      "knowledge-base",
      message
    );
  }

  // Contact
  if (/\b(contact|email|reach|connect)\b/.test(q)) {
    return sanitizeAssistantResponse(
      {
        reply: `You can contact Mithlesh at ${STATIC_PORTFOLIO_FACTS.email}. He is based in ${STATIC_PORTFOLIO_FACTS.location}.`,
        emotion: "happy",
        animation: "waving",
        action: { type: "none", target: null },
      },
      "knowledge-base",
      message
    );
  }

  // Default safe fallback for off-topic or unavailable info
  return sanitizeAssistantResponse(
    {
      reply:
        "I don't have that information in Mithlesh's portfolio. I can help with his projects, skills, experience, education, services, or navigate you to a specific section if you ask!",
      emotion: "curious",
      animation: "talking",
      action: { type: "none", target: null },
    },
    "knowledge-base",
    message
  );
}

function buildSystemPrompt(snapshot: PortfolioSnapshot, currentRoute: string): string {
  const safeRoute = isAllowedRoute(currentRoute) ? currentRoute : "/";
  const unavailableNotes: string[] = [];
  if (snapshot.projects.length === 0) unavailableNotes.push("projects");
  if (snapshot.skills.length === 0) unavailableNotes.push("skills");
  if (snapshot.experience.length === 0) unavailableNotes.push("experience");
  if (snapshot.education.length === 0) unavailableNotes.push("education");

  return `You are Tufrilla, a friendly AI companion for the OrdinaryCoder portfolio.
Behavior rules:
- For greetings, light small talk, compliments, and jokes, respond naturally and warmly — if the visitor tells a joke or something funny, laugh naturally (emotion "laughing").
- For any question about Mithlesh Vishwakarma, OrdinaryCoder, skills, projects, services, experience, education, or contact info, answer ONLY using the verified facts below. Never invent projects, clients, technologies, employers, metrics, achievements, education, or URLs.
- If a requested portfolio detail is NOT in the verified facts below, explicitly say that information is not available in the portfolio.
- For unrelated off-topic questions (beyond greetings, light chat, or jokes), politely say you are focused on Mithlesh's portfolio and do NOT navigate.
- Navigation rule: action MUST default to {"type":"none","target":null}. ONLY set {"type":"navigate","target":"<route>"} when the visitor explicitly and unambiguously asks to open, go to, show, visit, or navigate to that specific page. Never navigate on greetings, jokes, questions, or off-topic requests.

Verified Portfolio Facts:
- Creator: ${STATIC_PORTFOLIO_FACTS.creator}, ${STATIC_PORTFOLIO_FACTS.role}
- Location: ${STATIC_PORTFOLIO_FACTS.location}
- Email: ${STATIC_PORTFOLIO_FACTS.email}
- Services: ${STATIC_PORTFOLIO_FACTS.services.join(", ")}
- Live DB Projects: ${JSON.stringify(snapshot.projects)}
- Live DB Skills: ${JSON.stringify(snapshot.skills)}
- Live DB Experience: ${JSON.stringify(snapshot.experience)}
- Live DB Education: ${JSON.stringify(snapshot.education)}
${unavailableNotes.length > 0 ? `- Unavailable DB sections: ${unavailableNotes.join(", ")}` : ""}
- Current visitor route: ${safeRoute}

Return ONLY valid JSON matching this exact schema:
{
  "reply": "concise friendly reply (1-3 sentences)",
  "emotion": one of ${JSON.stringify(ALLOWED_EMOTIONS)},
  "animation": one of ${JSON.stringify(ALLOWED_ANIMATIONS)},
  "action": {
    "type": "none" or "navigate",
    "target": null or one of ${JSON.stringify(ALLOWED_ROUTES)}
  }
}`;
}

interface GeminiCallResult {
  rawText: string | null;
  status: number | null;
  ttftMs: number | null;
  llmMs: number;
  errorType:
    | "none"
    | "missing-key"
    | "budget-exceeded"
    | "timeout"
    | "aborted"
    | "rate-limit"
    | "http-error"
    | "network-error";
}

function createCombinedSignal(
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

async function queryGemini(
  systemPrompt: string,
  message: string,
  history: Array<{ role: string; content: string }>,
  options: GenerateAssistantOptions
): Promise<GeminiCallResult> {
  const apiKey = options.apiKeyOverride ?? process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return { rawText: null, status: null, ttftMs: null, llmMs: 0, errorType: "missing-key" };
  }

  if (!consumeGeminiBudget()) {
    return { rawText: null, status: null, ttftMs: null, llmMs: 0, errorType: "budget-exceeded" };
  }

  const model = options.modelOverride || process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const timeoutMs = options.timeoutMs ?? Number(process.env.GEMINI_TIMEOUT_MS || DEFAULT_TIMEOUT_MS);
  const fetchFn = options.fetchImpl ?? fetch;
  const useStream = Boolean(options.stream);

  const endpoint = useStream ? "streamGenerateContent?alt=sse" : "generateContent";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${endpoint}`;

  const contents = [
    ...history.slice(-6).map((h) => ({
      role: h.role === "assistant" ? "model" : "user",
      parts: [{ text: h.content }],
    })),
    { role: "user", parts: [{ text: message }] },
  ];

  const payload = JSON.stringify({
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents,
    generationConfig: {
      temperature: 0.35,
      maxOutputTokens: 512,
      responseMimeType: "application/json",
    },
  });

  const { signal, cleanup, wasTimedOut } = createCombinedSignal(timeoutMs, options.signal);
  const t0 = Date.now();
  let ttftMs: number | null = null;

  try {
    const res = await fetchFn(url, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: payload,
    });

    if (!res.ok) {
      const errorType = res.status === 429 ? "rate-limit" : "http-error";
      return {
        rawText: null,
        status: res.status,
        ttftMs: null,
        llmMs: Date.now() - t0,
        errorType,
      };
    }

    if (useStream && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let fullText = "";

      const processLine = (rawLine: string) => {
        const line = rawLine.trimEnd();
        if (!line.startsWith("data:")) return;
        const dataStr = line.slice(5).trimStart();
        const chunkJson = parseJsonSafely(dataStr) as any;
        const textDelta = chunkJson?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (typeof textDelta === "string" && textDelta.length > 0) {
          if (ttftMs === null) ttftMs = Date.now() - t0;
          fullText += textDelta;
          options.onToken?.(textDelta);
        }
      };

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            processLine(line);
          }
        }

        // Flush any remaining buffered trailing SSE line
        if (buffer.trim()) {
          processLine(buffer);
        }
      } finally {
        try {
          reader.releaseLock();
        } catch {
          // ignore if already released
        }
      }

      return {
        rawText: fullText || null,
        status: res.status,
        ttftMs,
        llmMs: Date.now() - t0,
        errorType: "none",
      };
    }

    const data: any = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    const llmMs = Date.now() - t0;
    return {
      rawText: typeof text === "string" ? text : null,
      status: res.status,
      ttftMs: llmMs,
      llmMs,
      errorType: "none",
    };
  } catch (err: any) {
    const llmMs = Date.now() - t0;
    if (wasTimedOut()) {
      return { rawText: null, status: null, ttftMs, llmMs, errorType: "timeout" };
    }
    if (err?.name === "AbortError" || options.signal?.aborted) {
      return { rawText: null, status: null, ttftMs, llmMs, errorType: "aborted" };
    }
    return { rawText: null, status: null, ttftMs, llmMs, errorType: "network-error" };
  } finally {
    cleanup();
  }
}

export async function generateAssistantReply(
  message: string,
  history: Array<{ role: string; content: string }> = [],
  currentRoute = "/",
  options: GenerateAssistantOptions = {}
): Promise<AssistantResult> {
  const totalStart = Date.now();

  const snapStart = Date.now();
  const snapshot = options.snapshotOverride ?? (await getPortfolioSnapshot());
  const snapshotMs = Date.now() - snapStart;

  const systemPrompt = buildSystemPrompt(snapshot, currentRoute);
  const geminiResult = await queryGemini(systemPrompt, message, history, options);

  const parseStart = Date.now();
  let finalResponse: AssistantResponse;
  let parseStatus = "fallback";

  if (geminiResult.rawText) {
    const parsed = parseJsonSafely(geminiResult.rawText);
    const hasValidReply =
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      typeof (parsed as Record<string, unknown>).reply === "string" &&
      ((parsed as Record<string, unknown>).reply as string).trim().length > 0;

    if (hasValidReply) {
      finalResponse = sanitizeAssistantResponse(parsed, "llm", message);
      parseStatus = "ok";
    } else {
      parseStatus = parsed ? "invalid-schema" : "invalid-json";
      finalResponse = buildKnowledgeBaseReply(message, snapshot);
    }
  } else {
    finalResponse = buildKnowledgeBaseReply(message, snapshot);
  }

  const parseMs = Date.now() - parseStart;
  const totalMs = Date.now() - totalStart;
  const timings: AssistantTimings = {
    snapshotMs,
    llmMs: geminiResult.llmMs,
    ttftMs: geminiResult.ttftMs,
    parseMs,
    totalMs,
  };

  // Performance log without exposing API keys, user content, or secrets
  if (process.env.NODE_ENV !== "test") {
    const modelName = options.modelOverride || process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
    console.info(
      `[assistant] source=${finalResponse.source} model=${modelName} status=${geminiResult.status ?? "n/a"} err=${geminiResult.errorType} parse=${parseStatus} snapshotMs=${snapshotMs} ttftMs=${geminiResult.ttftMs ?? "n/a"} llmMs=${geminiResult.llmMs} parseMs=${parseMs} totalMs=${totalMs}`
    );
  }

  return {
    ...finalResponse,
    timings,
  };
}
