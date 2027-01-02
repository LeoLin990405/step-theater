"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { buildClueCrossReferences } from "../lib/evidence-xref";
import type { PublicCaseView, SessionLedger } from "../lib/schema";
import type { HypothesisLink } from "../lib/storage";

type SessionStatement = SessionLedger["statements"][number];

interface EvidenceLedgerProps {
  caseView: PublicCaseView;
  ledger: SessionLedger;
  hypothesisLinks?: readonly HypothesisLink[];
  selectedClueId?: string;
  onSelectClue: (clueId: string) => void;
  onQuickConfront?: (suspectId: string, clueId: string) => void;
  onChallengeStatement?: (statement: SessionStatement) => void;
  highlightClues?: boolean;
  unreadCount?: number;
}

export function ChallengeStatementButton({
  statement,
  onChallenge,
}: {
  statement: SessionStatement;
  onChallenge: (statement: SessionStatement) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChallenge(statement)}
      className="border border-amber-spot/70 px-3 py-2 text-sm text-amber-spot hover:bg-amber-spot/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
    >
      Challenge statement
    </button>
  );
}

export function EvidenceLedger({
  caseView,
  ledger,
  hypothesisLinks = [],
  selectedClueId,
  onSelectClue,
  onQuickConfront,
  onChallengeStatement,
  highlightClues = false,
  unreadCount = 0,
}: EvidenceLedgerProps) {
  const [tab, setTab] = useState<"clues" | "statements">("clues");
  const tabIdPrefix = useId();
  const cluesTabRef = useRef<HTMLButtonElement>(null);
  const statementsTabRef = useRef<HTMLButtonElement>(null);
  const cluesTabId = `${tabIdPrefix}-tab-clues`;
  const statementsTabId = `${tabIdPrefix}-tab-statements`;
  const cluesPanelId = `${tabIdPrefix}-panel-clues`;
  const statementsPanelId = `${tabIdPrefix}-panel-statements`;

  function handleTabKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const next = tab === "clues" ? "statements" : "clues";
      setTab(next);
      (next === "clues" ? cluesTabRef.current : statementsTabRef.current)?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      setTab("clues");
      cluesTabRef.current?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      setTab("statements");
      statementsTabRef.current?.focus();
    }
  }

  useEffect(() => {
    if (highlightClues) setTab("clues");
  }, [highlightClues]);
  const verified = ledger.history.flatMap((entry) =>
    entry.beat.contradictionVerified ? [entry.beat.contradictionVerified] : [],
  );
  const uniqueVerified = [...new Map(verified.map((item) => [item.contradictionId, item])).values()];
  const crossRefs = buildClueCrossReferences(caseView, ledger, hypothesisLinks);
  const suspectName = (suspectId: string) =>
    caseView.suspects.find((candidate) => candidate.id === suspectId)?.name ?? suspectId;

  return (
    <div className="flex h-full min-h-0 flex-col bg-stage-ink">
      <div className="flex items-center justify-between border-b border-stage-line px-4 py-4 sm:px-5">
        <h2 className="font-serif text-2xl text-stage-chalk">Evidence ledger</h2>
        {unreadCount > 0 && (
          <span className="border border-amber-spot px-2 py-0.5 font-mono text-xs text-amber-spot">
            {unreadCount} new
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 border-b border-stage-line" role="tablist" aria-label="Ledger view">
        <button
          ref={cluesTabRef}
          id={cluesTabId}
          type="button"
          role="tab"
          aria-selected={tab === "clues"}
          aria-controls={cluesPanelId}
          tabIndex={tab === "clues" ? 0 : -1}
          onClick={() => setTab("clues")}
          onKeyDown={handleTabKeyDown}
          data-clue-pick-cue={highlightClues || undefined}
          className={`border-b-2 px-4 py-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber-spot ${
            tab === "clues" ? "border-amber-spot text-stage-chalk" : "border-transparent text-muted-chalk"
          } ${highlightClues ? "bg-amber-spot/10 text-amber-spot" : ""}`}
        >
          Clues ({caseView.clues.length})
        </button>
        <button
          ref={statementsTabRef}
          id={statementsTabId}
          type="button"
          role="tab"
          aria-selected={tab === "statements"}
          aria-controls={statementsPanelId}
          tabIndex={tab === "statements" ? 0 : -1}
          onClick={() => setTab("statements")}
          onKeyDown={handleTabKeyDown}
          className={`border-b-2 px-4 py-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber-spot ${
            tab === "statements" ? "border-amber-spot text-stage-chalk" : "border-transparent text-muted-chalk"
          }`}
        >
          Statements ({ledger.statements.length})
        </button>
      </div>

      {highlightClues && (
        <p role="status" className="border-b border-amber-spot/30 bg-amber-spot/5 px-4 py-3 text-sm text-amber-spot sm:px-5">
          Pick an ivory clue to present with your challenge.
        </p>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
        <div
          id={cluesPanelId}
          role="tabpanel"
          aria-labelledby={cluesTabId}
          hidden={tab !== "clues"}
          className="space-y-4"
        >
          {caseView.clues.map((clue, index) => {
            const selected = selectedClueId === clue.id;
            const xref = crossRefs[clue.id];
            const unverifiedOverlaps = (xref?.alibiOverlapSuspectIds ?? []).filter(
              (suspectId) => !xref?.verifiedSuspectIds.includes(suspectId),
            );
            return (
              <article
                key={clue.id}
                data-clue-card={clue.id}
                className={`clue-slip group border transition-[box-shadow,transform] ${
                  selected
                    ? "border-amber-spot shadow-[0_0_0_2px_var(--amber-spot),0_14px_28px_rgba(0,0,0,.28)]"
                    : "border-dossier-ink/25 hover:-translate-y-0.5 hover:shadow-[0_12px_24px_rgba(0,0,0,.24)]"
                }`}
                style={{ transform: selected ? undefined : `rotate(${index % 2 === 0 ? -0.35 : 0.3}deg)` }}
              >
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectClue(clue.id)}
                  className="block w-full p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber-spot"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="font-serif text-xl leading-tight text-dossier-ink">{clue.title}</span>
                    <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full border border-dossier-ink/40" aria-hidden="true" />
                  </span>
                  <span className="mt-3 block text-sm leading-relaxed text-dossier-ink/85">{clue.summary}</span>
                  <span className="mt-4 block font-mono text-[11px] text-dossier-ink/60">{clue.location}</span>
                  <span className="mt-3 block text-xs font-semibold text-dossier-ink">
                    {selected ? "Ready to present" : "Select to present"}
                  </span>
                </button>
                {xref &&
                  (xref.verifiedSuspectIds.length > 0 ||
                    unverifiedOverlaps.length > 0 ||
                    xref.pinnedSuspectIds.length > 0) && (
                    <div
                      data-clue-xref={clue.id}
                      className="flex flex-wrap items-center gap-1.5 border-t border-dossier-ink/15 px-4 py-2.5"
                    >
                      {xref.verifiedSuspectIds.map((suspectId) => (
                        <span
                          key={`verified:${suspectId}`}
                          className="border border-crimson-seal bg-crimson-seal/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-crimson-seal"
                        >
                          Proven · {suspectName(suspectId)}
                        </span>
                      ))}
                      {unverifiedOverlaps.map((suspectId) =>
                        onQuickConfront ? (
                          <button
                            key={`overlap:${suspectId}`}
                            type="button"
                            onClick={() => onQuickConfront(suspectId, clue.id)}
                            className="border border-dossier-ink/40 bg-dossier-ink px-2 py-0.5 font-mono text-[10px] text-dossier-paper hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dossier-ink"
                          >
                            Alibi overlap · Confront {suspectName(suspectId)}
                          </button>
                        ) : (
                          <span
                            key={`overlap:${suspectId}`}
                            className="border border-dossier-ink/30 px-2 py-0.5 font-mono text-[10px] text-dossier-ink/80"
                          >
                            Alibi overlap · {suspectName(suspectId)}
                          </span>
                        ),
                      )}
                      {xref.pinnedSuspectIds
                        .filter(
                          (suspectId) =>
                            !xref.verifiedSuspectIds.includes(suspectId) &&
                            !unverifiedOverlaps.includes(suspectId),
                        )
                        .map((suspectId) => (
                          <span
                            key={`pinned:${suspectId}`}
                            className="border border-dossier-ink/25 px-2 py-0.5 font-mono text-[10px] text-dossier-ink/70"
                          >
                            Pinned · {suspectName(suspectId)}
                          </span>
                        ))}
                    </div>
                  )}
              </article>
            );
          })}
          {caseView.clues.length === 0 && (
            <p className="text-sm text-muted-chalk">No clues have been uncovered yet.</p>
          )}
        </div>
        <div
          id={statementsPanelId}
          role="tabpanel"
          aria-labelledby={statementsTabId}
          hidden={tab !== "statements"}
          className="space-y-4"
        >
          {ledger.statements.map((statement, index) => (
            <div key={`${statement.turn}-${statement.suspectId}-${index}`} className="border-l border-stage-line pl-4">
              <div className="flex items-center justify-between gap-3 text-xs text-muted-chalk">
                <span>{statement.speakerName}</span>
                <span className="font-mono">Turn {String(statement.turn).padStart(2, "0")}</span>
              </div>
              <p className="mt-2 font-serif text-lg leading-relaxed text-stage-chalk">“{statement.quote}”</p>
              {onChallengeStatement && (
                <div className="mt-3">
                  <ChallengeStatementButton statement={statement} onChallenge={onChallengeStatement} />
                </div>
              )}
            </div>
          ))}
          {ledger.statements.length === 0 && (
            <p className="text-sm text-muted-chalk">No suspect statements have been pinned yet.</p>
          )}
        </div>
      </div>

      <div className="border-t border-stage-line bg-stage-surface p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-stage-chalk">
          Contradictions found: {uniqueVerified.length}
        </h3>
        <div className="mt-3 space-y-2">
          {uniqueVerified.map((item) => {
            const suspect = caseView.suspects.find((candidate) => candidate.id === item.suspectId);
            const clue = caseView.clues.find((candidate) => candidate.id === item.clueId);
            return (
              <div key={item.contradictionId} className="border-l-2 border-crimson-seal pl-3 text-sm">
                <p className="text-stage-chalk">
                  {suspect?.name ?? "Suspect"} vs. {clue?.title ?? "uncovered clue"}
                </p>
                <p className="mt-1 leading-relaxed text-muted-chalk">{item.explanation}</p>
              </div>
            );
          })}
          {uniqueVerified.length === 0 && (
            <p className="text-sm text-muted-chalk">Present the right clue to expose a lie.</p>
          )}
        </div>
      </div>
    </div>
  );
}
