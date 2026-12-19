export interface ParsedSseEvent {
  event: string;
  data: string;
}

/**
 * Incrementally parses SSE frames from a text buffer.
 * Handles both \r\n and \n line endings and preserves incomplete trailing frames.
 */
export function parseSseBuffer(
  existingBuffer: string,
  incomingChunk: string
): { events: ParsedSseEvent[]; rest: string } {
  const combined = (existingBuffer + incomingChunk).replace(/\r\n/g, "\n");
  const blocks = combined.split("\n\n");
  const rest = blocks.pop() ?? "";
  const events: ParsedSseEvent[] = [];

  for (const block of blocks) {
    if (!block.trim()) continue;
    const lines = block.split("\n");
    let eventName = "message";
    const dataLines: string[] = [];

    for (const line of lines) {
      if (!line || line.startsWith(":")) continue;
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim() || "message";
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }

    if (dataLines.length > 0) {
      events.push({ event: eventName, data: dataLines.join("\n") });
    }
  }

  return { events, rest };
}

/**
 * Safely extracts the partial or complete string value of `"reply"` from an
 * accumulating JSON buffer so the UI renders clean prose instead of raw JSON.
 * Never interprets or returns action/navigation fields.
 */
export function extractStreamedReplyText(rawJsonBuffer: string): string {
  const keyMatch = /"reply"\s*:\s*"/.exec(rawJsonBuffer);
  if (!keyMatch) return "";

  let i = keyMatch.index + keyMatch[0].length;
  let out = "";

  while (i < rawJsonBuffer.length) {
    const ch = rawJsonBuffer[i];
    if (ch === '"') {
      // Complete reply string reached
      break;
    }
    if (ch === "\\") {
      if (i + 1 >= rawJsonBuffer.length) {
        // Incomplete escape sequence at chunk boundary; wait for next token
        break;
      }
      const next = rawJsonBuffer[i + 1];
      switch (next) {
        case '"':
          out += '"';
          i += 2;
          break;
        case "\\":
          out += "\\";
          i += 2;
          break;
        case "/":
          out += "/";
          i += 2;
          break;
        case "b":
          out += "\b";
          i += 2;
          break;
        case "f":
          out += "\f";
          i += 2;
          break;
        case "n":
          out += "\n";
          i += 2;
          break;
        case "r":
          out += "\r";
          i += 2;
          break;
        case "t":
          out += "\t";
          i += 2;
          break;
        case "u": {
          const hex = rawJsonBuffer.slice(i + 2, i + 6);
          if (hex.length < 4) {
            // Incomplete unicode escape; wait for next chunk
            return out;
          }
          if (/^[0-9a-fA-F]{4}$/.test(hex)) {
            out += String.fromCharCode(parseInt(hex, 16));
          }
          i += 6;
          break;
        }
        default:
          out += next;
          i += 2;
          break;
      }
      continue;
    }
    out += ch;
    i += 1;
  }

  return out;
}

export function safeParseJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}
