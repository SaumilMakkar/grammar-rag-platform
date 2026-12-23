/**
 * Languages the checker is set up for. "auto" lets the model detect the language itself.
 * Pure module: shared by the UI (dropdown), the routes (validation) and the prompt.
 */

export const CHECK_LANGUAGES = ["English", "Spanish", "French", "German"] as const;
export type CheckLanguage = (typeof CHECK_LANGUAGES)[number];

/**
 * The language value comes from the request body and ends up inside the system prompt, so
 * it is matched against the fixed list rather than passed through. Anything else (including
 * "" and "auto") means "detect it".
 */
export function normalizeLanguage(value: unknown): CheckLanguage | undefined {
  return CHECK_LANGUAGES.find((l) => l === value);
}

export function languageInstruction(language?: unknown): string {
  const known = normalizeLanguage(language);
  const which = known ?? "that language";

  const subject = known
    ? `The text is written in ${known}.`
    : "Detect the language of the user's text.";

  return [
    `${subject} Correct it in ${known ?? "the same language"} and never translate it unless a translation is requested below.`,
    `Write the explanation in ${which} too.`,
    `Apply the rules and excerpts below only where they make sense for ${which}: ` +
      `a rule written for another language (for example English punctuation habits) may not apply.`
  ].join(" ");
}
