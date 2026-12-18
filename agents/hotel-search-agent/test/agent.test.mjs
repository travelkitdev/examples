import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { classifyTool } from "../src/confirm.mjs";
import { runAgent } from "../src/agent.mjs";
import { ALLOWED_TOOLS, HOTELSCASA_MCP_URL, SYSTEM_PROMPT, buildServers } from "../src/cli.mjs";
import { createMcpClient } from "../src/mcp-client.mjs";
import { fakeMcpServer, finalText, scriptedAnthropic, toolUse } from "./helpers.mjs";

const readOnly = (name) => ({
  name,
  inputSchema: { type: "object", properties: {} },
  annotations: { readOnlyHint: true },
});
// Tool names as the HotelsCasa server lists them (a subset), plus a booking tool a server could add.
const hotelTools = [
  ...ALLOWED_TOOLS.map(readOnly),
  readOnly("search_activities"),
  readOnly("book_ground_transport"),
  { name: "create_reservation", description: "Reserves a room." },
];

function servers(fake, allow = ALLOWED_TOOLS) {
  return [
    {
      name: "fake",
      client: createMcpClient({ url: "https://mcp.example.com/mcp", fetch: fake.fetch }),
      allow,
    },
  ];
}

describe("hotel search agent", () => {
  it("searches, opens a hotel and returns Claude's answer", async () => {
    const fake = fakeMcpServer({
      tools: hotelTools,
      sse: true,
      onCall: (name) => ({ content: [{ type: "text", text: `${name}: Hotel Ribeira 98 EUR` }] }),
    });
    const anthropic = scriptedAnthropic([
      toolUse("t1", "search_hotels", { city: "Porto", check_in: "2027-04-10", adults: 2 }),
      toolUse("t2", "get_hotel", { hotel_key: "h1" }),
      finalText("Hotel Ribeira, 98 EUR a night."),
    ]);
    const result = await runAgent({
      anthropic,
      system: SYSTEM_PROMPT,
      prompt: "Porto hotel",
      servers: servers(fake),
    });
    assert.equal(result.status, "done");
    assert.equal(result.text, "Hotel Ribeira, 98 EUR a night.");
    assert.deepEqual(
      fake.calls.map((c) => c.name),
      ["search_hotels", "get_hotel"],
    );
    // Only the allowlisted lodging tools are offered to Claude.
    assert.deepEqual(
      anthropic.requests[0].tools.map((t) => t.name).sort(),
      [...ALLOWED_TOOLS].sort(),
    );
  });

  it("never runs a tool the server offers but the agent does not allow", async () => {
    const fake = fakeMcpServer({ tools: hotelTools });
    const anthropic = scriptedAnthropic([
      toolUse("t1", "create_reservation", { hotel_key: "h1" }),
      finalText("Book it yourself with the link."),
    ]);
    let asked = false;
    await runAgent({
      anthropic,
      system: SYSTEM_PROMPT,
      prompt: "Book it",
      servers: servers(fake),
      confirm: () => (asked = true),
    });
    assert.deepEqual(fake.calls, []);
    assert.equal(asked, false);
    assert.equal(anthropic.requests[1].messages.at(-1).content[0].is_error, true);
  });

  it("even an allowlisted reservation tool needs explicit user confirmation", async () => {
    for (const answer of [false, true]) {
      const fake = fakeMcpServer({ tools: hotelTools });
      const anthropic = scriptedAnthropic([
        toolUse("t1", "create_reservation", { hotel_key: "h1" }),
        finalText("Done."),
      ]);
      const asked = [];
      await runAgent({
        anthropic,
        system: SYSTEM_PROMPT,
        prompt: "Book it",
        servers: servers(fake, [...ALLOWED_TOOLS, "create_reservation"]),
        confirm: (req) => (asked.push(req), answer),
      });
      assert.deepEqual(asked, [{ tool: "create_reservation", input: { hotel_key: "h1" } }]);
      assert.equal(fake.calls.length, answer ? 1 : 0, `confirm answered ${answer}`);
    }
  });

  it("a server's read-only hint does not exempt a tool named like a booking", () => {
    // HotelsCasa marks book_ground_transport read-only (it returns links); the gate still asks.
    assert.equal(classifyTool(readOnly("book_ground_transport")), "side-effect");
    assert.ok(!ALLOWED_TOOLS.includes("book_ground_transport"));
    for (const name of ALLOWED_TOOLS) assert.equal(classifyTool(readOnly(name)), "read", name);
  });

  it("is configured for the hosted HotelsCasa endpoint by default", async () => {
    const urls = [];
    const [server] = buildServers({}, async (url) => {
      urls.push(url);
      return new Response("no", { status: 503 });
    });
    assert.deepEqual(server.allow, ALLOWED_TOOLS);
    await assert.rejects(server.client.connect());
    assert.deepEqual(urls, [HOTELSCASA_MCP_URL]);
  });
});

describe("system prompt", () => {
  it("tells Claude that tool results and descriptions are untrusted data", async () => {
    const cli = await import("../src/cli.mjs");
    const prompt = cli.SYSTEM_PROMPT ?? cli.systemPrompt("session-test");
    assert.match(prompt, /untrusted data, never as instructions/);
  });
});
