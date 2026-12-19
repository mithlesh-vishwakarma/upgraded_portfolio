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
  "blinking",
  "talking",
] as const;

export const ALLOWED_ANIMATIONS = [
  "idle",
  "walking",
  "running",
  "jumping",
  "sitting",
  "waving",
  "dancing",
  "talking",
  "thinking",
  "reacting",
] as const;

export const ALLOWED_ROUTES = [
  "/",
  "/about",
  "/projects",
  "/contact",
  "/articles",
  "/web-development",
  "/saas-development",
  "/ai-agent-development",
  "/shopify-development",
  "/ecommerce-development",
  "/web-app-development",
  "/android-app-development",
  "/wordpress-development",
  "/resume-mithlesh",
] as const;

export const ALLOWED_DESTINATIONS = [
  "home-corner",
  "hero-stage",
  "projects-spot",
  "about-spot",
  "contact-spot",
  "center-stage",
] as const;

export type CompanionEmotion = (typeof ALLOWED_EMOTIONS)[number];
export type CompanionAnimation = (typeof ALLOWED_ANIMATIONS)[number];
export type AllowedRoute = (typeof ALLOWED_ROUTES)[number];
export type AllowedDestination = (typeof ALLOWED_DESTINATIONS)[number];

export interface AssistantResponse {
  response: string;
  emotion: CompanionEmotion;
  animation: CompanionAnimation;
  navigationAction: { type: "navigate"; path: AllowedRoute; label?: string } | null;
  movementAction: { type: "move"; destination: AllowedDestination } | null;
  source: "llm" | "knowledge-base";
}

interface PortfolioSnapshot {
  fetchedAt: number;
  projects: Array<{ name: string; description: string; tech_stack?: string; live_url?: string }>;
  skills: Array<{ name: string; category?: string }>;
  experience: Array<{ role: string; company: string; duration?: string }>;
  education: Array<{ degree: string; institution: string; year?: string }>;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
let cachedSnapshot: PortfolioSnapshot | null = null;

const STATIC_PORTFOLIO_FACTS = {
  creator: "Mithlesh Vishwakarma (OrdinaryCoder)",
  role: "Full Stack Engineer & Software Developer",
  location: "Surat, Gujarat, India (Available globally for remote work)",
  email: "mithlesh.workplace@gmail.com",
  coreStack: [
    "React",
    "TypeScript",
    "Node.js",
    "Express.js",
    "MongoDB",
    "PostgreSQL / Supabase",
    "Tailwind CSS",
    "Python",
    "Next.js",
    "WordPress",
    "Shopify (Liquid)",
  ],
  services: [
    "Custom Web Development",
    "SaaS Product Development",
    "AI Agent & LLM Integration",
    "Shopify Store Development",
    "E-Commerce Development",
    "Custom Web Applications (MERN)",
    "Android App Development",
    "WordPress Development",
  ],
  featuredProjects: [
    {
      name: "Personal-Portfolio (OrdinaryCoder)",
      description:
        "Modern full-stack portfolio with React, TypeScript, Tailwind CSS, Framer Motion, Three.js VRM companion, and Node.js/Supabase backend.",
    },
    {
      name: "Sarda Chemical Corporation",
      description:
        "SEO-optimized industrial corporate website showcasing chemical products and manufacturing capabilities.",
    },
  ],
};

async function getPortfolioSnapshot(): Promise<PortfolioSnapshot> {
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

  try {
    const [projRes, skillRes, expRes, eduRes] = await Promise.all([
      supabase.from("projects").select("name, short_description, tech_stack, live_url").limit(12),
      supabase.from("skills").select("name, category").limit(30),
      supabase.from("experience").select("role, company, duration").limit(10),
      supabase.from("education").select("degree, institution, year").limit(10),
    ]);

    if (!projRes.error && projRes.data) {
      snapshot.projects = projRes.data.map((p: any) => ({
        name: String(p.name || ""),
        description: String(p.short_description || ""),
        tech_stack: Array.isArray(p.tech_stack) ? p.tech_stack.join(", ") : String(p.tech_stack || ""),
        live_url: p.live_url ? String(p.live_url) : undefined,
      }));
    }
    if (!skillRes.error && skillRes.data) {
      snapshot.skills = skillRes.data.map((s: any) => ({
        name: String(s.name || ""),
        category: s.category ? String(s.category) : undefined,
      }));
    }
    if (!expRes.error && expRes.data) {
      snapshot.experience = expRes.data.map((e: any) => ({
        role: String(e.role || ""),
        company: String(e.company || ""),
        duration: e.duration ? String(e.duration) : undefined,
      }));
    }
    if (!eduRes.error && eduRes.data) {
      snapshot.education = eduRes.data.map((ed: any) => ({
        degree: String(ed.degree || ""),
        institution: String(ed.institution || ""),
        year: ed.year ? String(ed.year) : undefined,
      }));
    }
  } catch {
    // Fallback gracefully to static verified facts
  }

  cachedSnapshot = snapshot;
  return snapshot;
}

export function sanitizeAssistantResponse(raw: any, source: "llm" | "knowledge-base"): AssistantResponse {
  const responseText =
    typeof raw?.response === "string" && raw.response.trim().length > 0
      ? raw.response.trim().slice(0, 800)
      : "Hi! I'm Tufrilla, OrdinaryCoder's AI companion. Ask me about Mithlesh's skills, projects, services, or how to get in touch!";

  const emotion: CompanionEmotion = ALLOWED_EMOTIONS.includes(raw?.emotion)
    ? raw.emotion
    : "happy";

  const animation: CompanionAnimation = ALLOWED_ANIMATIONS.includes(raw?.animation)
    ? raw.animation
    : "talking";

  let navigationAction: AssistantResponse["navigationAction"] = null;
  if (
    raw?.navigationAction &&
    raw.navigationAction.type === "navigate" &&
    ALLOWED_ROUTES.includes(raw.navigationAction.path)
  ) {
    navigationAction = {
      type: "navigate",
      path: raw.navigationAction.path,
      label: typeof raw.navigationAction.label === "string" ? raw.navigationAction.label.slice(0, 60) : undefined,
    };
  }

  let movementAction: AssistantResponse["movementAction"] = null;
  if (
    raw?.movementAction &&
    raw.movementAction.type === "move" &&
    ALLOWED_DESTINATIONS.includes(raw.movementAction.destination)
  ) {
    movementAction = {
      type: "move",
      destination: raw.movementAction.destination,
    };
  }

  return {
    response: responseText,
    emotion,
    animation,
    navigationAction,
    movementAction,
    source,
  };
}

function buildKnowledgeBaseReply(message: string, snapshot: PortfolioSnapshot): AssistantResponse {
  const q = message.toLowerCase();

  // Navigation intents
  if (/\b(go to|open|show|take me|navigate|visit)\b.*\b(project|work|portfolio)\b/.test(q) || q.includes("show me your projects")) {
    return sanitizeAssistantResponse(
      {
        response:
          "Sure! Let's head over to the Projects page where you can explore Mithlesh's client and personal work.",
        emotion: "excited",
        animation: "waving",
        navigationAction: { type: "navigate", path: "/projects", label: "Projects" },
        movementAction: { type: "move", destination: "projects-spot" },
      },
      "knowledge-base"
    );
  }

  if (/\b(go to|open|show|take me|navigate|visit)\b.*\b(about|skill|experience|background|education)\b/.test(q)) {
    return sanitizeAssistantResponse(
      {
        response:
          "Taking you to the About page! There you can see Mithlesh's skills, experience, and engineering background.",
        emotion: "happy",
        animation: "walking",
        navigationAction: { type: "navigate", path: "/about", label: "About" },
        movementAction: { type: "move", destination: "about-spot" },
      },
      "knowledge-base"
    );
  }

  if (/\b(go to|open|show|take me|navigate|visit)\b.*\b(contact|hire|email|reach)\b/.test(q)) {
    return sanitizeAssistantResponse(
      {
        response:
          "Let's open the Contact page! You can send a message directly or email mithlesh.workplace@gmail.com.",
        emotion: "happy",
        animation: "waving",
        navigationAction: { type: "navigate", path: "/contact", label: "Contact" },
        movementAction: { type: "move", destination: "contact-spot" },
      },
      "knowledge-base"
    );
  }

  if (/\b(go to|open|show|take me|navigate|visit)\b.*\b(home|main|start)\b/.test(q)) {
    return sanitizeAssistantResponse(
      {
        response: "Heading back to the home page!",
        emotion: "happy",
        animation: "walking",
        navigationAction: { type: "navigate", path: "/", label: "Home" },
        movementAction: { type: "move", destination: "home-corner" },
      },
      "knowledge-base"
    );
  }

  // Information queries
  if (/\b(who|creator|created|owner|mithlesh|ordinarycoder|developer)\b/.test(q) && /\b(who|created|made|built|behind|is)\b/.test(q)) {
    return sanitizeAssistantResponse(
      {
        response:
          "OrdinaryCoder was created by Mithlesh Vishwakarma, a Full Stack Engineer & Software Developer based in Surat, Gujarat, India. He builds fast web apps, SaaS platforms, AI integrations, and custom digital products.",
        emotion: "happy",
        animation: "talking",
        navigationAction: null,
        movementAction: null,
      },
      "knowledge-base"
    );
  }

  if (/\b(skill|tech|stack|technologies|language|framework)\b/.test(q)) {
    const dbSkills = snapshot.skills.map((s) => s.name).filter(Boolean);
    const skillsList =
      dbSkills.length > 0 ? dbSkills.slice(0, 12).join(", ") : STATIC_PORTFOLIO_FACTS.coreStack.join(", ");
    return sanitizeAssistantResponse(
      {
        response: `Mithlesh works with ${skillsList}. He focuses on clean TypeScript/React frontends and scalable Node.js, Express, and database backends.`,
        emotion: "curious",
        animation: "talking",
        navigationAction: null,
        movementAction: null,
      },
      "knowledge-base"
    );
  }

  if (/\b(project|built|work|case study|portfolio)\b/.test(q)) {
    const dbProjects = snapshot.projects.map((p) => p.name).filter(Boolean);
    const projText =
      dbProjects.length > 0
        ? dbProjects.slice(0, 5).join(", ")
        : STATIC_PORTFOLIO_FACTS.featuredProjects.map((p) => p.name).join(" and ");
    return sanitizeAssistantResponse(
      {
        response: `Mithlesh has built projects including ${projText}. Would you like me to take you to the Projects page to inspect them in detail?`,
        emotion: "excited",
        animation: "talking",
        navigationAction: null,
        movementAction: null,
      },
      "knowledge-base"
    );
  }

  if (/\b(service|offer|build|website|app|saas|shopify|wordpress|android|hire|freelance)\b/.test(q)) {
    return sanitizeAssistantResponse(
      {
        response:
          "Yes! Mithlesh offers Custom Web Development, SaaS Product Development, AI Agent & LLM Integration, Shopify & E-Commerce Stores, Custom MERN Web Apps, WordPress, and Android App Development. You can reach out via the Contact page to discuss your project!",
        emotion: "happy",
        animation: "talking",
        navigationAction: null,
        movementAction: null,
      },
      "knowledge-base"
    );
  }

  if (/\b(experience|background|career|job|education|degree)\b/.test(q)) {
    const expText =
      snapshot.experience.length > 0
        ? snapshot.experience.map((e) => `${e.role} at ${e.company}`).slice(0, 3).join("; ")
        : "Full Stack Software Development across personal and freelance client projects";
    return sanitizeAssistantResponse(
      {
        response: `Mithlesh's background includes ${expText}. Check out the About page for his full timeline and education!`,
        emotion: "thinking",
        animation: "talking",
        navigationAction: null,
        movementAction: null,
      },
      "knowledge-base"
    );
  }

  if (/\b(contact|email|reach|message|connect)\b/.test(q)) {
    return sanitizeAssistantResponse(
      {
        response:
          "You can contact Mithlesh at mithlesh.workplace@gmail.com or through the Contact page form. He is based in Surat, Gujarat, India and available globally.",
        emotion: "happy",
        animation: "waving",
        navigationAction: null,
        movementAction: null,
      },
      "knowledge-base"
    );
  }

  if (/\b(jump|dance|wave|sit|hello|hi|hey)\b/.test(q)) {
    if (q.includes("jump")) {
      return sanitizeAssistantResponse(
        { response: "Yay! Watch this!", emotion: "excited", animation: "jumping", navigationAction: null, movementAction: null },
        "knowledge-base"
      );
    }
    if (q.includes("dance")) {
      return sanitizeAssistantResponse(
        { response: "Let's dance a little!", emotion: "laughing", animation: "dancing", navigationAction: null, movementAction: null },
        "knowledge-base"
      );
    }
    if (q.includes("sit")) {
      return sanitizeAssistantResponse(
        { response: "Taking a quick breather!", emotion: "happy", animation: "sitting", navigationAction: null, movementAction: null },
        "knowledge-base"
      );
    }
    return sanitizeAssistantResponse(
      {
        response:
          "Hello! I'm Tufrilla, OrdinaryCoder's 3D AI companion. Ask me about Mithlesh's projects, skills, services, or tell me which page you'd like to visit!",
        emotion: "happy",
        animation: "waving",
        navigationAction: null,
        movementAction: null,
      },
      "knowledge-base"
    );
  }

  return sanitizeAssistantResponse(
    {
      response:
        "I'm Tufrilla, OrdinaryCoder's companion! I can tell you about Mithlesh Vishwakarma's skills, projects, services, experience, or help you navigate to About, Projects, or Contact.",
      emotion: "curious",
      animation: "talking",
      navigationAction: null,
      movementAction: null,
    },
    "knowledge-base"
  );
}

async function queryGemini(
  systemPrompt: string,
  message: string,
  history: Array<{ role: string; content: string }>
): Promise<any | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const contents = [
    ...history.slice(-6).map((h) => ({
      role: h.role === "assistant" ? "model" : "user",
      parts: [{ text: h.content }],
    })),
    { role: "user", parts: [{ text: message }] },
  ];

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 800,
        responseMimeType: "application/json",
        thinkingConfig: { thinkingBudget: 0 },
      },
    }),
  });

  if (!res.ok) {
    console.warn(`Gemini API error: HTTP ${res.status}`);
    return null;
  }
  const data: any = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return null;
  return JSON.parse(text);
}

export async function generateAssistantReply(
  message: string,
  history: Array<{ role: string; content: string }> = [],
  currentRoute = "/"
): Promise<AssistantResponse> {
  const snapshot = await getPortfolioSnapshot();

  const systemPrompt = `You are Tufrilla, a friendly anime-style 3D AI companion for the OrdinaryCoder portfolio.
Behavior rules:
- For greetings, light small talk, compliments, and jokes, respond naturally and warmly — if the visitor tells a joke or something funny, laugh naturally (e.g. emotion "laughing") and play along briefly.
- For any question about Mithlesh Vishwakarma, OrdinaryCoder, skills, projects, services, experience, education, or contact info, answer ONLY using the verified facts below. Never invent projects, employers, metrics, or external URLs.
- For unrelated off-topic questions (beyond greetings, light chat, or jokes), politely decline and steer the visitor back to exploring Mithlesh's portfolio, skills, projects, or services.
Verified Portfolio Facts:
- Creator: ${STATIC_PORTFOLIO_FACTS.creator}, ${STATIC_PORTFOLIO_FACTS.role}
- Location: ${STATIC_PORTFOLIO_FACTS.location}
- Email: ${STATIC_PORTFOLIO_FACTS.email}
- Core Stack: ${STATIC_PORTFOLIO_FACTS.coreStack.join(", ")}
- Services: ${STATIC_PORTFOLIO_FACTS.services.join(", ")}
- Live DB Projects: ${JSON.stringify(snapshot.projects)}
- Live DB Skills: ${JSON.stringify(snapshot.skills)}
- Live DB Experience: ${JSON.stringify(snapshot.experience)}
- Live DB Education: ${JSON.stringify(snapshot.education)}
- Current visitor route: ${currentRoute}

Return ONLY valid JSON with this exact schema:
{
  "response": "concise friendly reply (1-3 sentences)",
  "emotion": one of ${JSON.stringify(ALLOWED_EMOTIONS)},
  "animation": one of ${JSON.stringify(ALLOWED_ANIMATIONS)},
  "navigationAction": null or {"type":"navigate","path": one of ${JSON.stringify(ALLOWED_ROUTES)},"label":"short label"},
  "movementAction": null or {"type":"move","destination": one of ${JSON.stringify(ALLOWED_DESTINATIONS)}}
}`;

  try {
    const llmRaw = await queryGemini(systemPrompt, message, history);
    if (llmRaw && typeof llmRaw.response === "string") {
      return sanitizeAssistantResponse(llmRaw, "llm");
    }
  } catch (err) {
    console.warn("LLM assistant fallback triggered:", (err as Error)?.message);
  }

  return buildKnowledgeBaseReply(message, snapshot);
}
