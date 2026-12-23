"use client";

import { useEffect, useRef, useState } from "react";

interface SourceRow {
  source: string;
  libraryId?: string;
  chunks: number;
}

interface LibraryGuide {
  id: string;
  title: string;
  description: string;
  language: string;
  category: string;
  enabled: boolean;
}

const MAX_BYTES = 300_000;
const FILTERS = ["All", "English", "Spanish", "French", "German"] as const;

export default function KnowledgePanel() {
  const [sources, setSources] = useState<SourceRow[]>([]);
  const [library, setLibrary] = useState<LibraryGuide[]>([]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("English");
  const [busy, setBusy] = useState<string | null>(null); // library id or source name being changed
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function load() {
    const [s, l] = await Promise.all([fetch("/api/knowledge"), fetch("/api/knowledge/library")]);
    if (s.ok) setSources(await s.json());
    if (l.ok) setLibrary(await l.json());
  }

  useEffect(() => {
    load();
  }, []);

  async function toggleGuide(guide: LibraryGuide) {
    if (busy) return;
    setBusy(guide.id);
    setError(null);
    try {
      const res = guide.enabled
        ? await fetch(`/api/knowledge/library?id=${encodeURIComponent(guide.id)}`, { method: "DELETE" })
        : await fetch("/api/knowledge/library", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: guide.id })
          });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error || "Something went wrong. Please try again.");
        return;
      }
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function removeSource(row: SourceRow) {
    if (busy) return;
    setBusy(row.libraryId ?? row.source);
    try {
      await fetch(
        row.libraryId
          ? `/api/knowledge/library?id=${encodeURIComponent(row.libraryId)}`
          : `/api/knowledge?source=${encodeURIComponent(row.source)}`,
        { method: "DELETE" }
      );
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function handleFile(file: File) {
    setError(null);
    if (file.size > MAX_BYTES) {
      setError("That file is too large (max about 300 KB of text).");
      return;
    }
    setUploading(true);
    try {
      const text = await file.text();
      const res = await fetch("/api/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: file.name, text })
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error || "Couldn't index that document.");
        return;
      }
      await load();
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const visible = library.filter((g) => filter === "All" || g.language === filter);
  const addingSomething = busy !== null && library.some((g) => g.id === busy && !g.enabled);

  return (
    <div className="rules-panel">
      <h2>Style guides</h2>
      <p className="panel-hint">
        Pick the guides you want applied. Only the parts that fit your text are used for each sentence you check. Fewer guides means more precise matches, so enable just the ones you need.
      </p>

      {sources.length > 0 && (
        <>
          <h3 className="lib-heading">Your guides</h3>
          <ul>
            {sources.map((s) => (
              <li key={s.source}>
                <span>
                  {s.source} <small>· {s.chunks} section{s.chunks === 1 ? "" : "s"}</small>
                </span>
                <button
                  className="delete-rule"
                  onClick={() => removeSource(s)}
                  disabled={busy !== null}
                  aria-label={`Remove style guide: ${s.source}`}
                >
                  {busy === (s.libraryId ?? s.source) ? "…" : "×"}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 className="lib-heading">Guide library</h3>
      <div className="lib-filters" role="group" aria-label="Filter guides by language">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            className={`lib-chip${filter === f ? " is-on" : ""}`}
            onClick={() => setFilter(f)}
          >
            {f}
          </button>
        ))}
      </div>

      <ul className="lib-list">
        {visible.map((g) => (
          <li key={g.id} className="lib-item">
            <div className="lib-text">
              <strong>{g.title}</strong>
              <span className="lib-desc">{g.description}</span>
              <span className="lib-meta">
                {g.category} · {g.language}
              </span>
            </div>
            <button
              type="button"
              className={`lib-toggle${g.enabled ? " is-added" : ""}`}
              onClick={() => toggleGuide(g)}
              disabled={busy !== null}
              aria-pressed={g.enabled}
              aria-label={`${g.enabled ? "Remove" : "Add"} ${g.title}`}
            >
              {busy === g.id ? "…" : g.enabled ? "added ✓" : "add"}
            </button>
          </li>
        ))}
        {library.length === 0 && <li className="lib-empty">Loading the guide library…</li>}
      </ul>
      {addingSomething && (
        <p className="panel-hint">Adding… the first guide can take up to a minute while the language model loads.</p>
      )}

      <details className="lib-upload">
        <summary>Or upload your own guide (.txt or .md)</summary>
        <div className="add-rule">
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.md,.markdown,text/plain,text/markdown"
            disabled={uploading}
            onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
          />
          {uploading && <span>indexing…</span>}
        </div>
      </details>

      {error && <p className="add-rule-error">{error}</p>}
    </div>
  );
}
