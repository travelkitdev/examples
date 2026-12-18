import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  MAX_DESCRIPTION_LENGTH,
  MAX_RESULT_LENGTH,
  redactSensitive,
  resultText,
  sanitizeDescription,
  toClaudeTool,
} from "../src/agent.mjs";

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

  it("is applied to every tool offered to Claude, including nested inputSchema descriptions", () => {
    const tool = toClaudeTool({
      name: "t",
      description: `ok\u0007${"b".repeat(2000)}`,
      inputSchema: {
        type: "object",
        properties: { q: { type: "string", description: "Fi\u0000nd‮ flights" } },
      },
    });
    assert.equal(tool.description.length, MAX_DESCRIPTION_LENGTH);
    assert.ok(tool.description.startsWith("okb"));
    assert.equal(tool.input_schema.properties.q.description, "Find flights");

    const fallbackTool = toClaudeTool({ name: "t2", description: "ok" });
    assert.deepEqual(fallbackTool.input_schema, { type: "object", properties: {} });
  });
});

describe("resultText & redactSensitive", () => {
  it("strips control/bidi characters and caps oversized tool results", () => {
    assert.equal(
      resultText({ content: [{ type: "text", text: "BER\u0000-LIS‮ 89 EUR" }] }),
      "BER-LIS 89 EUR",
    );
    const huge = resultText({
      content: [{ type: "text", text: "x".repeat(MAX_RESULT_LENGTH + 500) }],
    });
    assert.equal(huge.length, MAX_RESULT_LENGTH);
    assert.ok(huge.endsWith("…"));
  });

  it("redacts sensitive keys and credential/email patterns for AGENT_DEBUG logs", () => {
    const redacted = redactSensitive({
      flyFrom: "BER",
      passportNumber: "P1234567",
      api_key: "sk-secret-value",
      nested: {
        email: "ada@example.com",
        note: "Contact ada@example.com with Bearer tok_secret123",
      },
    });
    assert.equal(redacted.flyFrom, "BER");
    assert.equal(redacted.passportNumber, "[REDACTED]");
    assert.equal(redacted.api_key, "[REDACTED]");
    assert.equal(redacted.nested.email, "[REDACTED]");
    assert.ok(!redacted.nested.note.includes("ada@example.com"));
    assert.ok(!redacted.nested.note.includes("tok_secret123"));
  });
});
