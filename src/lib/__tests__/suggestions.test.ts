import { describe, it, expect } from "vitest";
import { applyAll, applySuggestion, deriveSuggestions, rebaseSuggestions, toSegments } from "../suggestions";

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

const PAIRS: [string, string][] = [
  [
    "Dear team, we need to circle back on the low-hanging fruit and move the needle on our on-line presence. The report was written by Sarah, and it will be utilized in order to leverage synergy. This is a really big win!!!",
    "Dear team, we need to focus on quick wins and improve our online presence. Sarah wrote the report, and you will use it to build on our strategy. This is a big win!"
  ],
  ["We have leveraged synergy in order to utilize our resources.", "We used our resources."],
  ["Please login to your account.", "Please sign in to your account."],
  ["red green and blue", "red, green, and blue"],
  ["This is a big win", "This is a really big win"],
  ["This is a really big win", "This is a big win"],
  ["Hello world", "Hello world!"],
  ["quick brown fox", "The quick brown fox"],
  ["same text here", "same text here"],
  ["we met on 3/15/26 for 25 people", "we met on 15 March 2026 for 25 people"]
];

describe("deriveSuggestions", () => {
  it.each(PAIRS)("accepting everything reproduces the corrected text: %#", (original, corrected) => {
    const suggestions = deriveSuggestions(original, corrected);
    expect(norm(applyAll(original, suggestions))).toBe(norm(corrected));
  });

  it.each(PAIRS)("every suggestion's range matches its original text: %#", (original, corrected) => {
    for (const s of deriveSuggestions(original, corrected)) {
      expect(original.slice(s.start, s.end)).toBe(s.original);
      expect(s.end).toBeGreaterThan(s.start);
    }
  });

  it("returns nothing when text is unchanged or the correction is empty", () => {
    expect(deriveSuggestions("same", "same")).toEqual([]);
    expect(deriveSuggestions("something", "")).toEqual([]);
  });

  it("maps a plain word swap to one suggestion", () => {
    const s = deriveSuggestions("Please login now", "Please sign in now");
    expect(s).toHaveLength(1);
    expect(s[0].original).toBe("login");
    expect(s[0].replacement).toBe("sign in");
  });

  it("widens an insertion to the neighbouring word so there is something to underline", () => {
    const [s] = deriveSuggestions("This is a big win", "This is a really big win");
    expect(applySuggestion("This is a big win", s)).toBe("This is a really big win");
  });

  it("removes a deleted word without leaving a double space", () => {
    const [s] = deriveSuggestions("This is a really big win", "This is a big win");
    expect(applySuggestion("This is a really big win", s)).toBe("This is a big win");
  });

  it("merges edits separated only by whitespace", () => {
    const s = deriveSuggestions("one two three", "uno dos three");
    expect(s).toHaveLength(1);
    expect(s[0].original).toBe("one two");
  });
});

describe("rebaseSuggestions", () => {
  const text = "Please login now and utilize the tool";
  const sugg = deriveSuggestions(text, "Please sign in now and use the tool");

  it("keeps suggestions before an edit and shifts those after it", () => {
    const edited = "Hey! " + text; // typed at the very start
    const rebased = rebaseSuggestions(sugg, text, edited);
    expect(rebased).toHaveLength(sugg.length);
    for (const s of rebased) expect(edited.slice(s.start, s.end)).toBe(s.original);
  });

  it("keeps suggestions that come before an edit untouched", () => {
    const edited = text + " today";
    const rebased = rebaseSuggestions(sugg, text, edited);
    expect(rebased.map((s) => s.start)).toEqual(sugg.map((s) => s.start));
  });

  it("drops a suggestion when the user types inside it", () => {
    const edited = text.replace("login", "logXin");
    const rebased = rebaseSuggestions(sugg, text, edited);
    expect(rebased.find((s) => s.original === "login")).toBeUndefined();
    for (const s of rebased) expect(edited.slice(s.start, s.end)).toBe(s.original);
  });

  it("stays valid after deleting text", () => {
    const edited = text.slice(7); // delete "Please "
    for (const s of rebaseSuggestions(sugg, text, edited)) expect(edited.slice(s.start, s.end)).toBe(s.original);
  });

  it("is a no-op when nothing changed", () => {
    expect(rebaseSuggestions(sugg, text, text)).toBe(sugg);
  });
});

describe("applySuggestion / toSegments", () => {
  it("refuses to apply a suggestion that no longer matches the text", () => {
    const [s] = deriveSuggestions("Please login now", "Please sign in now");
    expect(applySuggestion("Totally different text", s)).toBeNull();
  });

  it("segments cover the whole text exactly once, in order", () => {
    const original = "Please login now and utilize the tool";
    const segments = toSegments(original, deriveSuggestions(original, "Please sign in now and use the tool"));
    expect(segments.map((x) => x.text).join("")).toBe(original);
    expect(segments.filter((x) => x.suggestionId)).toHaveLength(2);
  });

  it("skips stale or overlapping ranges instead of throwing", () => {
    const segs = toSegments("short", [
      { id: "a", start: 0, end: 3, original: "sho", replacement: "x" },
      { id: "b", start: 2, end: 4, original: "or", replacement: "y" },
      { id: "c", start: 3, end: 99, original: "rt", replacement: "z" }
    ]);
    expect(segs.map((x) => x.text).join("")).toBe("short");
    expect(segs.filter((x) => x.suggestionId).map((x) => x.suggestionId)).toEqual(["a"]);
  });
});
