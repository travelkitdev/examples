import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DEFAULT_MAX_RESPONSE_BYTES,
  DEFAULT_TIMEOUT_MS,
  McpError,
  createMcpClient,
  parseSseResponse,
} from "../src/mcp-client.mjs";
import { fakeMcpServer } from "./helpers.mjs";

const tools = [{ name: "search-flight", inputSchema: { type: "object", properties: {} } }];

describe("createMcpClient", () => {
  for (const sse of [false, true])
    it(`initializes, lists and calls tools (${sse ? "SSE" : "JSON"} responses)`, async () => {
      const server = fakeMcpServer({
        tools,
        sse,
        onCall: () => ({ content: [{ type: "text", text: "3 flights" }] }),
      });
      const client = createMcpClient({ url: "https://mcp.example.com/mcp", fetch: server.fetch });
      await client.connect();
      assert.equal(client.sessionId, "session-1");
      assert.deepEqual(
        (await client.listTools()).map((t) => t.name),
        ["search-flight"],
      );
      const result = await client.callTool("search-flight", { from: "BER" });
      assert.equal(result.content[0].text, "3 flights");
      assert.deepEqual(server.calls, [{ name: "search-flight", args: { from: "BER" } }]);
      // After initialize, every request carries the session id and the negotiated version.
      const last = server.requests.at(-1);
      assert.equal(last.headers["mcp-session-id"], "session-1");
      assert.equal(last.headers["mcp-protocol-version"], "2025-06-18");
      await client.close();
      assert.equal(server.requests.at(-1).method, "DELETE");
    });

  it("turns JSON-RPC errors and HTTP errors into McpError", async () => {
    const rpcError = createMcpClient({
      url: "https://mcp.example.com/mcp",
      fetch: async () =>
        Response.json({ jsonrpc: "2.0", id: 1, error: { code: -32600, message: "bad" } }),
    });
    await assert.rejects(rpcError.connect(), McpError);
    const httpError = createMcpClient({
      url: "https://mcp.example.com/mcp",
      fetch: async () => new Response("no", { status: 401 }),
    });
    await assert.rejects(httpError.connect(), (e) => e instanceof McpError && e.status === 401);

    const badVersion = createMcpClient({
      url: "https://mcp.example.com/mcp",
      fetch: async () =>
        Response.json({
          jsonrpc: "2.0",
          id: 1,
          result: { protocolVersion: "1999-01-01", capabilities: {} },
        }),
    });
    await assert.rejects(
      badVersion.connect(),
      (e) => e instanceof McpError && /unsupported MCP protocol version/.test(e.message),
    );
  });
});

describe("limits on a remote server", () => {
  it("gives up on a server that does not answer within the timeout", async () => {
    const hanging = (_url, init) =>
      new Promise((_resolve, reject) =>
        init.signal.addEventListener("abort", () => reject(init.signal.reason)),
      );
    const client = createMcpClient({
      url: "https://mcp.example.com/mcp",
      fetch: hanging,
      timeoutMs: 20,
    });
    await assert.rejects(
      client.connect(),
      (e) => e instanceof McpError && /within 20 ms/.test(e.message),
    );
  });

  it("gives up on a body that keeps streaming past the timeout", async () => {
    const slowBody = async (_url, init) =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode('{"jsonrpc":"2.0",'));
            init.signal.addEventListener("abort", () => controller.error(init.signal.reason));
          },
        }),
        { headers: { "content-type": "application/json" } },
      );
    const client = createMcpClient({
      url: "https://mcp.example.com/mcp",
      fetch: slowBody,
      timeoutMs: 20,
    });
    await assert.rejects(
      client.connect(),
      (e) => e instanceof McpError && /within 20 ms/.test(e.message),
    );
  });

  it("refuses a response larger than the size cap, declared or streamed", async () => {
    const big = JSON.stringify({ jsonrpc: "2.0", id: 1, result: { pad: "x".repeat(5000) } });
    const declared = createMcpClient({
      url: "https://mcp.example.com/mcp",
      fetch: async () =>
        new Response(big, {
          headers: { "content-type": "application/json", "content-length": String(big.length) },
        }),
      maxResponseBytes: 1024,
    });
    await assert.rejects(
      declared.connect(),
      (e) => e instanceof McpError && /exceeds the 1024-byte limit/.test(e.message),
    );
    const streamed = createMcpClient({
      url: "https://mcp.example.com/mcp",
      fetch: async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              for (let i = 0; i < 10; i++) controller.enqueue(new Uint8Array(512));
              controller.close();
            },
          }),
          { headers: { "content-type": "application/json" } },
        ),
      maxResponseBytes: 1024,
    });
    await assert.rejects(
      streamed.connect(),
      (e) => e instanceof McpError && /exceeds the 1024-byte limit/.test(e.message),
    );
  });

  it("uses a 30 s timeout and a 2 MB cap by default", () => {
    assert.equal(DEFAULT_TIMEOUT_MS, 30_000);
    assert.equal(DEFAULT_MAX_RESPONSE_BYTES, 2 * 1024 * 1024);
  });
});

describe("parseSseResponse", () => {
  it("skips notifications and returns the matching response", () => {
    const body =
      'data: {"jsonrpc":"2.0","method":"notifications/progress"}\n\n' +
      'data: {"jsonrpc":"2.0","id":7,"result":{"ok":true}}\n\n';
    assert.deepEqual(parseSseResponse(body, 7).result, { ok: true });
    assert.throws(() => parseSseResponse(body, 8), McpError);
  });
});
