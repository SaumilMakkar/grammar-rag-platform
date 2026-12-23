"use client";

import { useEffect, useRef, useState } from "react";
import { CorrectionResponse } from "@/types";
import { LIVE_DEBOUNCE_MS, checkKey, shouldAutoCheck } from "@/lib/liveCheck";
import InlineEditor from "@/components/InlineEditor";
import { CHECK_LANGUAGES } from "@/lib/languages";
import {
  Suggestion,
  applyAll,
  applySuggestion,
  deriveSuggestions,
  dismissKey,
  rebaseSuggestions
} from "@/lib/suggestions";

const TONES = ["neutral", "formal", "casual", "confident", "friendly"] as const;
const LANGUAGES = ["", "Spanish", "French", "Hindi", "German", "Japanese", "Punjabi"];

export default function Editor({
  onResult,
  onStreamChunk
}: {
  onResult: (r: CorrectionResponse | null, loading: boolean, original: string) => void;
  onStreamChunk: (text: string | null) => void;
}) {
  const [text, setText] = useState("");
  const [tone, setTone] = useState<string>("neutral");
  const [translateTo, setTranslateTo] = useState<string>("");
  const [language, setLanguage] = useState<string>(""); // language the draft is written in; "" = auto-detect
  const [loading, setLoading] = useState(false); // a button-click check is running
  const [live, setLive] = useState(true); // check automatically after a typing pause
  const [liveChecking, setLiveChecking] = useState(false);

  // The request currently in flight, so typing (or a button click) can cancel it.
  const inflight = useRef<{ controller: AbortController; auto: boolean } | null>(null);
  // Only the newest request may update the UI; older ones that finish late are dropped.
  const requestId = useRef(0);
  const lastKey = useRef<string | null>(null);

  // Inline suggestions: underlined ranges in the draft, plus the model's one-line explanation.
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [note, setNote] = useState("");
  // Suggestions the user dismissed, so a later re-check doesn't bring the same one back.
  const dismissed = useRef<Set<string>>(new Set());
  // Always the current text, even inside callbacks created for an older render.
  const textRef = useRef(text);
  textRef.current = text;

  // Typing shifts the underlines along with the text (and drops any the edit touched).
  function handleChange(next: string) {
    setSuggestions((prev) => rebaseSuggestions(prev, textRef.current, next));
    textRef.current = next;
    setText(next);
  }

  function applyText(next: string, remaining: Suggestion[]) {
    setSuggestions(rebaseSuggestions(remaining, textRef.current, next));
    textRef.current = next;
    setText(next);
  }

  function acceptSuggestion(id: string) {
    const s = suggestions.find((x) => x.id === id);
    if (!s) return;
    const next = applySuggestion(textRef.current, s);
    if (next === null) {
      setSuggestions((prev) => prev.filter((x) => x.id !== id));
      return;
    }
    applyText(next, suggestions.filter((x) => x.id !== id));
  }

  function dismissSuggestion(id: string) {
    const s = suggestions.find((x) => x.id === id);
    if (s) dismissed.current.add(dismissKey(s));
    setSuggestions((prev) => prev.filter((x) => x.id !== id));
  }

  function acceptAll() {
    applyText(applyAll(textRef.current, suggestions), []);
  }

  async function runCheck(auto: boolean) {
    if (!text.trim()) return;
    if (!auto && loading) return;
    // A live check never interrupts a check the user asked for with the button.
    if (auto && inflight.current && !inflight.current.auto) return;

    inflight.current?.controller.abort();
    const controller = new AbortController();
    inflight.current = { controller, auto };
    const myId = ++requestId.current;
    const stale = () => myId !== requestId.current;
    lastKey.current = checkKey(text, tone, translateTo, language);

    if (auto) {
      setLiveChecking(true);
    } else {
      setLiveChecking(false);
      setLoading(true);
      onResult(null, true, text);
      onStreamChunk(""); // reset the stream chunk state
    }

    try {
      const res = await fetch("/api/correct/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, tone, translateTo: translateTo || undefined, language: language || undefined, auto }),
        signal: controller.signal
      });
      if (stale()) return;

      if (res.status === 429) {
        const retryAfter = res.headers.get("Retry-After");
        if (auto) setLive(false); // stop hammering a limit we've already hit
        onStreamChunk(null);
        onResult(
          {
            corrected: "",
            explanation: `You've hit the rate limit${auto ? " (live checking is now off)" : ""}. Try again in ${
              retryAfter ? Math.ceil(Number(retryAfter) / 60) : "a few"
            } minute(s).`,
            appliedRules: []
          },
          false,
          text
        );
        return;
      }

      if (!res.ok) {
        if (auto) return; // a failed background check shouldn't wipe out what's on screen
        const err = await res.json().catch(() => ({}));
        onStreamChunk(null);
        onResult(
          {
            corrected: "",
            explanation: err.error || "Something went wrong. Please try again.",
            appliedRules: []
          },
          false,
          text
        );
        return;
      }

      if (!res.body) throw new Error("No stream body");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let fullText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        fullText += decoder.decode(value, { stream: true });
        // Live checks keep the previous result on screen until the new one is complete.
        if (!auto) onStreamChunk(fullText.split("===META===")[0]); // only show text before the delimiter
      }
      if (stale()) return;

      const [correctedPart, metaPart] = fullText.split("===META===");
      let meta: { explanation: string; appliedRules: string[]; translated?: string } = {
        explanation: "",
        appliedRules: []
      };
      try {
        meta = JSON.parse((metaPart ?? "{}").trim());
      } catch {
        // fall back to empty meta
      }

      const corrected = correctedPart?.trim() ?? "";
      onResult({ corrected, ...meta }, false, text);

      // Underline what changed. Offsets are for the text we checked; if the user has typed
      // since, rebase them onto what's in the box now.
      const fresh = deriveSuggestions(text, corrected).filter((s) => !dismissed.current.has(dismissKey(s)));
      setSuggestions(rebaseSuggestions(fresh, text, textRef.current));
      setNote(meta.explanation);
    } catch {
      // An aborted request was superseded on purpose; it isn't an error.
      if (controller.signal.aborted || stale()) return;
      if (!auto) onResult(null, false, text);
    } finally {
      if (inflight.current?.controller === controller) inflight.current = null;
      if (!stale()) {
        setLoading(false);
        setLiveChecking(false);
        onStreamChunk(null);
      }
    }
  }

  // Always call the latest closure (current text/tone), whichever render scheduled the timer.
  const runCheckRef = useRef(runCheck);
  runCheckRef.current = runCheck;

  // Debounce: every change restarts the timer, so a check fires only after typing pauses.
  useEffect(() => {
    if (!live) return;
    if (!shouldAutoCheck(text, checkKey(text, tone, translateTo, language), lastKey.current)) return;

    const timer = setTimeout(() => runCheckRef.current(true), LIVE_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      // The text moved on, so an in-flight live check is already out of date: cancel it
      // (the server stops generating too). A check started with the button is left alone.
      if (inflight.current?.auto) inflight.current.controller.abort();
    };
  }, [text, tone, translateTo, language, live]);

  // Leaving the page cancels whatever is still running.
  useEffect(() => () => inflight.current?.controller.abort(), []);

  return (
    <div className="manuscript">
      <label>Draft</label>
      <InlineEditor
        value={text}
        onChange={handleChange}
        suggestions={suggestions}
        onAccept={acceptSuggestion}
        onDismiss={dismissSuggestion}
        note={note}
        placeholder="Paste or write the text you want checked…"
      />
      <div className="controls">
        <select value={tone} onChange={(e) => setTone(e.target.value)}>
          {TONES.map((t) => (
            <option key={t} value={t}>tone: {t}</option>
          ))}
        </select>
        <select value={language} onChange={(e) => setLanguage(e.target.value)} aria-label="Language of your draft">
          <option value="">language: auto-detect</option>
          {CHECK_LANGUAGES.map((l) => (
            <option key={l} value={l}>language: {l}</option>
          ))}
        </select>
        <select value={translateTo} onChange={(e) => setTranslateTo(e.target.value)}>
          {LANGUAGES.map((l) => (
            <option key={l} value={l}>{l ? `translate: ${l}` : "no translation"}</option>
          ))}
        </select>
        <label className="live-toggle" title="Check automatically when you pause typing">
          <input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} />
          live check{liveChecking ? " · checking…" : ""}
        </label>
        {suggestions.length > 0 && (
          <button type="button" className="accept-all-btn" onClick={acceptAll}>
            accept all ({suggestions.length})
          </button>
        )}
        <button className="correct-btn" onClick={() => runCheck(false)} disabled={loading}>
          {loading ? "checking…" : "check draft"}
        </button>
      </div>
    </div>
  );
}
