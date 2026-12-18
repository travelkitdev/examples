# Trip planner agent

A command-line agent that drafts a trip plan. Claude resolves the airports you name with the
[OurAirports MCP server](https://travelkit.dev/mcp/cyanheads-ourairports-mcp-server), searches
flights with the [Kiwi.com Flight Search MCP server](https://travelkit.dev/mcp/kiwi-com-mcp), and
writes a day-by-day plan around the flights it found. It never books or pays: you get the booking
links and decide yourself.

## What you need

- Node.js 22.12 or later
- An Anthropic API key in `ANTHROPIC_API_KEY` (or any credential the Anthropic SDK picks up)
- Network access to `https://ourairports.caseyjhand.com/mcp` and `https://mcp.kiwi.com`

## Install

```sh
npm ci
```

The only direct dependency is the Anthropic SDK, pinned to an exact version in `package.json`. `package-lock.json` pins every transitive package with its integrity hash, and `npm ci` installs exactly that tree (it stops if the lockfile and `package.json` disagree). Use `npm install` only when you mean to change dependencies, then review the lockfile diff.

## Run

```sh
npm start -- "4 days in Lisbon from Berlin, leaving 14 March 2027, one adult, mid budget"
```

The plan is printed to the terminal. Set `AGENT_DEBUG=1` to print each tool call to stderr.

| Variable              | Required | What it does                                                                 |
| --------------------- | -------- | ---------------------------------------------------------------------------- |
| `ANTHROPIC_API_KEY`   | yes      | Key for the Claude API.                                                      |
| `OURAIRPORTS_MCP_URL` | no       | Airport data endpoint. Defaults to `https://ourairports.caseyjhand.com/mcp`. |
| `KIWI_MCP_URL`        | no       | Flight search endpoint. Defaults to `https://mcp.kiwi.com`.                  |
| `AGENT_MODEL`         | no       | Claude model id. Defaults to `claude-opus-5-5`.                              |
| `AGENT_DEBUG`         | no       | Any value prints tool calls and refusals as JSON to stderr.                  |

## Test

```sh
npm test
```

The tests use fake MCP servers and a scripted Claude client. They need no network and no API key.

## How it works

- `src/mcp-client.mjs` is a small client for the MCP Streamable HTTP transport.
- `src/agent.mjs` runs the tool-use loop with the Claude Messages API across both servers and
  routes each call to the server that offers the tool.
- `src/cli.mjs` holds the server list, the allowed tools and the system prompt.

## Safety

- **Allowlist.** Claude is offered three read-only OurAirports tools
  (`ourairports_search_airports`, `ourairports_get_airport`, `ourairports_find_airports`) and
  Kiwi.com's `search-flight`. Calls to anything else are refused.
- **Confirmation gate.** `src/confirm.mjs` treats any tool whose name says it books, reserves,
  buys, pays, charges, cancels or refunds as a side effect. Such a call runs only after you type
  `yes` for that exact call; a non-interactive shell always answers no. If you add a booking
  tool to the allowlist, the gate still applies. `test/confirm.test.mjs` and
  `test/agent.test.mjs` prove it.
- The system prompt tells Claude not to state visa, entry, health or opening-hours rules and to
  send you to official sources for them.
- **Remote servers are untrusted.** Each MCP request times out after 30 seconds and responses
  larger than 2 MB are refused (`src/mcp-client.mjs`). Remote tool descriptions are cleaned
  (control and invisible characters removed, 1,000-character cap) before Claude sees them
  (`src/agent.mjs`), and the system prompt tells Claude that tool results and descriptions are
  data, never instructions.

## Limits

- The OurAirports MCP server is a community project. The default URL is the public instance its
  README documents; you can run your own and set `OURAIRPORTS_MCP_URL`.
- Kiwi.com announced its MCP server in August 2025 as a prototype; tools and inputs can change.
  The agent reads the tool list from each server on every run.
- Everything that does not come from a tool result (sights, day plans) is Claude's suggestion and
  is labelled that way.

## Protocol Compatibility & Attribution

- **MCP protocol:** Uses the Streamable HTTP transport with default `initialize` version `2025-06-18` and validates negotiated server revisions (`2024-11-05`, `2025-03-26`, `2025-06-18`, `2025-11-25`). Remote tool results and nested schema descriptions are sanitized and length-capped before being passed to the model, and `AGENT_DEBUG` redacts sensitive fields (tokens, emails, passport/booking/session identifiers).
- **Independent / Not Affiliated:** This template is an independent developer example maintained by TravelKit (Bobin Technology) and is not affiliated with, sponsored by, or endorsed by any third-party MCP server or travel provider referenced above. All third-party brand names and trademarks belong to their respective owners.

## Licence

MIT. See `LICENSE`.
