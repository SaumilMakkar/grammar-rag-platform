/** Pure helpers for "check as you type" so the rules are testable outside React. */

export const LIVE_DEBOUNCE_MS = 1500; // pause after the last keystroke before checking
export const LIVE_MIN_CHARS = 15; // not worth a model call below this

/** Everything that changes what the correction would be. */
export function checkKey(text: string, tone: string, translateTo: string, language = ""): string {
  return JSON.stringify([text.trim(), tone, translateTo, language]);
}

/**
 * Only check when there is enough text and it differs from what was last checked.
 * The last key is recorded when a check *starts*, so a failed request is not retried
 * in a loop: the text has to change (or the user clicks the button) to try again.
 */
export function shouldAutoCheck(text: string, key: string, lastKey: string | null): boolean {
  return text.trim().length >= LIVE_MIN_CHARS && key !== lastKey;
}
