import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { MAX_DESCRIPTION_LENGTH, sanitizeDescription, toClaudeTool } from "../src/agent.mjs";

describe("sanitizeDescription", () => {
  it("keeps an ordinary description as it is, without surrounding whitespace", () => {
    assert.equal(
      sanitizeDescription("  Search flights.\nReturns booking links.\t ", "search-flight"),
      "Search flights.\nReturns booking links.",
    );
  });

  it("removes control and invisible formatting characters", () => {
    assert.equal(
      sanitizeDescription("Se\u0000arch\u001b[31m​ fl‮ights﻿\u007F", "x"),
      "Search[31m flights",
    );
  });

  it("cuts long descriptions to the limit", () => {
    const out = sanitizeDescription("a".repeat(5000), "x");
    assert.equal(out.length, MAX_DESCRIPTION_LENGTH);
    assert.ok(out.endsWith("…"));
  });

  it("falls back to the tool name for a missing, empty or non-text description", () => {
    for (const d of [undefined, null, "", " ​ ", 42, { text: "x" }])
      assert.equal(sanitizeDescription(d, "search-flight"), "Tool search-flight");
  });

  it("is applied to every tool offered to Claude", () => {
    const tool = toClaudeTool({ name: "t", description: `ok\u0007${"b".repeat(2000)}` });
    assert.equal(tool.description.length, MAX_DESCRIPTION_LENGTH);
    assert.ok(tool.description.startsWith("okb"));
    assert.deepEqual(tool.input_schema, { type: "object", properties: {} });
  });
});
