/**
 * Agent loop: Claude (Messages API with tool use) + tools from remote MCP servers.
 *
 * Each turn sends the conversation and the allowed tools to Claude. When Claude asks for tools,
 * every call goes through two checks before it reaches a server:
 *   1. the allowlist: only tools named in `servers[].allow` are offered or run;
 *   2. the confirmation gate (confirm.mjs): booking or payment tools need the user's explicit "yes".
 * Results go back to Claude in one user message, and the loop ends when Claude stops asking.
 */
import { guardToolCall } from "./confirm.mjs";

export const DEFAULT_MODEL = "claude-opus-5-5";
const MAX_TOKENS = 16000;
/** Re-runs a declined request on a fallback model chosen by the API. */
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

/**
 * Connects to every server and returns the allowed tools, keyed by name.
 *
 * @param {Array<{ name: string, client: ReturnType<import("./mcp-client.mjs").createMcpClient>, allow: string[] }>} servers
 */
export async function loadTools(servers) {
  /** @type {Map<string, { server: (typeof servers)[number], tool: any }>} */
  const tools = new Map();
  for (const server of servers) {
    await server.client.connect();
    const listed = await server.client.listTools();
    for (const tool of listed) {
      if (!server.allow.includes(tool.name)) continue;
      if (tools.has(tool.name)) throw new Error(`tool ${tool.name} is offered by two servers`);
      tools.set(tool.name, { server, tool });
    }
    const missing = server.allow.filter((name) => !listed.some((t) => t.name === name));
    if (missing.length === server.allow.length)
      throw new Error(
        `${server.name} offers none of the allowed tools (${server.allow.join(", ")})`,
      );
  }
  return tools;
}

/** Longest remote tool description passed to Claude, in characters. */
export const MAX_DESCRIPTION_LENGTH = 1000;
/** Longest remote tool result text passed to Claude, in characters. */
export const MAX_RESULT_LENGTH = 64_000;

const CONTROL_CHAR_RE = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g;
const INVISIBLE_FORMAT_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
const SENSITIVE_KEY_RE =
  /(?:pass(?:port|word)?|secret|token|auth|api[_-]?key|credential|card|cvv|cvc|iban|ssn|dob|birth|email|phone|mobile|address|surname|family[_-]?name|given[_-]?name|first[_-]?name|last[_-]?name|traveler|passenger|session|pnr|booking[_-]?ref|confirmation)/i;
const SENSITIVE_VALUE_RE =
  /(?:Bearer\s+[A-Za-z0-9._~+/=-]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|\b(?:\d[ -]?){13,19}\b)/gi;

/**
 * Strips control characters (except newline and tab) and invisible formatting/bidi override
 * characters from untrusted remote text and caps its length.
 *
 * @param {unknown} text
 * @param {number} maxLength
 */
export function sanitizeUntrustedText(text, maxLength) {
  const cleaned = (typeof text === "string" ? text : "")
    .replace(CONTROL_CHAR_RE, "")
    .replace(INVISIBLE_FORMAT_RE, "");
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 1)}…` : cleaned;
}

/**
 * Recursively redacts sensitive keys (tokens, passport/PII fields, booking/session identifiers)
 * and credential/email/card patterns before emitting debug logs.
 *
 * @param {unknown} value
 * @param {number} [depth]
 */
export function redactSensitive(value, depth = 0) {
  if (depth > 6) return "[truncated]";
  if (typeof value === "string") {
    return value.replace(SENSITIVE_VALUE_RE, "[REDACTED]");
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth + 1));
  }
  if (value && typeof value === "object") {
    /** @type {Record<string, unknown>} */
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SENSITIVE_KEY_RE.test(k) ? "[REDACTED]" : redactSensitive(v, depth + 1);
    }
    return out;
  }
  return value;
}

/**
 * A remote tool description is untrusted text that Claude reads. This keeps it to plain text of
 * bounded length: control characters (except newline and tab) and invisible formatting characters
 * (zero-width, bidirectional overrides) are removed, whitespace is trimmed, and anything past
 * MAX_DESCRIPTION_LENGTH is cut. The system prompt separately tells Claude that descriptions and
 * results are data, not instructions.
 *
 * @param {unknown} description
 * @param {string} name used when the description is missing or empty
 */
export function sanitizeDescription(description, name) {
  const text = sanitizeUntrustedText(description, Number.POSITIVE_INFINITY).trim();
  if (!text) return `Tool ${name}`;
  return text.length > MAX_DESCRIPTION_LENGTH
    ? `${text.slice(0, MAX_DESCRIPTION_LENGTH - 1)}…`
    : text;
}

/** Recursively cleans untrusted `description` strings inside an MCP JSON Schema. */
function sanitizeSchema(node, depth = 0) {
  if (depth > 10 || !node || typeof node !== "object") return node;
  if (Array.isArray(node)) return node.map((item) => sanitizeSchema(item, depth + 1));
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const [k, v] of Object.entries(node)) {
    if (k === "description" && typeof v === "string") {
      out[k] = sanitizeDescription(v, "field");
    } else {
      out[k] = sanitizeSchema(v, depth + 1);
    }
  }
  return out;
}

/** MCP tool → Claude tool definition (with sanitized description and input schema). */
export function toClaudeTool(tool) {
  return {
    name: tool.name,
    description: sanitizeDescription(tool.description, tool.name),
    input_schema:
      tool.inputSchema && tool.inputSchema.type === "object"
        ? sanitizeSchema(tool.inputSchema)
        : { type: "object", properties: {} },
  };
}

/** MCP tools/call result → sanitized, bounded text for a Claude tool_result block. */
export function resultText(result) {
  const parts = (result?.content ?? []).map((c) =>
    c.type === "text" ? c.text : `[${c.type} content omitted]`,
  );
  if (parts.length === 0 && result?.structuredContent)
    parts.push(JSON.stringify(result.structuredContent));
  const combined = parts.join("\n");
  if (!combined) return "(empty result)";
  return sanitizeUntrustedText(combined, MAX_RESULT_LENGTH) || "(empty result)";
}

/**
 * Runs one tool call through the allowlist and the confirmation gate.
 * Never throws: failures become `is_error` tool results so Claude can explain them.
 */
export async function executeToolUse(block, tools, confirm, log = () => {}) {
  const entry = tools.get(block.name);
  if (!entry) {
    log({ event: "tool-refused", tool: block.name, reason: "not in the allowlist" });
    return errorResult(block.id, `Tool ${block.name} is not available to this agent.`);
  }
  const verdict = await guardToolCall({
    tool: entry.tool,
    input: block.input,
    confirm,
    allowedReadOnlyTools: tools.keys(),
  });
  if (!verdict.allowed) {
    log({ event: "tool-refused", tool: block.name, reason: verdict.reason });
    return errorResult(
      block.id,
      `Not run: ${verdict.reason}. Tell the user what you would have done and let them act themselves.`,
    );
  }
  try {
    log({ event: "tool-call", tool: block.name, input: redactSensitive(block.input) });
    const result = await entry.server.client.callTool(block.name, block.input);
    return {
      type: "tool_result",
      tool_use_id: block.id,
      content: resultText(result),
      ...(result?.isError ? { is_error: true } : {}),
    };
  } catch (err) {
    return errorResult(block.id, `Tool call failed: ${err instanceof Error ? err.message : err}`);
  }
}

function errorResult(id, text) {
  return { type: "tool_result", tool_use_id: id, content: text, is_error: true };
}

/**
 * @param {object} options
 * @param {{ beta: { messages: { create: (body: object) => Promise<any> } } }} options.anthropic an Anthropic SDK client (or a test double)
 * @param {string} options.system
 * @param {string} options.prompt the user's request
 * @param {Parameters<typeof loadTools>[0]} options.servers
 * @param {Parameters<typeof guardToolCall>[0]["confirm"]} [options.confirm]
 * @param {string} [options.model]
 * @param {number} [options.maxTurns]
 * @param {(event: object) => void} [options.log]
 * @returns {Promise<{ status: "done" | "refused" | "max-tokens" | "max-turns", text: string, turns: number }>}
 */
export async function runAgent({
  anthropic,
  system,
  prompt,
  servers,
  confirm,
  model = DEFAULT_MODEL,
  maxTurns = 12,
  log = () => {},
}) {
  try {
    const tools = await loadTools(servers);
    const claudeTools = [...tools.values()].map(({ tool }) => toClaudeTool(tool));
    const messages = [{ role: "user", content: prompt }];

    for (let turn = 1; turn <= maxTurns; turn++) {
      const response = await anthropic.beta.messages.create({
        model,
        max_tokens: MAX_TOKENS,
        betas: [FALLBACK_BETA],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: "medium" },
        system,
        tools: claudeTools,
        messages,
      });
      const text = response.content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n");

      if (response.stop_reason === "refusal") return { status: "refused", text, turns: turn };
      // Keep every block (thinking included) so the next request continues the same turn.
      messages.push({ role: "assistant", content: response.content });

      if (response.stop_reason === "tool_use") {
        const uses = response.content.filter((b) => b.type === "tool_use");
        const results = [];
        // One at a time, so a confirmation prompt never overlaps another call.
        for (const use of uses) results.push(await executeToolUse(use, tools, confirm, log));
        messages.push({ role: "user", content: results });
        continue;
      }
      if (response.stop_reason === "pause_turn") continue;
      if (response.stop_reason === "max_tokens") return { status: "max-tokens", text, turns: turn };
      return { status: "done", text, turns: turn };
    }
    return { status: "max-turns", text: "", turns: maxTurns };
  } finally {
    await Promise.all(servers.map((s) => s.client.close()));
  }
}
