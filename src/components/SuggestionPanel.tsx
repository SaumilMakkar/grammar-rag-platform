"use client";

import { useState } from "react";
import { CorrectionResponse } from "@/types";
import DiffView from "@/components/DiffView";
import { isExcerptLabel } from "@/lib/guidance";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked (insecure origin, permissions); the text stays selectable.
    }
  }

  return (
    <button type="button" className="copy-btn" onClick={copy}>
      {copied ? "copied" : "copy"}
    </button>
  );
}

export default function SuggestionPanel({
  original,
  result,
  loading,
  streaming
}: {
  original: string;
  result: CorrectionResponse | null;
  loading: boolean;
  streaming?: string | null;
}) {
  if (loading) {
    if (!streaming) return <p>Checking against your style rules…</p>;
    return (
      <div className="result">
        <h2>margin notes</h2>
        <DiffView original={original} corrected={streaming} />
      </div>
    );
  }
  if (!result) return <p>Submit a draft above to see corrections here.</p>;

  const ruleTags = result.appliedRules.filter((r) => !isExcerptLabel(r));

  return (
    <div className="result">
      <h2>margin notes</h2>
      {/* No corrected text means the request failed or was blocked; a diff against "" would
          just strike out the whole draft, so show only the message. */}
      {result.corrected && <DiffView original={original} corrected={result.corrected} />}
      <p className="explanation">{result.explanation}</p>
      {/* Only the user's own rules are shown as tags; style-guide excerpts still steer the
          correction and are logged in history, but aren't listed here. */}
      {ruleTags.length > 0 && (
        <div className="rule-tags">
          {ruleTags.map((r, i) => (
            <span className="rule-tag" key={i}>{r}</span>
          ))}
        </div>
      )}
      {result.corrected && (
        <div className="final-text">
          <div className="final-text-head">
            <span>Final text</span>
            <CopyButton text={result.corrected} />
          </div>
          <p>{result.corrected}</p>
        </div>
      )}
      {result.translated && <p className="translation">{result.translated}</p>}
    </div>
  );
}