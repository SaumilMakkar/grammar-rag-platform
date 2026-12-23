import { describe, it, expect } from "vitest";
import { STYLE_GUIDES } from "@/data/styleGuides";
import { getGuide, listGuides } from "../guideLibrary";
import { chunkSections } from "../chunker";
import { CHECK_LANGUAGES } from "../languages";
import { MAX_CHUNKS_PER_USER, MAX_DOCUMENT_CHARS } from "../knowledgeLimits";

describe("built-in guide library", () => {
  it("has exactly the same number of guides in every supported language", () => {
    const counts = CHECK_LANGUAGES.map((l) => STYLE_GUIDES.filter((g) => g.language === l).length);
    expect(new Set(counts).size).toBe(1); // equal across English, Spanish, French and German
    expect(counts[0]).toBeGreaterThanOrEqual(15);
  });

  it("covers the same topics in every language (same ids apart from the prefix)", () => {
    const topics = (prefix: string) =>
      STYLE_GUIDES.filter((g) => g.id.startsWith(`${prefix}-`)).map((g) => g.category).sort();
    const es = topics("es");
    expect(topics("fr")).toEqual(es);
    expect(topics("de")).toEqual(es);
  });

  it("has unique ids and unique titles (the title is the source name)", () => {
    expect(new Set(STYLE_GUIDES.map((g) => g.id)).size).toBe(STYLE_GUIDES.length);
    expect(new Set(STYLE_GUIDES.map((g) => g.title)).size).toBe(STYLE_GUIDES.length);
  });

  it("only uses languages the checker supports", () => {
    for (const g of STYLE_GUIDES) expect(CHECK_LANGUAGES).toContain(g.language);
  });

  it.each(STYLE_GUIDES.map((g) => [g.id, g] as const))("%s is well formed and indexable", (_id, g) => {
    expect(g.title.trim()).not.toBe("");
    expect(g.description.trim()).not.toBe("");
    expect(g.content.length).toBeGreaterThan(500);
    expect(g.content.length).toBeLessThanOrEqual(MAX_DOCUMENT_CHARS);
    const chunks = chunkSections(g.content);
    expect(chunks.length).toBeGreaterThanOrEqual(4);
    for (const c of chunks) expect(c.body.length + c.heading.length).toBeLessThanOrEqual(800);
  });

  it("fits inside the per-user chunk limit even if a user enables every guide", () => {
    const total = STYLE_GUIDES.reduce((n, g) => n + chunkSections(g.content).length, 0);
    expect(total).toBeLessThan(MAX_CHUNKS_PER_USER / 2);
  });

  it("lists guides without their text", () => {
    for (const g of listGuides()) expect("content" in g).toBe(false);
  });

  it("looks guides up by id and rejects anything else", () => {
    expect(getGuide("company-writing")?.title).toBe("Company writing style");
    expect(getGuide("nope")).toBeUndefined();
    expect(getGuide(undefined)).toBeUndefined();
    expect(getGuide({ $ne: "x" })).toBeUndefined(); // a query-operator object must not match
  });
});
