# Flight search agent

A read-only command-line agent that answers flight questions. Claude decides what to search for
and calls the `search-flight` tool of the hosted
[Kiwi.com Flight Search MCP server](https://travelkit.dev/mcp/kiwi-com-mcp). The agent cannot
book, hold or pay for anything. When a result has a booking link, it gives you the link.

## What you need

- Node.js 22.12 or later
- An Anthropic API key in `ANTHROPIC_API_KEY` (or any credential the Anthropic SDK picks up)
- Network access to `https://mcp.kiwi.com`

## Install

```sh
npm ci
```

The only direct dependency is the Anthropic SDK, pinned to an exact version in `package.json`. `package-lock.json` pins every transitive package with its integrity hash, and `npm ci` installs exactly that tree (it stops if the lockfile and `package.json` disagree). Use `npm install` only when you mean to change dependencies, then review the lockfile diff.

## Run

```sh
npm start -- "One-way flights from Berlin to Lisbon on 14 March 2027 for 2 adults"
```

The answer is printed to the terminal. Set `AGENT_DEBUG=1` to print each tool call to stderr.

| Variable            | Required | What it does                                                |
| ------------------- | -------- | ----------------------------------------------------------- |
| `ANTHROPIC_API_KEY` | yes      | Key for the Claude API.                                     |
| `KIWI_MCP_URL`      | no       | MCP endpoint. Defaults to `https://mcp.kiwi.com`.           |
| `AGENT_MODEL`       | no       | Claude model id. Defaults to `claude-opus-5-5`.             |
| `AGENT_DEBUG`       | no       | Any value prints tool calls and refusals as JSON to stderr. |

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
- `src/cli.mjs` wires the Kiwi.com server, the system prompt and the terminal together.

## Safety

- **Allowlist.** Claude is offered only `search-flight`. Any other tool the server lists is
  ignored, and a call to it is refused.
- **Confirmation gate.** `src/confirm.mjs` treats any tool whose name says it books, reserves,
  buys, pays, charges, cancels or refunds as a side effect. Such a call runs only after you type
  `yes` for that exact call. In a non-interactive shell the answer is always no.
  `test/confirm.test.mjs` and `test/agent.test.mjs` prove both rules.
- **Remote servers are untrusted.** Each MCP request times out after 30 seconds and responses
  larger than 2 MB are refused (`src/mcp-client.mjs`). Remote tool descriptions are cleaned
  (control and invisible characters removed, 1,000-character cap) before Claude sees them
  (`src/agent.mjs`), and the system prompt tells Claude that tool results and descriptions are
  data, never instructions.

## Limits

- Kiwi.com announced this MCP server in August 2025 as a prototype. Its tools, inputs and limits
  can change without notice; the agent reads the tool list from the server on every run.
- Kiwi.com's MCP page configures only the server URL and does not mention an API key. If that
  changes, the server will reject requests and the agent reports the error.
- Prices and availability come from the server at the time of the search and can change before
  you book.

## Protocol Compatibility & Attribution

- **MCP protocol:** Uses the Streamable HTTP transport with default `initialize` version `2025-06-18` and validates negotiated server revisions (`2024-11-05`, `2025-03-26`, `2025-06-18`, `2025-11-25`). Remote tool results and nested schema descriptions are sanitized and length-capped before being passed to the model, and `AGENT_DEBUG` redacts sensitive fields (tokens, emails, passport/booking/session identifiers).
- **Independent / Not Affiliated:** This template is an independent developer example maintained by TravelKit (Bobin Technology) and is not affiliated with, sponsored by, or endorsed by any third-party MCP server or travel provider referenced above. All third-party brand names and trademarks belong to their respective owners.

## Licence

MIT. See `LICENSE`.
