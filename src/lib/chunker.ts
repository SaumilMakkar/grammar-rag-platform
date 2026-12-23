/**
 * Text splitting for the knowledge base. Pure functions: no DB, no model.
 */

export const MAX_CHUNK_CHARS = 700;
export const MAX_QUERY_WINDOWS = 8;
const TITLE_BLURB_MAX_CHARS = 200;

/** Split into sentences, also breaking on newlines (list items, headings). */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);
}

/**
 * Break the user's text into at most `max` query windows. Each window is embedded and
 * searched on its own: one embedding of a whole paragraph blurs every topic together,
 * so a rule about numbers would lose out to the paragraph's overall theme.
 */
export function queryWindows(text: string, max = MAX_QUERY_WINDOWS): string[] {
  const sentences = splitSentences(text);
  if (sentences.length === 0) return text.trim() ? [text.trim()] : [];
  if (sentences.length <= max) return sentences;
  const size = Math.ceil(sentences.length / max);
  const windows: string[] = [];
  for (let i = 0; i < sentences.length; i += size) {
    windows.push(sentences.slice(i, i + size).join(" "));
  }
  return windows;
}

function splitLongParagraph(paragraph: string, maxChars: number): string[] {
  const pieces: string[] = [];
  let current = "";
  for (const sentence of splitSentences(paragraph)) {
    // A single sentence longer than the limit is hard-split so no chunk can exceed it.
    const parts = sentence.length > maxChars ? sentence.match(new RegExp(`.{1,${maxChars}}`, "gs")) ?? [] : [sentence];
    for (const part of parts) {
      if (current && current.length + part.length + 1 > maxChars) {
        pieces.push(current);
        current = part;
      } else {
        current = current ? `${current} ${part}` : part;
      }
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

/**
 * Chunk a document for embedding: paragraph-aware, at most `maxChars` per chunk, and
 * each chunk is prefixed with the nearest markdown heading so it keeps its context
 * ("Numbers: Spell out…" retrieves far better than a bare sentence).
 */
export function chunkDocument(text: string, maxChars = MAX_CHUNK_CHARS): string[] {
  return chunkSections(text, maxChars).map((s) => (s.heading ? `${s.heading}\n${s.body}` : s.body));
}

export interface Section {
  heading: string; // nearest markdown heading, "" if none
  body: string;
}

/** Same chunking, but keeps the heading separate so it can be shown as a clean label. */
export function chunkSections(text: string, maxChars = MAX_CHUNK_CHARS): Section[] {
  const normalized = text.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return [];

  const chunks: Section[] = [];
  let heading = "";
  let buffer = "";
  let headingsSeen = 0;
  let firstLevel = 0;

  const flush = () => {
    if (buffer.trim()) chunks.push({ heading, body: buffer.trim() });
    buffer = "";
  };

  for (const block of normalized.split(/\n[ \t]*\n/)) {
    const trimmed = block.trim();
    if (!trimmed) continue;

    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (headingMatch && !trimmed.includes("\n")) {
      const level = headingMatch[1].length;
      // A document title with a one-line blurb, followed by real sections, carries no rules
      // of its own. Indexed, it matches almost any query a little and crowds out useful chunks.
      const isTitleBlurb =
        headingsSeen === 1 && firstLevel === 1 && level > 1 && chunks.length === 0 && buffer.trim().length < TITLE_BLURB_MAX_CHARS;
      if (isTitleBlurb) buffer = "";
      else flush();
      if (headingsSeen === 0) firstLevel = level;
      headingsSeen++;
      heading = headingMatch[2].trim();
      continue;
    }

    for (const piece of trimmed.length > maxChars ? splitLongParagraph(trimmed, maxChars) : [trimmed]) {
      if (buffer && buffer.length + piece.length + 2 > maxChars) flush();
      buffer = buffer ? `${buffer}\n\n${piece}` : piece;
    }
  }
  flush();
  return chunks;
}
