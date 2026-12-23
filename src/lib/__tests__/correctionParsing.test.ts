import { describe, it, expect } from "vitest";
import { createMetaSplitter, parseCorrection, parseStreamMeta, resolveAppliedRules } from "../correctionParsing";
import { StyleRule } from "@/types";

const rules = [
  { text: "Use Oxford commas.", userId: "u", embedding: [] },
  { text: "Avoid passive voice.", userId: "u", embedding: [] },
  { text: "Use 'sign in' not 'log in'.", userId: "u", embedding: [] }
] as StyleRule[];

describe("resolveAppliedRules", () => {
  it("maps 1-based numbers to exact rule text", () => {
    expect(resolveAppliedRules([1, 3], rules)).toEqual([rules[0].text, rules[2].text]);
  });
  it("accepts numeric strings, ignores out-of-range, junk and duplicates", () => {
    expect(resolveAppliedRules(["2", 0, 4, 1.5, "x", null, 2], rules)).toEqual([rules[1].text]);
  });
  it("returns [] for non-arrays", () => {
    expect(resolveAppliedRules(undefined, rules)).toEqual([]);
    expect(resolveAppliedRules("1", rules)).toEqual([]);
  });
});

describe("parseCorrection", () => {
  it("parses valid output and resolves rule numbers", () => {
    const raw = JSON.stringify({ corrected: "Fixed.", explanation: "why", appliedRuleNumbers: [2] });
    expect(parseCorrection(raw, rules, false)).toEqual({
      corrected: "Fixed.",
      explanation: "why",
      appliedRules: [rules[1].text]
    });
  });
  it("tolerates code fences", () => {
    const raw = "```json\n" + JSON.stringify({ corrected: "A", explanation: "b", appliedRuleNumbers: [] }) + "\n```";
    expect(parseCorrection(raw, rules, false)?.corrected).toBe("A");
  });
  it("includes translation only when requested", () => {
    const raw = JSON.stringify({ corrected: "A", explanation: "", appliedRuleNumbers: [], translated: "B" });
    expect(parseCorrection(raw, rules, true)?.translated).toBe("B");
    expect(parseCorrection(raw, rules, false)?.translated).toBeUndefined();
  });
  it("returns null for invalid output so the caller can retry", () => {
    expect(parseCorrection("not json", rules, false)).toBeNull();
    expect(parseCorrection("[]", rules, false)).toBeNull();
    expect(parseCorrection(JSON.stringify({ corrected: "  " }), rules, false)).toBeNull();
    expect(parseCorrection(JSON.stringify({ explanation: "x" }), rules, false)).toBeNull();
  });
});

describe("createMetaSplitter", () => {
  function run(chunks: string[]) {
    const s = createMetaSplitter();
    let forwarded = "";
    for (const c of chunks) forwarded += s.push(c);
    const end = s.finish();
    return { forwarded: forwarded + end.flush, ...end };
  }

  it("forwards only the corrected text and withholds the metadata", () => {
    const r = run(["Hello wor", "ld.\n===ME", "TA===\n{\"explanation\":\"e\"}"]);
    expect(r.forwarded).toBe("Hello world.\n");
    expect(r.corrected).toBe("Hello world.\n");
    expect(r.metaRaw?.trim()).toBe('{"explanation":"e"}');
  });
  it("never leaks a partial marker, whatever the chunking", () => {
    const full = "Fixed text.\n===META===\n{\"explanation\":\"e\"}";
    for (let size = 1; size <= 12; size++) {
      const chunks = full.match(new RegExp(`.{1,${size}}`, "gs")) ?? [];
      const r = run(chunks);
      expect(r.forwarded).toBe("Fixed text.\n");
      expect(r.forwarded).not.toContain("=");
    }
  });
  it("flushes everything when the model never emits the marker", () => {
    const r = run(["Just ", "text."]);
    expect(r.forwarded).toBe("Just text.");
    expect(r.metaRaw).toBeUndefined();
  });
});

describe("parseStreamMeta", () => {
  it("parses metadata and resolves rule numbers", () => {
    const meta = parseStreamMeta(JSON.stringify({ explanation: "e", appliedRuleNumbers: [1] }), rules);
    expect(meta).toEqual({ explanation: "e", appliedRules: [rules[0].text] });
  });
  it("falls back to defaults on bad or missing meta", () => {
    expect(parseStreamMeta("garbage", rules)).toEqual({ explanation: "", appliedRules: [] });
    expect(parseStreamMeta(undefined, rules)).toEqual({ explanation: "", appliedRules: [] });
  });
});
