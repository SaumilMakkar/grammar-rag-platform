"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Suggestion, toSegments } from "@/lib/suggestions";

// useLayoutEffect warns when rendered on the server; fall back to useEffect there.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

interface Props {
  value: string;
  onChange: (value: string) => void;
  suggestions: Suggestion[];
  onAccept: (id: string) => void;
  onDismiss: (id: string) => void;
  note?: string;
  placeholder?: string;
}

/**
 * A textarea with underlined suggestions drawn *behind* it. The backdrop renders the same
 * text in the same font and wrapping, with flagged ranges underlined. The textarea sits on
 * top with a transparent background, so typing, selection and undo all stay native.
 * The textarea grows with its content (no inner scrolling), which keeps the two aligned.
 */
export default function InlineEditor({ value, onChange, suggestions, onAccept, onDismiss, note, placeholder }: Readonly<Props>) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [popPos, setPopPos] = useState<{ top: number; left: number } | null>(null);

  const segments = useMemo(() => toSegments(value, suggestions), [value, suggestions]);
  const active = suggestions.find((s) => s.id === activeId) ?? null;

  // Grow with the content so the textarea never scrolls internally.
  useIsoLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  // Anchor the popover under the first line of the active mark.
  useIsoLayoutEffect(() => {
    if (!active) {
      setPopPos(null);
      return;
    }
    const mark = backdropRef.current?.querySelector<HTMLElement>(`[data-sid="${active.id}"]`);
    const wrap = wrapRef.current;
    if (!mark || !wrap) {
      setActiveId(null);
      return;
    }
    const rect = mark.getClientRects()[0] ?? mark.getBoundingClientRect();
    const wrapRect = wrap.getBoundingClientRect();
    setPopPos({ top: rect.bottom - wrapRect.top + 6, left: Math.max(0, Math.min(rect.left - wrapRect.left, wrapRect.width - 280)) });
  }, [active, value]);

  // The suggestion went away (accepted, dismissed, or invalidated by typing).
  useEffect(() => {
    if (activeId && !active) setActiveId(null);
  }, [activeId, active]);

  function handleClick(e: React.MouseEvent<HTMLTextAreaElement>) {
    const { selectionStart, selectionEnd } = e.currentTarget;
    if (selectionStart !== selectionEnd) return; // the user is selecting text, not clicking a mark
    const hit = suggestions.find((s) => selectionStart >= s.start && selectionStart <= s.end);
    setActiveId(hit ? hit.id : null);
  }

  return (
    <div className="ie-wrap" ref={wrapRef}>
      <div className="ie-backdrop" ref={backdropRef} aria-hidden="true">
        {segments.map((seg, i) =>
          seg.suggestionId ? (
            <mark
              key={`${seg.suggestionId}-${i}`}
              className={`sugg-mark${seg.suggestionId === activeId ? " is-active" : ""}`}
              data-sid={seg.suggestionId}
            >
              {seg.text}
            </mark>
          ) : (
            <span key={`t-${i}`}>{seg.text}</span>
          )
        )}
        {/* A trailing newline would otherwise collapse and misalign the last line. */}
        {value.endsWith("\n") ? "​" : ""}
      </div>
      <textarea
        ref={textareaRef}
        className="ie-input"
        value={value}
        placeholder={placeholder}
        spellCheck={false}
        onChange={(e) => {
          setActiveId(null);
          onChange(e.target.value);
        }}
        onClick={handleClick}
        onBlur={() => setActiveId(null)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setActiveId(null);
        }}
      />
      {active && popPos && (
        <div
          className="sugg-pop"
          style={{ top: popPos.top, left: popPos.left }}
          // Keep focus in the textarea while using the popover.
          onMouseDown={(e) => e.preventDefault()}
        >
          <div className="sugg-change">
            {active.original && <del>{active.original}</del>}
            {active.original && active.replacement && <span className="sugg-arrow">→</span>}
            {active.replacement ? <ins>{active.replacement}</ins> : <span className="sugg-remove">remove</span>}
          </div>
          {note && <p className="sugg-note">{note}</p>}
          <div className="sugg-actions">
            <button type="button" className="sugg-accept" onClick={() => onAccept(active.id)}>
              accept
            </button>
            <button type="button" className="sugg-dismiss" onClick={() => onDismiss(active.id)}>
              dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
