import test from "node:test";
import assert from "node:assert/strict";
import {
  extractStreamedReplyText,
  parseSseBuffer,
  safeParseJsonObject,
} from "../src/assistant/sseParser.ts";

test("1. parseSseBuffer handles split chunks, CRLF, and multiple events", () => {
  const part1 = "event: token\r\ndata: {\"delta\":\"Hel";
  const r1 = parseSseBuffer("", part1);
  assert.equal(r1.events.length, 0);
  assert.ok(r1.rest.includes("event: token"));

  const part2 = "lo\"}\r\n\r\nevent: final\r\ndata: {\"reply\":\"Hello\"}\r\n\r\n";
  const r2 = parseSseBuffer(r1.rest, part2);
  assert.equal(r2.events.length, 2);
  assert.equal(r2.events[0].event, "token");
  assert.equal(r2.events[0].data, '{"delta":"Hello"}');
  assert.equal(r2.events[1].event, "final");
  assert.equal(r2.events[1].data, '{"reply":"Hello"}');
  assert.equal(r2.rest, "");
});

test("2. extractStreamedReplyText progressively extracts prose and decodes escapes", () => {
  assert.equal(extractStreamedReplyText('{"rep'), "");
  assert.equal(extractStreamedReplyText('{"reply":"Hello'), "Hello");
  assert.equal(extractStreamedReplyText('{"reply":"Hello \\"world\\"\\nLine 2'), 'Hello "world"\nLine 2');
  // Incomplete backslash escape at boundary waits cleanly
  assert.equal(extractStreamedReplyText('{"reply":"Hi\\'), "Hi");
  // Incomplete unicode escape waits cleanly
  assert.equal(extractStreamedReplyText('{"reply":"Hi\\u00'), "Hi");
  assert.equal(extractStreamedReplyText('{"reply":"Hi\\u0021"}'), "Hi!");
});

test("3. extractStreamedReplyText never leaks action/navigation fields from partial JSON", () => {
  const partial =
    '{"reply":"Check this out","emotion":"happy","action":{"type":"navigate","target":"/projects"}}';
  const extracted = extractStreamedReplyText(partial);
  assert.equal(extracted, "Check this out");
  assert.ok(!extracted.includes("navigate"));
  assert.ok(!extracted.includes("/projects"));
});

test("4. safeParseJsonObject rejects malformed JSON and non-objects", () => {
  assert.equal(safeParseJsonObject("{broken"), null);
  assert.equal(safeParseJsonObject("[1,2,3]"), null);
  assert.equal(safeParseJsonObject('"string"'), null);
  assert.equal(safeParseJsonObject("null"), null);
  assert.deepEqual(safeParseJsonObject('{"delta":"ok"}'), { delta: "ok" });
});

/**
 * Helper matching assistantApi.streamAssistantMessage behavior over fetch + ReadableStream
 * so we verify end-to-end SSE protocol handling without browser globals or Vite import.meta.
 */
async function consumeSseStream(chunks, opts = {}) {
  const sseBody = new ReadableStream({
    start(controller) {
      if (opts.hang) return;
      for (const c of chunks) {
        controller.enqueue(new TextEncoder().encode(c));
      }
      controller.close();
    },
  });

  const controller = new AbortController();
  let timedOut = false;
  const timer = opts.timeoutMs
    ? setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, opts.timeoutMs)
    : null;

  const onExternalAbort = () => controller.abort();
  opts.signal?.addEventListener("abort", onExternalAbort, { once: true });

  const emittedTokens = [];
  let rawJsonBuffer = "";
  let lastReply = "";
  let finalPayload = null;
  let streamError = null;
  let malformedCount = 0;

  try {
    if (opts.signal?.aborted) {
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    }

    const res = new Response(sseBody, {
      status: opts.status ?? 200,
      headers: { "Content-Type": "text/event-stream" },
    });

    if (!res.ok || !res.body) throw new Error(`SSE HTTP ${res.status}`);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let sseBuffer = "";

    while (true) {
      if (controller.signal.aborted) {
        const err = new Error("Aborted");
        err.name = "AbortError";
        throw err;
      }
      const { done, value } = await Promise.race([
        reader.read(),
        new Promise((_r, rej) => {
          controller.signal.addEventListener(
            "abort",
            () => {
              const err = new Error("Aborted");
              err.name = "AbortError";
              rej(err);
            },
            { once: true }
          );
        }),
      ]);
      if (done) break;
      const { events, rest } = parseSseBuffer(sseBuffer, decoder.decode(value, { stream: true }));
      sseBuffer = rest;

      for (const evt of events) {
        const parsed = safeParseJsonObject(evt.data);
        if (!parsed) {
          malformedCount += 1;
          continue;
        }
        if (evt.event === "token" && typeof parsed.delta === "string") {
          rawJsonBuffer += parsed.delta;
          const visible = extractStreamedReplyText(rawJsonBuffer);
          if (visible && visible !== lastReply) {
            lastReply = visible;
            emittedTokens.push(visible);
          }
        } else if (evt.event === "final") {
          finalPayload = parsed;
        } else if (evt.event === "error") {
          streamError = parsed.message || "error";
        }
      }
    }

    if (finalPayload) {
      return { ok: true, usedFallback: false, emittedTokens, finalPayload, malformedCount };
    }
    throw new Error(streamError || "Incomplete stream");
  } catch (err) {
    if (opts.signal?.aborted) {
      return { ok: false, aborted: true, usedFallback: false, emittedTokens, malformedCount };
    }
    if (timedOut || err) {
      return { ok: true, usedFallback: true, reason: timedOut ? "timeout" : err.message, emittedTokens, malformedCount };
    }
  } finally {
    if (timer) clearTimeout(timer);
    opts.signal?.removeEventListener("abort", onExternalAbort);
  }
}

test("5. Full SSE token stream emits progressive reply and completes on final", async () => {
  const result = await consumeSseStream([
    'event: token\ndata: {"delta":"{\\"reply\\":\\"Hi "}\n\n',
    'event: token\ndata: {"delta":"there!\\",\\"emotion\\":\\"happy\\"}"}\n\n',
    'event: final\ndata: {"reply":"Hi there!","emotion":"happy","animation":"waving","action":{"type":"none","target":null},"source":"llm"}\n\n',
  ]);
  assert.equal(result.usedFallback, false);
  assert.deepEqual(result.emittedTokens, ["Hi ", "Hi there!"]);
  assert.equal(result.finalPayload.reply, "Hi there!");
  assert.equal(result.finalPayload.emotion, "happy");
});

test("6. Malformed SSE events are skipped without breaking valid stream", async () => {
  const result = await consumeSseStream([
    "event: token\ndata: {not valid json\n\n",
    'event: token\ndata: {"delta":"{\\"reply\\":\\"Recovered!\\"}"}\n\n',
    'event: final\ndata: {"reply":"Recovered!","emotion":"neutral","animation":"idle","action":{"type":"none","target":null}}\n\n',
  ]);
  assert.equal(result.usedFallback, false);
  assert.equal(result.malformedCount, 1);
  assert.deepEqual(result.emittedTokens, ["Recovered!"]);
  assert.equal(result.finalPayload.reply, "Recovered!");
});

test("7. SSE error event triggers fallback", async () => {
  const result = await consumeSseStream([
    'event: error\ndata: {"message":"Unable to process"}\n\n',
  ]);
  assert.equal(result.usedFallback, true);
  assert.equal(result.reason, "Unable to process");
});

test("8. Incomplete or empty SSE stream triggers fallback", async () => {
  const empty = await consumeSseStream([]);
  assert.equal(empty.usedFallback, true);

  const partialOnly = await consumeSseStream([
    'event: token\ndata: {"delta":"{\\"reply\\":\\"Half"}\n\n',
  ]);
  assert.equal(partialOnly.usedFallback, true);
});

test("9. Stream timeout falls back gracefully", async () => {
  const result = await consumeSseStream([], { hang: true, timeoutMs: 40 });
  assert.equal(result.usedFallback, true);
  assert.equal(result.reason, "timeout");
});

test("10. Intentional AbortController cancellation never triggers fallback", async () => {
  const ac = new AbortController();
  setTimeout(() => ac.abort(), 20);
  const result = await consumeSseStream([], { hang: true, signal: ac.signal });
  assert.equal(result.aborted, true);
  assert.equal(result.usedFallback, false);
});
