# Minimal TravelKit MCP Client Starters (Node.js, Python & Go)

Copy-paste, zero-dependency Streamable HTTP MCP clients targeting `https://mcp.travelkit.dev/mcp` (zero API keys required):

- **Node.js 22+:** `node node/mcp-client.mjs` ([`node/mcp-client.mjs`](./node/mcp-client.mjs))
- **Python 3.10+ (stdlib only):** `python3 python/mcp_client.py` ([`python/mcp_client.py`](./python/mcp_client.py))
- **Go 1.22+ (stdlib only):** `cd go && go run .` ([`go/main.go`](./go/main.go))

Override the endpoint with `TRAVELKIT_MCP_URL=https://mcp.travelkit.dev/airports` to target a single modular endpoint (2–4 tools) for smaller context-window usage.
