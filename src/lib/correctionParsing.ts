import { CorrectionResponse } from "@/types";

/**
 * Pure helpers for turning raw model output into a validated result.
 * Kept free of the Groq client so they can be unit-tested without an API key.
 */

/**
 * Rules are shown to the model as a numbered list and the model answers with
 * numbers. Matching on exact rule text breaks as soon as a small model
 * paraphrases a rule; indices can't be paraphrased.
 */
export function resolveAppliedRules(raw: unknown, rules: { text: string }[]): string[] {
  if (!Array.isArray(raw)) return [];
  const applied = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "number" && typeof item !== "string") continue;
    const n = Number(item);
    if (Number.isInteger(n) && n >= 1 && n <= rules.length) {
      applied.add(rules[n - 1].text);
    }
  }
  return [...applied];
}

export function stripFences(raw: string): string {
  return raw.replace(/```json|```/g, "").trim();
}

/** Returns null when the output isn't usable, so the caller can retry. */
export function parseCorrection(
  raw: string,
  rules: { text: string }[],
  wantTranslation: boolean
): CorrectionResponse | null {
  let parsed: Record<string, unknown>;
  try {
    const value = JSON.parse(stripFences(raw));
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    parsed = value as Record<string, unknown>;
  } catch {
    return null;
  }

  if (typeof parsed.corrected !== "string" || !parsed.corrected.trim()) return null;

  const result: CorrectionResponse = {
    corrected: parsed.corrected,
    explanation: typeof parsed.explanation === "string" ? parsed.explanation : "",
    appliedRules: resolveAppliedRules(parsed.appliedRuleNumbers, rules)
  };
  if (wantTranslation && typeof parsed.translated === "string") {
    result.translated = parsed.translated;
  }
  return result;
}

export const META_MARKER = "===META===";

/**
 * Splits streamed model output into the corrected text (forwarded live) and the
 * raw metadata (withheld, so rule numbers can be resolved before the client sees it).
 * Holds back a possible partial marker at the tail so it never leaks to the client.
 */
export function createMetaSplitter(marker = META_MARKER) {
  let full = "";
  let sent = 0;
  return {
    /** Feed a delta; returns the text that is safe to forward right now. */
    push(delta: string): string {
      full += delta;
      const at = full.indexOf(marker);
      const safeEnd = at >= 0 ? at : Math.max(sent, full.length - (marker.length - 1));
      if (safeEnd <= sent) return "";
      const out = full.slice(sent, safeEnd);
      sent = safeEnd;
      return out;
    },
    /** Call once the stream ends; returns the unsent tail plus the parsed pieces. */
    finish(): { flush: string; corrected: string; metaRaw: string | undefined } {
      const at = full.indexOf(marker);
      const corrected = at >= 0 ? full.slice(0, at) : full;
      const metaRaw = at >= 0 ? full.slice(at + marker.length) : undefined;
      const flush = sent < corrected.length ? corrected.slice(sent) : "";
      sent = corrected.length;
      return { flush, corrected, metaRaw };
    }
  };
}

/** Metadata block of the streaming format (JSON after the ===META=== marker). */
export function parseStreamMeta(
  raw: string | undefined,
  rules: { text: string }[]
): { explanation: string; appliedRules: string[]; translated?: string } {
  const meta: { explanation: string; appliedRules: string[]; translated?: string } = {
    explanation: "",
    appliedRules: []
  };
  try {
    const parsed = JSON.parse(stripFences(raw ?? "{}")) as Record<string, unknown>;
    if (typeof parsed.explanation === "string") meta.explanation = parsed.explanation;
    if (typeof parsed.translated === "string") meta.translated = parsed.translated;
    meta.appliedRules = resolveAppliedRules(parsed.appliedRuleNumbers, rules);
  } catch {
    // leave defaults if the model didn't format metadata correctly
  }
  return meta;
}
