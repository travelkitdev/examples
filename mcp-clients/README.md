# Minimal TravelKit MCP Client Starters (Node.js & Python)

Copy-paste, zero-dependency Streamable HTTP MCP clients targeting `https://mcp.travelkit.dev/mcp` (zero API keys required):

- **Node.js 22+:** `node node/mcp-client.mjs` ([`node/mcp-client.mjs`](./node/mcp-client.mjs))
- **Python 3.10+ (stdlib only):** `python3 python/mcp_client.py` ([`python/mcp_client.py`](./python/mcp_client.py))

Override the endpoint with `TRAVELKIT_MCP_URL=https://mcp.travelkit.dev/airports` to target a single modular endpoint (2–4 tools) for smaller context-window usage.
