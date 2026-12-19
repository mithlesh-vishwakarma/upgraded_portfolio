const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";

const {
  ALLOWED_EMOTIONS,
  ALLOWED_ANIMATIONS,
  ALLOWED_ROUTES,
  sanitizeAssistantResponse,
  detectExplicitNavigationTarget,
  generateAssistantReply,
  buildKnowledgeBaseReply,
} = require("../dist/services/assistantService");

const MOCK_SNAPSHOT = {
  fetchedAt: Date.now(),
  projects: [
    { name: "Sarda Chemical Corporations", description: "Corporate website", tech_stack: "React" },
    { name: "Bastion Research", description: "Research platform", tech_stack: "Next.js" },
  ],
  skills: [{ name: "React", percentage: 90 }, { name: "TypeScript", percentage: 85 }],
  experience: [{ role: "Frontend Developer", company: "Techautm Solutions", duration: "Oct 2025 - Present" }],
  education: [{ title: "BCA", institution: "IGNOU", year: "2019-2024", grade: "6.3 CGPA" }],
};

function makeGeminiResponse(obj) {
  return async () =>
    new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: typeof obj === "string" ? obj : JSON.stringify(obj) }] } }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
}

test("1. Greeting returns friendly llm reply without navigation", async () => {
  const res = await generateAssistantReply("Hey Tufrilla!", [], "/", {
    apiKeyOverride: "test-key",
    snapshotOverride: MOCK_SNAPSHOT,
    fetchImpl: makeGeminiResponse({
      reply: "Hello! Great to see you at OrdinaryCoder!",
      emotion: "happy",
      animation: "waving",
      action: { type: "none", target: null },
    }),
  });
  assert.equal(res.source, "llm");
  assert.equal(res.emotion, "happy");
  assert.equal(res.animation, "waving");
  assert.deepEqual(res.action, { type: "none", target: null });
});

test("2. Joke returns laughing reply without navigation", async () => {
  const res = await generateAssistantReply("Tell me a joke", [], "/", {
    apiKeyOverride: "test-key",
    snapshotOverride: MOCK_SNAPSHOT,
    fetchImpl: makeGeminiResponse({
      reply: "Why do programmers prefer dark mode? Because light attracts bugs!",
      emotion: "laughing",
      animation: "reacting",
      action: { type: "navigate", target: "/projects" },
    }),
  });
  assert.equal(res.source, "llm");
  assert.equal(res.emotion, "laughing");
  // Navigation guard must strip navigation on a joke
  assert.deepEqual(res.action, { type: "none", target: null });
});

test("3. Portfolio question returns facts without navigation", async () => {
  const res = await generateAssistantReply("What skills do you have?", [], "/", {
    apiKeyOverride: "test-key",
    snapshotOverride: MOCK_SNAPSHOT,
    fetchImpl: makeGeminiResponse({
      reply: "Mithlesh works with React and TypeScript.",
      emotion: "curious",
      animation: "talking",
      action: { type: "navigate", target: "/about" },
    }),
  });
  assert.equal(res.source, "llm");
  assert.match(res.reply, /React/);
  assert.deepEqual(res.action, { type: "none", target: null });
});

test("4. Off-topic question (Paris) never triggers navigation", async () => {
  const res = await generateAssistantReply("What is the weather in Paris?", [], "/", {
    apiKeyOverride: "test-key",
    snapshotOverride: MOCK_SNAPSHOT,
    fetchImpl: makeGeminiResponse({
      reply: "I'm focused on Mithlesh's portfolio and can't check the weather in Paris.",
      emotion: "curious",
      animation: "talking",
      action: { type: "navigate", target: "/projects" },
    }),
  });
  assert.equal(res.source, "llm");
  assert.deepEqual(res.action, { type: "none", target: null });
});

test("5. Explicit navigation requests allow exact matching route", async () => {
  const projRes = await generateAssistantReply("Show me your projects", [], "/", {
    apiKeyOverride: "test-key",
    snapshotOverride: MOCK_SNAPSHOT,
    fetchImpl: makeGeminiResponse({
      reply: "Opening Projects!",
      emotion: "excited",
      animation: "waving",
      action: { type: "navigate", target: "/projects" },
    }),
  });
  assert.deepEqual(projRes.action, { type: "navigate", target: "/projects" });

  const contactRes = await generateAssistantReply("Open your contact page", [], "/", {
    apiKeyOverride: "test-key",
    snapshotOverride: MOCK_SNAPSHOT,
    fetchImpl: makeGeminiResponse({
      reply: "Opening Contact!",
      emotion: "happy",
      animation: "waving",
      action: { type: "navigate", target: "/contact" },
    }),
  });
  assert.deepEqual(contactRes.action, { type: "navigate", target: "/contact" });

  assert.equal(detectExplicitNavigationTarget("Take me to the resume page"), "/resume-mithlesh");
});

test("6. Ambiguous navigation requests never navigate", () => {
  assert.equal(detectExplicitNavigationTarget("Maybe show me something cool"), null);
  assert.equal(detectExplicitNavigationTarget("I wonder what projects he built?"), null);
  assert.equal(detectExplicitNavigationTarget("Show me how React works"), null);
  assert.equal(detectExplicitNavigationTarget("Go to Paris"), null);
  assert.equal(detectExplicitNavigationTarget("Open admin dashboard"), null);
});

test("7. Invalid JSON from Gemini triggers safe knowledge-base fallback", async () => {
  const res = await generateAssistantReply("What projects has Mithlesh built?", [], "/", {
    apiKeyOverride: "test-key",
    snapshotOverride: MOCK_SNAPSHOT,
    fetchImpl: makeGeminiResponse("Enterprise { broken json"),
  });
  assert.equal(res.source, "knowledge-base");
  assert.match(res.reply, /Sarda Chemical Corporations/);
  assert.deepEqual(res.action, { type: "none", target: null });
});

test("8. Missing response fields fall back to safe defaults", () => {
  const res = sanitizeAssistantResponse({}, "llm", "hi");
  assert.ok(res.reply.length > 0);
  assert.equal(res.emotion, "neutral");
  assert.equal(res.animation, "idle");
  assert.deepEqual(res.action, { type: "none", target: null });
});

test("9. Invalid emotion is rejected and defaults to neutral", () => {
  const res = sanitizeAssistantResponse(
    { reply: "Hi", emotion: "blinking_evil_hack", animation: "waving", action: { type: "none", target: null } },
    "llm",
    "hi"
  );
  assert.equal(res.emotion, "neutral");
  assert.ok(ALLOWED_EMOTIONS.includes(res.emotion));
});

test("10. Invalid animation is rejected and defaults to idle", () => {
  const res = sanitizeAssistantResponse(
    { reply: "Hi", emotion: "happy", animation: "teleporting_laser", action: { type: "none", target: null } },
    "llm",
    "hi"
  );
  assert.equal(res.animation, "idle");
  assert.ok(ALLOWED_ANIMATIONS.includes(res.animation));
});

test("11. Invalid or dangerous routes are rejected", () => {
  for (const badRoute of ["/admin/dashboard", "https://evil.com", "javascript:alert(1)", "/projects/123", "../etc/passwd"]) {
    const res = sanitizeAssistantResponse(
      { reply: "Go", emotion: "happy", animation: "waving", action: { type: "navigate", target: badRoute } },
      "llm",
      "Open your projects"
    );
    assert.deepEqual(res.action, { type: "none", target: null }, `should reject ${badRoute}`);
    assert.ok(!ALLOWED_ROUTES.includes(badRoute));
  }
});

test("12. Gemini HTTP 500 failure falls back gracefully", async () => {
  const res = await generateAssistantReply("Hello!", [], "/", {
    apiKeyOverride: "test-key",
    snapshotOverride: MOCK_SNAPSHOT,
    fetchImpl: async () => new Response("Internal error", { status: 500 }),
  });
  assert.equal(res.source, "knowledge-base");
  assert.equal(res.emotion, "happy");
  assert.deepEqual(res.action, { type: "none", target: null });
});

test("13. Gemini request timeout aborts cleanly and falls back", async () => {
  const res = await generateAssistantReply("Hello!", [], "/", {
    apiKeyOverride: "test-key",
    snapshotOverride: MOCK_SNAPSHOT,
    timeoutMs: 40,
    fetchImpl: async (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      }),
  });
  assert.equal(res.source, "knowledge-base");
  assert.ok(res.timings.llmMs >= 30);
});

test("14. Gemini HTTP 429 rate limit falls back gracefully", async () => {
  const res = await generateAssistantReply("Tell me a joke", [], "/", {
    apiKeyOverride: "test-key",
    snapshotOverride: MOCK_SNAPSHOT,
    fetchImpl: async () => new Response("Rate limited", { status: 429 }),
  });
  assert.equal(res.source, "knowledge-base");
  assert.equal(res.emotion, "laughing");
  assert.deepEqual(res.action, { type: "none", target: null });
});

test("15. Streaming SSE parses tokens and reports TTFT", async () => {
  const tokens = [];
  const sseChunks = [
    'data: {"candidates":[{"content":{"parts":[{"text":"{\\"reply\\":\\"Hi! "}]}}]}\n\n',
    'data: {"candidates":[{"content":{"parts":[{"text":"Welcome!\\",\\"emotion\\":\\"happy\\",\\"animation\\":\\"waving\\",\\"action\\":{\\"type\\":\\"none\\",\\"target\\":null}}"}]}}]}\n\n',
  ];
  const res = await generateAssistantReply("Hi", [], "/", {
    apiKeyOverride: "test-key",
    snapshotOverride: MOCK_SNAPSHOT,
    stream: true,
    onToken: (d) => tokens.push(d),
    fetchImpl: async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            for (const c of sseChunks) controller.enqueue(new TextEncoder().encode(c));
            controller.close();
          },
        }),
        { status: 200, headers: { "Content-Type": "text/event-stream" } }
      ),
  });
  assert.equal(res.source, "llm");
  assert.equal(res.reply, "Hi! Welcome!");
  assert.equal(tokens.length, 2);
  assert.notEqual(res.timings.ttftMs, null);
});

test("16. Empty DB snapshot reports unavailable info instead of inventing", () => {
  const emptySnapshot = { fetchedAt: Date.now(), projects: [], skills: [], experience: [], education: [] };
  const skillsReply = buildKnowledgeBaseReply("What skills do you have?", emptySnapshot);
  assert.match(skillsReply.reply, /isn't currently available/i);
  const eduReply = buildKnowledgeBaseReply("What is Mithlesh's education?", emptySnapshot);
  assert.match(eduReply.reply, /aren't currently available/i);
});
