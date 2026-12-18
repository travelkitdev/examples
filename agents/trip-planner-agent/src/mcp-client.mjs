/**
 * Minimal MCP client for the Streamable HTTP transport
 * (https://modelcontextprotocol.io/specification/2025-06-18/basic/transports).
 *
 * It covers what this agent needs: initialize, tools/list and tools/call over JSON-RPC POST,
 * with JSON or Server-Sent Events responses and the Mcp-Session-Id header. No dependencies.
 *
 * A remote server is untrusted: every request has a timeout (covering the response body too) and
 * every response body a size cap, so a slow or misbehaving server cannot hang the agent or fill
 * its memory.
 */

export const PROTOCOL_VERSION = "2025-06-18";
/** MCP protocol revisions this Streamable HTTP client negotiates and supports. */
export const SUPPORTED_PROTOCOL_VERSIONS = new Set([
  "2025-11-25",
  "2025-06-18",
  "2025-03-26",
  "2024-11-05",
]);
/** Per-request timeout in milliseconds. */
export const DEFAULT_TIMEOUT_MS = 30_000;
/** Largest response body the client reads, in bytes. */
export const DEFAULT_MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

export class McpError extends Error {
  /** @param {string} message @param {{ code?: number, status?: number }} [details] */
  constructor(message, details = {}) {
    super(message);
    this.name = "McpError";
    this.code = details.code;
    this.status = details.status;
  }
}

/**
 * Finds the JSON-RPC response with `id` in an SSE body (`data:` lines, events split by a blank line).
 * @param {string} body @param {number} id
 */
export function parseSseResponse(body, id) {
  for (const event of body.split(/\r?\n\r?\n/)) {
    const data = event
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).replace(/^ /, ""))
      .join("\n");
    if (!data) continue;
    let message;
    try {
      message = JSON.parse(data);
    } catch {
      continue;
    }
    if (message && message.id === id) return message;
  }
  throw new McpError(`no response with id ${id} in the event stream`);
}

/**
 * Reads a response body as text and refuses anything larger than `maxBytes`.
 * @param {Response} res @param {number} maxBytes @param {string} what names the request in errors
 */
export async function readCappedText(res, maxBytes, what) {
  const declared = Number(res.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await res.body?.cancel().catch(() => {});
    throw new McpError(`${what}: response of ${declared} bytes exceeds the ${maxBytes}-byte limit`);
  }
  if (!res.body) return "";
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new McpError(`${what}: response exceeds the ${maxBytes}-byte limit`);
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

/**
 * @param {object} options
 * @param {string} options.url the server's MCP endpoint
 * @param {Record<string, string>} [options.headers] extra headers (for example an API key)
 * @param {typeof fetch} [options.fetch] injectable for tests
 * @param {{ name: string, version: string }} [options.clientInfo]
 * @param {number} [options.timeoutMs] per-request timeout (default 30 s)
 * @param {number} [options.maxResponseBytes] response body cap (default 2 MB)
 */
export function createMcpClient({
  url,
  headers = {},
  fetch = globalThis.fetch,
  clientInfo,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxResponseBytes = DEFAULT_MAX_RESPONSE_BYTES,
}) {
  let nextId = 1;
  let sessionId = null;
  let protocolVersion = null;

  function requestHeaders() {
    return {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(sessionId ? { "mcp-session-id": sessionId } : {}),
      ...(protocolVersion ? { "mcp-protocol-version": protocolVersion } : {}),
      ...headers,
    };
  }

  /** Runs `fn` with a signal that aborts after `timeoutMs`; a timeout becomes an McpError. */
  async function withTimeout(what, fn) {
    // A plain timer rather than AbortSignal.timeout(): it keeps the process alive while waiting.
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(new McpError(`${what}: timed out after ${timeoutMs} ms`)),
      timeoutMs,
    );
    try {
      return await fn(controller.signal);
    } catch (err) {
      if (controller.signal.aborted)
        throw new McpError(`${what}: no complete response from ${url} within ${timeoutMs} ms`);
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function post(message, signal) {
    const res = await fetch(url, {
      method: "POST",
      headers: requestHeaders(),
      body: JSON.stringify(message),
      signal,
    });
    const sid = res.headers.get("mcp-session-id");
    if (sid) sessionId = sid;
    return res;
  }

  async function request(method, params) {
    const id = nextId++;
    const message = await withTimeout(method, async (signal) => {
      const res = await post({ jsonrpc: "2.0", id, method, ...(params ? { params } : {}) }, signal);
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        throw new McpError(`${method}: HTTP ${res.status} from ${url}`, { status: res.status });
      }
      const type = res.headers.get("content-type") ?? "";
      const body = await readCappedText(res, maxResponseBytes, method);
      if (type.includes("text/event-stream")) return parseSseResponse(body, id);
      try {
        return JSON.parse(body);
      } catch {
        throw new McpError(`${method}: the response from ${url} is not JSON`);
      }
    });
    if (message.error)
      throw new McpError(`${method}: ${message.error.message}`, { code: message.error.code });
    return message.result;
  }

  return {
    get sessionId() {
      return sessionId;
    },

    async connect() {
      const result = await request("initialize", {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: clientInfo ?? { name: "travelkit-agent", version: "0.1.0" },
      });
      const negotiated = result?.protocolVersion ?? PROTOCOL_VERSION;
      if (typeof negotiated !== "string" || !SUPPORTED_PROTOCOL_VERSIONS.has(negotiated)) {
        throw new McpError(
          `initialize: unsupported MCP protocol version ${JSON.stringify(negotiated)} from ${url}`,
        );
      }
      protocolVersion = negotiated;
      const res = await withTimeout("notifications/initialized", (signal) =>
        post({ jsonrpc: "2.0", method: "notifications/initialized" }, signal),
      );
      await res.body?.cancel().catch(() => {});
      if (!res.ok && res.status !== 202)
        throw new McpError(`notifications/initialized: HTTP ${res.status}`, {
          status: res.status,
        });
      return result;
    },

    /** All tools, following `nextCursor` pages (bounded against cursor loops / pagination DoS). */
    async listTools() {
      const MAX_PAGES = 50;
      const tools = [];
      const seenCursors = new Set();
      let cursor;
      for (let page = 0; page < MAX_PAGES; page++) {
        const result = await request("tools/list", cursor ? { cursor } : undefined);
        tools.push(...(result.tools ?? []));
        cursor = result.nextCursor;
        if (!cursor) return tools;
        if (seenCursors.has(cursor)) {
          throw new McpError(
            `tools/list returned a repeated cursor (${cursor}); aborting pagination.`,
          );
        }
        seenCursors.add(cursor);
      }
      throw new McpError(`tools/list exceeded maximum page limit (${MAX_PAGES}).`);
    },

    /** @param {string} name @param {unknown} args */
    async callTool(name, args) {
      return request("tools/call", { name, arguments: args ?? {} });
    },

    /** Ends the session (servers may answer 405 when they do not support DELETE). */
    async close() {
      if (!sessionId) return;
      try {
        await fetch(url, {
          method: "DELETE",
          headers: requestHeaders(),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        // The session expires on the server anyway.
      }
      sessionId = null;
    },
  };
}
