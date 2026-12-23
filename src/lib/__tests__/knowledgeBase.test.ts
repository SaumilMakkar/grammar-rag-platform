import { describe, it, expect } from "vitest";
import { chunkDocument, queryWindows, splitSentences } from "../chunker";
import { Guidance, excerptLabel, formatGuidanceBlock, isExcerptLabel, mergeHits, orderGuidance } from "../guidance";

describe("splitSentences / queryWindows", () => {
  it("splits on sentence ends and newlines", () => {
    expect(splitSentences("We shipped 3 builds. Please login now!\n- item one")).toEqual([
      "We shipped 3 builds.",
      "Please login now!",
      "- item one"
    ]);
  });
  it("keeps one window per sentence when there are few", () => {
    expect(queryWindows("One thing here. Another thing there.")).toHaveLength(2);
  });
  it("caps the number of windows for long input and keeps all the text", () => {
    const text = Array.from({ length: 30 }, (_, i) => `Sentence number ${i}.`).join(" ");
    const windows = queryWindows(text, 8);
    expect(windows.length).toBeLessThanOrEqual(8);
    expect(windows.join(" ")).toContain("Sentence number 29.");
  });
  it("returns nothing for empty input", () => {
    expect(queryWindows("   ")).toEqual([]);
  });
});

describe("chunkDocument", () => {
  it("returns [] for empty text", () => {
    expect(chunkDocument("  \n ")).toEqual([]);
  });
  it("prefixes chunks with the nearest heading", () => {
    const chunks = chunkDocument("# Numbers\n\nSpell out numbers below 10.\n\n# Voice\n\nPrefer active voice.");
    expect(chunks).toEqual(["Numbers\nSpell out numbers below 10.", "Voice\nPrefer active voice."]);
  });
  it("never exceeds the size limit, even for one huge sentence", () => {
    const huge = "word ".repeat(500).trim() + ".";
    const chunks = chunkDocument(`${huge}\n\n${"Short para. ".repeat(100)}`, 300);
    expect(chunks.length).toBeGreaterThan(2);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(300);
  });
  it("loses no content", () => {
    const paragraphs = Array.from({ length: 40 }, (_, i) => `Paragraph ${i} says something specific.`);
    const joined = chunkDocument(paragraphs.join("\n\n"), 200).join(" ");
    for (const p of paragraphs) expect(joined).toContain(p);
  });
  it("skips a title and one-line blurb when real sections follow", () => {
    const doc = "# Style Guide\n\nRules for emails and reports.\n\n## Voice\n\nPrefer active voice.\n\n## Numbers\n\nSpell out numbers below 10.";
    expect(chunkDocument(doc)).toEqual(["Voice\nPrefer active voice.", "Numbers\nSpell out numbers below 10."]);
  });
  it("keeps short sections when the document is made of top-level headings only", () => {
    expect(chunkDocument("# Numbers\n\nSpell out numbers.\n\n# Voice\n\nPrefer active voice.")).toHaveLength(2);
  });
  it("keeps a substantial intro under the title", () => {
    const intro = "This guide explains how we write. ".repeat(10);
    const chunks = chunkDocument(`# Guide\n\n${intro}\n\n## Voice\n\nPrefer active voice.`);
    expect(chunks).toHaveLength(2);
    expect(chunks[0].startsWith("Guide\n")).toBe(true);
  });
  it("handles Windows line endings", () => {
    expect(chunkDocument("# A\r\n\r\nBody text.\r\n")).toEqual(["A\nBody text."]);
  });
});

describe("mergeHits", () => {
  const hit = (key: string, score: number) => ({ key, score, item: key });
  it("dedupes by key keeping the best score, sorted, and capped", () => {
    const merged = mergeHits([[hit("a", 0.5), hit("b", 0.9)], [hit("a", 0.8), hit("c", 0.7)]], 2);
    expect(merged.map((h) => [h.key, h.score])).toEqual([["b", 0.9], ["a", 0.8]]);
  });
});

describe("guidance prompt formatting", () => {
  const g = (kind: Guidance["kind"], content: string, source?: string): Guidance => ({
    kind, text: content, content, source, score: 1
  });
  it("orders rules before excerpts", () => {
    const ordered = orderGuidance([g("excerpt", "E1", "guide.md"), g("rule", "R1"), g("excerpt", "E2", "guide.md")]);
    expect(ordered.map((x) => x.content)).toEqual(["R1", "E1", "E2"]);
  });
  it("numbers continuously across rules and excerpts and names the source", () => {
    const block = formatGuidanceBlock([g("excerpt", "E1", "guide.md"), g("rule", "R1"), g("rule", "R2")]);
    expect(block).toContain("1. R1");
    expect(block).toContain("2. R2");
    expect(block).toContain('3. [from "guide.md"] E1');
  });
  it("says so when nothing was retrieved", () => {
    expect(formatGuidanceBlock([])).toContain("None on file");
  });
  it("labels an excerpt as 'file › heading'", () => {
    expect(excerptLabel("guide.md", "body text", "Words to avoid")).toBe("guide.md › Words to avoid");
  });
  it("tells excerpt labels apart from plain rules", () => {
    expect(isExcerptLabel(excerptLabel("guide.md", "body", "Voice"))).toBe(true);
    expect(isExcerptLabel("Use Oxford commas in lists.")).toBe(false);
  });
  it("falls back to a short single-line snippet when there is no heading", () => {
    const label = excerptLabel("guide.md", "Spell out\n numbers   below 10. ".repeat(10), undefined, 40);
    expect(label.startsWith("guide.md › ")).toBe(true);
    expect(label).not.toContain("\n");
    expect(label.endsWith("…")).toBe(true);
  });
});
