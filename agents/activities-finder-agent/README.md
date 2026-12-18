# Activities finder agent

A read-only command-line agent that finds tours, activities and experiences. Claude searches with
the `search_experiences` tool of the hosted [Viator MCP server](https://travelkit.dev/mcp/viator-mcp),
opens promising results with `get_experience_details`, and answers with prices and Viator links.
The agent cannot book, hold or pay for anything: you open the link and decide yourself.

## What you need

- Node.js 22.12 or later
- An Anthropic API key in `ANTHROPIC_API_KEY` (or any credential the Anthropic SDK picks up)
- Network access to `https://exp-app-mcp.prod.ep.viator.com/mcp`

## Install

```sh
npm ci
```

The only direct dependency is the Anthropic SDK, pinned to an exact version in `package.json`. `package-lock.json` pins every transitive package with its integrity hash, and `npm ci` installs exactly that tree (it stops if the lockfile and `package.json` disagree). Use `npm install` only when you mean to change dependencies, then review the lockfile diff.

## Run

```sh
npm start -- "Food tours or cooking classes in Lisbon between 15 and 18 March 2027 for 2 adults"
```

The answer is printed to the terminal. Set `AGENT_DEBUG=1` to print each tool call to stderr.

| Variable            | Required | What it does                                                            |
| ------------------- | -------- | ----------------------------------------------------------------------- |
| `ANTHROPIC_API_KEY` | yes      | Key for the Claude API.                                                 |
| `VIATOR_MCP_URL`    | no       | MCP endpoint. Defaults to `https://exp-app-mcp.prod.ep.viator.com/mcp`. |
| `AGENT_MODEL`       | no       | Claude model id. Defaults to `claude-opus-5-5`.                         |
| `AGENT_DEBUG`       | no       | Any value prints tool calls and refusals as JSON to stderr.             |

## Test

```sh
npm test
```

The tests use a fake MCP server and a scripted Claude client. They need no network and no API key.

## How it works

- `src/mcp-client.mjs` is a small client for the MCP Streamable HTTP transport (initialize,
  `tools/list`, `tools/call`, JSON or event-stream responses, session header).
- `src/agent.mjs` runs the tool-use loop with the Claude Messages API: it offers Claude the allowed
  tools, runs the calls Claude asks for and sends the results back until Claude answers.
- `src/cli.mjs` wires the Viator server, the system prompt and the terminal together. Viator's
  tool contract asks for one `sessionId` reused across calls, so each run creates a new one and
  the system prompt hands it to Claude.

## Safety

- **Allowlist.** Claude is offered only `search_experiences` and `get_experience_details`. Any
  other tool the server lists is ignored, and a call to it is refused.
- **Confirmation gate.** `src/confirm.mjs` treats any tool whose name says it books, reserves,
  buys, pays, charges, cancels or refunds as a side effect. Such a call runs only after you type
  `yes` for that exact call, even when the server marks the tool read-only. In a non-interactive
  shell the answer is always no. `test/confirm.test.mjs` and `test/agent.test.mjs` prove both rules.
- The system prompt tells Claude not to invent opening hours, meeting points, inclusions or
  cancellation terms that are not in a tool result.
- **Remote servers are untrusted.** Each MCP request times out after 30 seconds and responses
  larger than 2 MB are refused (`src/mcp-client.mjs`). Remote tool descriptions are cleaned
  (control and invisible characters removed, 1,000-character cap) before Claude sees them
  (`src/agent.mjs`), and the system prompt tells Claude that tool results and descriptions are
  data, never instructions.

## Limits

- Viator's MCP tool contract documents the server URL and the tools; it does not describe
  credentials or terms of use for third-party clients. If Viator starts requiring a key or
  restricts access, the server will reject requests and the agent reports the error.
- Viator's docs say rate limits are designed for conversational use; when a limit is hit the
  server asks you to retry after some seconds.
- Prices and availability come from the server at the time of the search and can change before
  you book.

## Protocol Compatibility & Attribution

- **MCP protocol:** Uses the Streamable HTTP transport with default `initialize` version `2025-06-18` and validates negotiated server revisions (`2024-11-05`, `2025-03-26`, `2025-06-18`, `2025-11-25`). Remote tool results and nested schema descriptions are sanitized and length-capped before being passed to the model, and `AGENT_DEBUG` redacts sensitive fields (tokens, emails, passport/booking/session identifiers).
- **Independent / Not Affiliated:** This template is an independent developer example maintained by TravelKit (Bobin Technology) and is not affiliated with, sponsored by, or endorsed by any third-party MCP server or travel provider referenced above. All third-party brand names and trademarks belong to their respective owners.

## Licence

MIT. See `LICENSE`.
