import { diffWordsWithSpace } from "diff";

/**
 * Inline suggestions: exact character ranges in the user's text, each with a replacement.
 * Ranges come from diffing the text against the corrected version rather than from the
 * model, so offsets are always exact. Pure functions only (no DOM, no network).
 */

export interface Suggestion {
  id: string;
  start: number; // offsets into the text the suggestion was computed for
  end: number;
  original: string; // text.slice(start, end)
  replacement: string;
}

let counter = 0;
const nextId = () => `s${++counter}`;

const WORD_CHAR = /\S/;

/** The word that ends at or before `p`, never reaching left of `floor` (the previous edit). */
function previousWord(text: string, p: number, floor: number): { start: number; end: number } | null {
  let end = p;
  while (end > floor && !WORD_CHAR.test(text[end - 1])) end--;
  if (end <= floor) return null;
  let start = end;
  while (start > floor && WORD_CHAR.test(text[start - 1])) start--;
  return { start, end };
}

/** The word that starts at or after `p`, never reaching right of `ceil` (the next edit). */
function nextWord(text: string, p: number, ceil: number): { start: number; end: number } | null {
  let start = p;
  while (start < ceil && !WORD_CHAR.test(text[start])) start++;
  if (start >= ceil) return null;
  let end = start;
  while (end < ceil && WORD_CHAR.test(text[end])) end++;
  return { start, end };
}

function build(
  text: string,
  start: number,
  removed: string,
  added: string,
  floor: number,
  ceil: number
): Suggestion | null {
  // Pure deletion: keep the surrounding space inside the range, so accepting it doesn't
  // leave a double space behind. Only drop leading space if there is trailing space too.
  if (added.trim() === "" && removed.trim() !== "") {
    if (/^\s/.test(removed) && /\s$/.test(removed)) {
      const lead = removed.length - removed.trimStart().length;
      start += lead;
      removed = removed.slice(lead);
    }
    return { id: nextId(), start, end: start + removed.length, original: removed, replacement: "" };
  }

  // Pure insertion: there is nothing to underline, so widen to the neighbouring word.
  if (removed === "") {
    if (added.trim() === "") return null;
    const prev = previousWord(text, start, floor);
    if (prev) {
      const origText = text.slice(prev.start, start);
      const orig = origText.trimEnd();
      const replacement = (origText + added).trimEnd();
      return { id: nextId(), start: prev.start, end: prev.start + orig.length, original: orig, replacement };
    }
    const next = nextWord(text, start, ceil);
    if (!next) return null;
    const orig = text.slice(next.start, next.end);
    return { id: nextId(), start: next.start, end: next.end, original: orig, replacement: added.trimStart() + orig };
  }

  // Replacement: trim whitespace the two sides don't need to carry.
  const lead = removed.length - removed.trimStart().length;
  const origTrimmed = removed.trim();
  const replacement = added.trim();
  if (origTrimmed === "" && replacement === "") return null; // whitespace-only change
  return {
    id: nextId(),
    start: start + lead,
    end: start + lead + origTrimmed.length,
    original: origTrimmed,
    replacement
  };
}

interface Run {
  start: number; // offsets into the original text
  end: number;
  removed: string;
  added: string;
}

/** Unchanged text between two edits that is small enough to treat as part of one edit. */
const isGlue = (value: string) => value.trim() === "" || (value.length <= 3 && !/\s/.test(value));

export function deriveSuggestions(original: string, corrected: string): Suggestion[] {
  if (!corrected.trim() || original === corrected) return [];

  // The "WithSpace" variant keeps whitespace significant, so unchanged chunks are byte-for-byte the
  // original text and running offsets stay exact (plain diffWords can drift by a few characters).
  const parts = diffWordsWithSpace(original, corrected);
  const runs: Run[] = [];
  let pos = 0; // offset into `original`
  let i = 0;

  while (i < parts.length) {
    if (!parts[i].added && !parts[i].removed) {
      pos += parts[i].value.length;
      i++;
      continue;
    }
    // Consecutive changes form one edit. A word or two of "glue" between changes (a space,
    // the "15" in "3/15/26") joins them too: otherwise one fix shatters into fragments.
    const run: Run = { start: pos, end: pos, removed: "", added: "" };
    for (;;) {
      const p = parts[i];
      if (p.removed) {
        run.removed += p.value;
        pos += p.value.length;
      } else if (p.added) {
        run.added += p.value;
      } else if (isGlue(p.value) && i + 1 < parts.length && (parts[i + 1].added || parts[i + 1].removed)) {
        run.removed += p.value;
        run.added += p.value;
        pos += p.value.length;
      } else {
        break;
      }
      i++;
      if (i >= parts.length) break;
    }
    run.end = pos;
    runs.push(run);
  }

  const found: Suggestion[] = [];
  runs.forEach((r, idx) => {
    const floor = idx > 0 ? runs[idx - 1].end : 0;
    const ceil = idx + 1 < runs.length ? runs[idx + 1].start : original.length;
    const s = build(original, r.start, r.removed, r.added, floor, ceil);
    if (s) found.push(s);
  });
  return found;
}

/**
 * Keep suggestions attached to the right words while the user keeps typing. Finds the one
 * region that differs between the old and new text: suggestions before it stay, suggestions
 * after it shift by the length change, and any suggestion the edit touched is dropped.
 */
export function rebaseSuggestions(list: Suggestion[], oldText: string, newText: string): Suggestion[] {
  if (oldText === newText) return list;

  let prefix = 0;
  const maxPrefix = Math.min(oldText.length, newText.length);
  while (prefix < maxPrefix && oldText[prefix] === newText[prefix]) prefix++;

  let suffix = 0;
  const maxSuffix = maxPrefix - prefix;
  while (suffix < maxSuffix && oldText[oldText.length - 1 - suffix] === newText[newText.length - 1 - suffix]) suffix++;

  const delta = newText.length - oldText.length;
  const changedOldEnd = oldText.length - suffix;

  const result: Suggestion[] = [];
  for (const s of list) {
    if (s.end <= prefix) result.push(s);
    else if (s.start >= changedOldEnd) result.push({ ...s, start: s.start + delta, end: s.end + delta });
    // otherwise the edit overlaps this suggestion: it no longer applies
  }
  return result;
}

/** Returns null when the text no longer matches what the suggestion was made for. */
export function applySuggestion(text: string, s: Suggestion): string | null {
  if (text.slice(s.start, s.end) !== s.original) return null;
  return text.slice(0, s.start) + s.replacement + text.slice(s.end);
}

export function applyAll(text: string, list: Suggestion[]): string {
  let result = text;
  // Last to first, so earlier offsets stay valid while we edit.
  for (const s of [...list].sort((a, b) => b.start - a.start)) {
    const next = applySuggestion(result, s);
    if (next !== null) result = next;
  }
  return result;
}

export interface Segment {
  text: string;
  suggestionId?: string;
}

/** Split text into plain and flagged pieces for rendering. Skips overlapping or stale ranges. */
export function toSegments(text: string, list: Suggestion[]): Segment[] {
  const segments: Segment[] = [];
  let cursor = 0;
  for (const s of [...list].sort((a, b) => a.start - b.start)) {
    if (s.start < cursor || s.end > text.length || s.end <= s.start) continue;
    if (s.start > cursor) segments.push({ text: text.slice(cursor, s.start) });
    segments.push({ text: text.slice(s.start, s.end), suggestionId: s.id });
    cursor = s.end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor) });
  return segments;
}

export const dismissKey = (s: Pick<Suggestion, "original" | "replacement">) => `${s.original}→${s.replacement}`;
