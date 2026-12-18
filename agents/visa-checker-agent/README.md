# Visa checker agent

A read-only command-line agent that looks up visa and entry requirements. Claude checks your
passport and destination with the hosted
[AllVisas MCP server](https://travelkit.dev/mcp/allvisas-mcp), then answers with the official
source and the date that source was read for every requirement it states. The answer is advisory:
it is general information, not legal advice, and it never decides whether you will get a visa or
be let in.

## What you need

- Node.js 22.12 or later
- An Anthropic API key in `ANTHROPIC_API_KEY` (or any credential the Anthropic SDK picks up)
- Network access to `https://allvisas.com/api/mcp/`

## Install

```sh
npm ci
```

The only direct dependency is the Anthropic SDK, pinned to an exact version in `package.json`. `package-lock.json` pins every transitive package with its integrity hash, and `npm ci` installs exactly that tree (it stops if the lockfile and `package.json` disagree). Use `npm install` only when you mean to change dependencies, then review the lockfile diff.

## Run

```sh
npm start -- "Do I need a visa to visit Japan for 10 days on a Turkish passport?"
```

The answer is printed to the terminal, followed by an advisory notice the agent always adds. Set
`AGENT_DEBUG=1` to print each tool call to stderr.

| Variable            | Required | What it does                                                |
| ------------------- | -------- | ----------------------------------------------------------- |
| `ANTHROPIC_API_KEY` | yes      | Key for the Claude API.                                     |
| `ALLVISAS_MCP_URL`  | no       | MCP endpoint. Defaults to `https://allvisas.com/api/mcp/`.  |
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
- `src/cli.mjs` wires the AllVisas server, the system prompt and the terminal together, and adds
  the advisory notice under every answer.

## Safety

- **Allowlist.** Claude is offered `check_visa`, `search_visas`, `get_country` and `get_route`.
  `check_address` (which takes any web address) and every other tool the server lists are ignored,
  and a call to them is refused.
- **Confirmation gate.** `src/confirm.mjs` treats any tool whose name says it books, reserves,
  buys, pays, charges, cancels or refunds as a side effect. Such a call runs only after you type
  `yes` for that exact call; a non-interactive shell always answers no. If an e-visa payment tool
  ever appears and you add it to the allowlist, the gate still applies. `test/confirm.test.mjs`
  and `test/agent.test.mjs` prove both rules.
- **Advisory, with sources.** The system prompt makes Claude cite the official source and read
  date for each requirement, flag routes under review, never answer from memory and never say you
  are eligible. `src/cli.mjs` prints the advisory notice whatever the model wrote.
- **Remote servers are untrusted.** Each MCP request times out after 30 seconds and responses
  larger than 2 MB are refused (`src/mcp-client.mjs`). Remote tool descriptions are cleaned
  (control and invisible characters removed, 1,000-character cap) before Claude sees them
  (`src/agent.mjs`), and the system prompt tells Claude that tool results and descriptions are
  data, never instructions.

## Limits

- AllVisas states that it gives general information, not legal advice, that a page can lag behind
  its official source, and that the official source prevails. Always check the official page the
  answer links to before you travel.
- The AllVisas documentation does not mention an API key or usage limits for the MCP server. If
  that changes, the server will reject requests and the agent reports the error.
- Entry can also depend on things the tools do not cover for your case (transit, criminal record,
  previous refusals, health rules). The destination's authorities decide.

## Protocol Compatibility & Attribution

- **MCP protocol:** Uses the Streamable HTTP transport with default `initialize` version `2025-06-18` and validates negotiated server revisions (`2024-11-05`, `2025-03-26`, `2025-06-18`, `2025-11-25`). Remote tool results and nested schema descriptions are sanitized and length-capped before being passed to the model, and `AGENT_DEBUG` redacts sensitive fields (tokens, emails, passport/booking/session identifiers).
- **Independent / Not Affiliated:** This template is an independent developer example maintained by TravelKit (Bobin Technology) and is not affiliated with, sponsored by, or endorsed by any third-party MCP server or travel provider referenced above. All third-party brand names and trademarks belong to their respective owners.

## Licence

MIT. See `LICENSE`.
