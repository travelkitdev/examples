/**
 * Minimal Zero-Dependency Node.js 22+ Client for TravelKit Hosted MCP (`https://mcp.travelkit.dev/mcp`).
 * Run: `node examples/mcp-clients/node/mcp-client.mjs`
 */

const MCP_URL = process.env.TRAVELKIT_MCP_URL || "https://mcp.travelkit.dev/mcp";

async function rpc(method, params = {}) {
  const res = await fetch(MCP_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2025-11-25",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
  });

  if (!res.ok) throw new Error(`HTTP ${res.status} from ${MCP_URL}`);
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("text/event-stream")) {
    const raw = await res.text();
    const lastData = raw
      .split(/\r?\n/)
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trim())
      .filter(Boolean)
      .pop();
    return JSON.parse(lastData);
  }
  return res.json();
}

async function main() {
  const tools = await rpc("tools/list");
  console.log(`Connected to ${MCP_URL} — ${tools.result.tools.length} tools available.`);

  const dist = await rpc("tools/call", {
    name: "airport_distance",
    arguments: { from: "IST", to: "LHR" },
  });
  console.log("\nairport_distance(IST -> LHR):");
  console.log(JSON.stringify(dist.result.structuredContent ?? dist.result.content, null, 2));

  const rights = await rpc("tools/call", {
    name: "evaluate_shy_yolcu",
    arguments: {
      flightType: "international",
      originCountry: "TR",
      destinationCountry: "GB",
      distanceKm: 2488.3,
      disruptionType: "delay",
      arrivalDelayMinutes: 240,
    },
  });
  console.log("\nevaluate_shy_yolcu(IST -> LHR, 4h delay):");
  console.log(JSON.stringify(rights.result.structuredContent ?? rights.result.content, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
