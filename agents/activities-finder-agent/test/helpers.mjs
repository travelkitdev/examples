/**
 * Test doubles: a fake MCP server (as a `fetch` function) and a scripted Anthropic client.
 * No network, no API key.
 */

/**
 * @param {object} options
 * @param {Array<{ name: string, description?: string, inputSchema?: object, annotations?: object }>} options.tools
 * @param {(name: string, args: any) => any} [options.onCall] returns a tools/call result
 * @param {boolean} [options.sse] answer as Server-Sent Events instead of JSON
 */
export function fakeMcpServer({ tools, onCall = () => ({ content: [] }), sse = false }) {
  const calls = [];
  const requests = [];
  const fetch = async (url, init) => {
    requests.push({ url, method: init.method, headers: { ...init.headers } });
    if (init.method === "DELETE") return new Response(null, { status: 204 });
    const msg = JSON.parse(init.body);
    if (msg.id === undefined) return new Response(null, { status: 202 });
    let result;
    if (msg.method === "initialize")
      result = {
        protocolVersion: "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "fake", version: "1" },
      };
    else if (msg.method === "tools/list") result = { tools };
    else if (msg.method === "tools/call") {
      calls.push({ name: msg.params.name, args: msg.params.arguments });
      result = onCall(msg.params.name, msg.params.arguments);
    } else
      return Response.json({
        jsonrpc: "2.0",
        id: msg.id,
        error: { code: -32601, message: "Method not found" },
      });
    const body = { jsonrpc: "2.0", id: msg.id, result };
    const headers = { "mcp-session-id": "session-1" };
    if (sse)
      return new Response(`event: message\ndata: ${JSON.stringify(body)}\n\n`, {
        headers: { ...headers, "content-type": "text/event-stream" },
      });
    return Response.json(body, { headers });
  };
  return { fetch, calls, requests };
}

/** An Anthropic client whose `beta.messages.create` returns `responses` in order. */
export function scriptedAnthropic(responses) {
  const requests = [];
  let i = 0;
  return {
    requests,
    beta: {
      messages: {
        create: async (body) => {
          requests.push(structuredClone(body));
          const r = responses[i++];
          if (!r) throw new Error("no scripted response left");
          return r;
        },
      },
    },
  };
}

export const toolUse = (id, name, input) => ({
  content: [{ type: "tool_use", id, name, input }],
  stop_reason: "tool_use",
});

export const finalText = (text) => ({
  content: [{ type: "text", text }],
  stop_reason: "end_turn",
});
