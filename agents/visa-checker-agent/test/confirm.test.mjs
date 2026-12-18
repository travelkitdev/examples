import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { describe, it } from "node:test";

import { classifyTool, guardToolCall, terminalConfirm } from "../src/confirm.mjs";

describe("classifyTool", () => {
  it("treats search tools as read-only, even when the description mentions booking links", () => {
    assert.equal(
      classifyTool({ name: "search-flight", description: "Returns flights with booking links." }),
      "read",
    );
  });

  for (const name of [
    "book-flight",
    "create_booking",
    "createBooking",
    "reserve_room",
    "pay",
    "make-payment",
    "checkout",
    "cancel_order",
    "refund",
  ])
    it(`treats ${name} as a side effect`, () => {
      assert.equal(classifyTool({ name }), "side-effect");
    });

  it("a destructive hint makes a tool a side effect; a read-only hint never loosens the rule", () => {
    assert.equal(
      classifyTool({ name: "update", annotations: { destructiveHint: true } }),
      "side-effect",
    );
    assert.equal(
      classifyTool({ name: "book", annotations: { readOnlyHint: true } }),
      "side-effect",
    );
  });
});

describe("guardToolCall", () => {
  const booking = { name: "create_booking" };

  it("lets read-only tools through without asking", async () => {
    let asked = false;
    const v = await guardToolCall({
      tool: { name: "search-flight" },
      input: {},
      confirm: () => (asked = true),
    });
    assert.equal(v.allowed, true);
    assert.equal(asked, false);
  });

  it("refuses a booking when there is no way to ask the user", async () => {
    assert.equal((await guardToolCall({ tool: booking, input: {} })).allowed, false);
  });

  it("refuses a booking unless the answer is literally true", async () => {
    for (const answer of [false, "yes", 1, {}, undefined])
      assert.equal(
        (await guardToolCall({ tool: booking, input: {}, confirm: () => answer })).allowed,
        false,
        String(answer),
      );
  });

  it("refuses when the confirmation callback throws", async () => {
    const v = await guardToolCall({
      tool: booking,
      input: {},
      confirm: () => {
        throw new Error("closed");
      },
    });
    assert.equal(v.allowed, false);
  });

  it("allows a booking the user confirmed, and shows them the exact call", async () => {
    const seen = [];
    const v = await guardToolCall({
      tool: booking,
      input: { offerId: "x" },
      confirm: (req) => (seen.push(req), true),
    });
    assert.equal(v.allowed, true);
    assert.deepEqual(seen, [{ tool: "create_booking", input: { offerId: "x" } }]);
  });
});

describe("terminalConfirm", () => {
  it("answers no in a non-interactive shell", async () => {
    const ask = terminalConfirm({ input: new PassThrough(), output: new PassThrough() });
    assert.equal(await ask({ tool: "pay", input: {} }), false);
  });

  it("needs the word yes in full", async () => {
    for (const [typed, expected] of [
      ["yes\n", true],
      ["y\n", false],
      ["no\n", false],
    ]) {
      const input = Object.assign(new PassThrough(), { isTTY: true });
      const answer = terminalConfirm({ input, output: new PassThrough() })({
        tool: "pay",
        input: {},
      });
      input.end(typed);
      assert.equal(await answer, expected, typed);
    }
  });
});
