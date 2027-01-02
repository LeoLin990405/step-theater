"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { SessionLedger } from "../lib/schema";
import { useModalFocus } from "../lib/use-modal-focus";

interface PlayscriptHistoryDrawerProps {
  open: boolean;
  history: SessionLedger["history"];
  caseTitle: string;
  onClose: () => void;
}

type HistoryFilter = "all" | "contradictions" | "clues";

export function filterPlayscriptHistory(
  history: SessionLedger["history"],
  options: { filter: HistoryFilter; query: string; speaker?: string },
): SessionLedger["history"] {
  const normalizedQuery = options.query.trim().toLowerCase();
  return history.filter((entry) => {
    if (options.filter === "contradictions" && !entry.beat.contradictionVerified) return false;
    if (options.filter === "clues" && entry.beat.unlockedClueIds.length === 0) return false;
    if (options.speaker && entry.beat.speakerName !== options.speaker) return false;
    if (!normalizedQuery) return true;
    const haystack = [
      entry.playerAction,
      entry.beat.speakerName,
      entry.beat.dialogue,
      entry.beat.stageDirection,
      entry.beat.interjection?.speakerName ?? "",
      entry.beat.interjection?.line ?? "",
      entry.beat.contradictionVerified?.explanation ?? "",
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}

export function PlayscriptHistoryDrawer({
  open,
  history,
  caseTitle,
  onClose,
}: PlayscriptHistoryDrawerProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [speaker, setSpeaker] = useState<string>("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    setFilter("all");
    setSpeaker("");
    setQuery("");
  }, [open]);

  useModalFocus(open, dialogRef, onClose, { initialFocusRef: closeRef });

  const speakers = useMemo(
    () => [...new Set(history.map((entry) => entry.beat.speakerName))],
    [history],
  );
  const filteredHistory = useMemo(
    () =>
      filterPlayscriptHistory(history, {
        filter,
        query,
        ...(speaker ? { speaker } : {}),
      }),
    [history, filter, query, speaker],
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-stage-ink/80"
      role="presentation"
      onClick={onClose}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-playscript-history="true"
        className="h-full w-full max-w-2xl overflow-y-auto border-l border-dossier-ink/30 bg-dossier-paper text-dossier-ink shadow-[-24px_0_80px_rgba(0,0,0,.45)]"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="sticky top-0 z-10 border-b border-dossier-ink/25 bg-dossier-paper/95 px-5 py-4 backdrop-blur sm:px-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-mono text-xs text-dossier-ink/55">Prompt book · {caseTitle}</p>
              <h2 id={titleId} className="mt-1 font-serif text-3xl">
                Playscript history
              </h2>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="border border-dossier-ink/35 px-3 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dossier-ink"
            >
              Close
            </button>
          </div>
          <div data-history-controls="true" className="mt-4 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Search playscript"
                placeholder="Search dialogue, actions, or speakers..."
                className="min-w-[12rem] flex-1 border border-dossier-ink/30 bg-white/70 px-3 py-1.5 text-sm text-dossier-ink placeholder:text-dossier-ink/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dossier-ink"
              />
              {speakers.length > 1 && (
                <select
                  aria-label="Filter by speaker"
                  value={speaker}
                  onChange={(event) => setSpeaker(event.target.value)}
                  className="border border-dossier-ink/30 bg-white/70 px-2.5 py-1.5 text-xs text-dossier-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dossier-ink"
                >
                  <option value="">All speakers</option>
                  {speakers.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter beats">
                {(
                  [
                    ["all", "All beats"],
                    ["contradictions", "Contradictions"],
                    ["clues", "Clue unlocks"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={filter === value}
                    onClick={() => setFilter(value)}
                    className={`border px-2.5 py-1 font-mono text-[11px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dossier-ink ${
                      filter === value
                        ? "border-dossier-ink bg-dossier-ink text-dossier-paper"
                        : "border-dossier-ink/30 text-dossier-ink/75 hover:border-dossier-ink"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="font-mono text-[11px] text-dossier-ink/60">
                Showing {filteredHistory.length} of {history.length}
              </span>
            </div>
          </div>
        </header>

        {filteredHistory.length === 0 ? (
          <div className="px-5 py-12 text-center sm:px-8">
            <p className="font-serif text-xl text-dossier-ink/75">
              No beats match your current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setFilter("all");
                setSpeaker("");
                setQuery("");
                window.requestAnimationFrame(() => searchInputRef.current?.focus());
              }}
              className="mt-4 border border-dossier-ink/35 px-3 py-1.5 text-xs font-medium text-dossier-ink"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <ol className="px-5 py-6 sm:px-8 sm:py-8">
            {filteredHistory.map((entry, index) => {
              const contradiction = entry.beat.contradictionVerified;
              return (
                <li
                  key={`${entry.turn}-${index}`}
                  className={`relative border-l py-1 pl-5 sm:pl-7 ${
                    contradiction ? "border-crimson-seal" : "border-dossier-ink/20"
                  }`}
                >
                  <span
                    className={`absolute -left-[5px] top-2 h-2.5 w-2.5 rounded-full ${
                      contradiction ? "bg-crimson-seal" : "bg-dossier-ink/35"
                    }`}
                    aria-hidden="true"
                  />
                  <div className="flex flex-wrap items-baseline justify-between gap-2 font-mono text-[11px] text-dossier-ink/55">
                    <span>Turn {String(entry.turn).padStart(2, "0")}</span>
                    <span>{entry.playerAction}</span>
                  </div>
                  <p className="mt-3 max-w-[66ch] font-serif text-base italic leading-relaxed text-dossier-ink/65">
                    {entry.beat.stageDirection}
                  </p>
                  <div className="mt-4 max-w-[66ch]">
                    <p className="font-sans text-sm font-semibold text-dossier-ink">
                      {entry.beat.speakerName}
                    </p>
                    <p className="mt-1 font-serif text-xl leading-[1.55] text-dossier-ink">
                      “{entry.beat.dialogue}”
                    </p>
                  </div>
                  {contradiction && (
                    <div
                      data-contradiction-beat={contradiction.contradictionId}
                      className="mt-4 border border-crimson-seal/50 bg-crimson-seal/8 p-3"
                    >
                      <p className="font-serif text-lg font-semibold text-crimson-seal">
                        Contradiction verified
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-dossier-ink/80">
                        {contradiction.explanation}
                      </p>
                    </div>
                  )}
                  {index < filteredHistory.length - 1 && <div className="h-8" />}
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
