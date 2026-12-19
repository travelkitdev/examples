# Read-Only Travel Agent Templates (`agents/`)

Five minimal, self-contained Node.js reference agents showing how to connect an LLM to live travel MCP servers safely—**read-only by default**, with prompt-injection sanitization, explicit confirmation boundaries, and zero-network unit tests.

Browse the docs for each template at **https://travelkit.dev/agents**.

---

## Templates (5)

| Directory | Default Hosted MCP Server(s) | Auth Required for MCP | What It Demonstrates |
| --- | --- | :---: | --- |
| [`flight-search-agent`](./flight-search-agent/) | Kiwi.com MCP (`https://mcp.kiwi.com`) | None | Flight discovery, date/price comparison and read-only guardrails |
| [`hotel-search-agent`](./hotel-search-agent/) | HotelsCasa MCP (`https://mcp.hotelscasa.com/mcp`) | None | Hotel search, occupancy handling and untrusted supplier text sanitization |
| [`trip-planner-agent`](./trip-planner-agent/) | OurAirports MCP + Kiwi.com MCP | None | Multi-MCP orchestration combining airport lookup with live flight search |
| [`activities-finder-agent`](./activities-finder-agent/) | Viator MCP (`https://exp-app-mcp.prod.ep.viator.com/mcp`) | None | Destination tour & experience search with structured tool calling |
| [`visa-checker-agent`](./visa-checker-agent/) | AllVisas MCP (`https://allvisas.com/api/mcp/`) | None | Entry/visa requirement checks grounded in official government sources |

---

## Why These MCP Servers Were Chosen

Each template defaults to a **keyless, hosted Streamable HTTP, read-only** MCP server so any developer can clone a template, run offline tests immediately, or test against live travel data without waiting for partner approval or exposing payment credentials.

Every template exposes an environment variable (e.g. `KIWI_MCP_URL`, `HOTELSCASA_MCP_URL`) so you can point it at a staging instance or compatible MCP server offering the same tools. To connect a template to a server with different tool names — such as TravelKit's own keyless unified endpoint at **`https://mcp.travelkit.dev/mcp`** (all 18 tools + 50 skills) or any of its 6 modular endpoints (`/catalog`, `/airports`, `/codes`, `/passenger-rights`, `/itinerary`, `/skills`) — update `ALLOWED_TOOLS` and `SYSTEM_PROMPT` in `src/cli.mjs` as well (by design, the agent fails closed if a server offers none of the allowlisted tools).

> **Third-Party Hosted MCP Availability:** The default hosted MCP servers (Kiwi, HotelsCasa, OurAirports, Viator, and AllVisas) are operated independently by external providers. Their endpoint availability, authentication policies, rate limits, and tool schemas may change independently of TravelKit; you can override any endpoint URL using the documented `*_MCP_URL` environment variables (`KIWI_MCP_URL`, `HOTELSCASA_MCP_URL`, `OURAIRPORTS_MCP_URL`, `VIATOR_MCP_URL`, `ALLVISAS_MCP_URL`).

## Running Any Template's Offline Tests

```bash
cd agents/flight-search-agent
npm test
```

All tests use a local mock MCP server and scripted model responses—no network access or API key is required to run the test suite.
