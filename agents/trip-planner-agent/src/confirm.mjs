/**
 * Fail-closed confirmation gate for non-read-only MCP tools.
 *
 * Any tool call that could book, hold, reserve, ticket, void, exchange, buy, pay, charge,
 * modify, cancel or refund something is a side effect. It runs only after the user explicitly
 * confirms that exact call. Without a confirmation callback, in a non-interactive shell, or
 * with any answer other than `true`, the call is refused.
 *
 * Prefer passing `allowedReadOnlyTools` (strict allowlist / default-deny): only explicitly
 * allowlisted read-only tools pass without confirmation, and even allowlisted names are blocked
 * if they match a side-effect verb or carry `destructiveHint: true`.
 *
 * This file has no dependencies so you can copy it into your own agent.
 */
import { createInterface } from "node:readline/promises";

/** Words in a tool name that mark a side effect (matched as whole words). */
const SIDE_EFFECT_WORDS = [
  "book",
  "booking",
  "hold",
  "reserve",
  "reservation",
  "purchase",
  "buy",
  "pay",
  "payment",
  "checkout",
  "charge",
  "order",
  "cancel",
  "refund",
  "issue",
  "ticket",
  "ticketing",
  "void",
  "exchange",
  "rebook",
  "change",
  "modify",
  "seat",
  "upgrade",
  "redeem",
  "transfer",
  "commit",
  "create",
  "delete",
  "remove",
  "submit",
  "send",
  "confirm",
  "finalize",
  "execute",
  "apply",
  "update",
  "set",
  "put",
  "post",
  "patch",
];
const SIDE_EFFECT_PATTERN = new RegExp(`(^|[^a-z])(${SIDE_EFFECT_WORDS.join("|")})([^a-z]|$)`, "i");

/**
 * Classifies an MCP tool as "read" or "side-effect".
 * When `options.allowedReadOnlyTools` is supplied, operates in strict default-deny allowlist
 * mode: any tool not listed requires confirmation. An MCP `destructiveHint` can only make a
 * tool stricter; `readOnlyHint` never loosens the rule.
 *
 * @param {{ name: string, description?: string, annotations?: { readOnlyHint?: boolean, destructiveHint?: boolean } }} tool
 * @param {{ allowedReadOnlyTools?: Iterable<string> }} [options]
 * @returns {"read" | "side-effect"}
 */
export function classifyTool(tool, options = {}) {
  // "createBooking", "create_booking" and "create-booking" all become "create Booking".
  const name = tool.name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_\-.]+/g, " ");
  if (SIDE_EFFECT_PATTERN.test(name)) return "side-effect";
  if (tool.annotations?.destructiveHint === true) return "side-effect";
  if (options.allowedReadOnlyTools) {
    const allowed = new Set(options.allowedReadOnlyTools);
    if (!allowed.has(tool.name)) return "side-effect";
  }
  // Descriptions are not checked: a search tool that "returns booking links" is still a search.
  return "read";
}

/**
 * Decides whether a tool call may run.
 *
 * @param {object} args
 * @param {{ name: string, description?: string, annotations?: object }} args.tool
 * @param {unknown} args.input the arguments the model wants to send
 * @param {((request: { tool: string, input: unknown }) => Promise<boolean> | boolean) | undefined} args.confirm
 * @param {Iterable<string>} [args.allowedReadOnlyTools] optional strict allowlist of read-only tool names
 * @returns {Promise<{ allowed: boolean, reason: string }>}
 */
export async function guardToolCall({ tool, input, confirm, allowedReadOnlyTools }) {
  if (classifyTool(tool, { allowedReadOnlyTools }) === "read")
    return { allowed: true, reason: "read-only tool" };
  if (typeof confirm !== "function")
    return { allowed: false, reason: "side effect refused: no way to ask the user" };
  let answer;
  try {
    answer = await confirm({ tool: tool.name, input });
  } catch {
    answer = false;
  }
  // Only a literal `true` counts. "yes", 1 or a truthy object do not.
  if (answer === true) return { allowed: true, reason: "confirmed by the user" };
  return { allowed: false, reason: "side effect refused: the user did not confirm" };
}

/**
 * Asks on the terminal. The user must type `yes` in full. A non-interactive shell (CI, a pipe)
 * always answers no.
 *
 * @param {{ input?: NodeJS.ReadableStream & { isTTY?: boolean }, output?: NodeJS.WritableStream }} [io]
 */
export function terminalConfirm(io = {}) {
  const input = io.input ?? process.stdin;
  const output = io.output ?? process.stdout;
  return async ({ tool, input: args }) => {
    if (!input.isTTY) return false;
    const rl = createInterface({ input, output });
    try {
      output.write(
        `\nThe agent wants to call "${tool}", which may hold, book, modify or pay for something.\n` +
          `Arguments:\n${JSON.stringify(args, null, 2)}\n`,
      );
      const answer = await rl.question('Type "yes" to allow this one call: ');
      return answer.trim().toLowerCase() === "yes";
    } finally {
      rl.close();
    }
  };
}
