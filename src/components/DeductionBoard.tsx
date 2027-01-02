"use client";

import { useEffect, useId, useRef, useState } from "react";
import { buildPublicCaseTimeline } from "../lib/case-timeline";
import type { PublicCaseView, SessionLedger } from "../lib/schema";
import type { HypothesisLink } from "../lib/storage";
import { useModalFocus } from "../lib/use-modal-focus";
import { SuspectPortrait } from "./SuspectPortrait";

export interface VerifiedContradictionLink {
  contradictionId: string;
  suspectId: string;
  clueId: string;
  explanation: string;
}

interface DeductionBoardProps {
  open: boolean;
  caseView: PublicCaseView;
  ledger: SessionLedger;
  hypothesisLinks: HypothesisLink[];
  onToggleLink: (suspectId: string, clueId: string) => void;
  onConfront: (suspectId: string, clueId: string) => void;
  onClose: () => void;
}

function linkKey(link: HypothesisLink): string {
  return `${link.suspectId}:${link.clueId}`;
}

export function toggleHypothesisLink(
  links: HypothesisLink[],
  suspectId: string,
  clueId: string,
): HypothesisLink[] {
  const key = linkKey({ suspectId, clueId });
  return links.some((link) => linkKey(link) === key)
    ? links.filter((link) => linkKey(link) !== key)
    : [...links, { suspectId, clueId }];
}

export function confrontWithLink(
  link: HypothesisLink,
  onConfront: (suspectId: string, clueId: string) => void,
): void {
  onConfront(link.suspectId, link.clueId);
}

export function getVerifiedContradictionLinks(
  caseView: PublicCaseView,
  ledger: SessionLedger,
): VerifiedContradictionLink[] {
  const verifiedIds = new Set(ledger.verifiedContradictionIds);
  const suspectIds = new Set(caseView.suspects.map((suspect) => suspect.id));
  const unlockedClueIds = new Set(ledger.unlockedClueIds);
  const links = new Map<string, VerifiedContradictionLink>();

  for (const entry of ledger.history) {
    const contradiction = entry.beat.contradictionVerified;
    if (!contradiction || !verifiedIds.has(contradiction.contradictionId)) continue;
    if (!suspectIds.has(contradiction.suspectId) || !unlockedClueIds.has(contradiction.clueId)) {
      continue;
    }
    links.set(contradiction.contradictionId, {
      contradictionId: contradiction.contradictionId,
      suspectId: contradiction.suspectId,
      clueId: contradiction.clueId,
      explanation: contradiction.explanation,
    });
  }

  return [...links.values()];
}

function stringPath(startX: number, endX: number, index: number): string {
  const bend = index % 2 === 0 ? -34 : 34;
  return `M ${startX} 112 C ${startX + bend} 238, ${endX - bend} 332, ${endX} 452`;
}

interface MobileDeductionBoardProps {
  caseView: PublicCaseView;
  ledger: SessionLedger;
  clues: PublicCaseView["clues"];
  verifiedLinks: VerifiedContradictionLink[];
  hypothesisLinks: HypothesisLink[];
  selectedSuspectId?: string;
  notice: string | null;
  onChooseSuspect: (suspectId: string) => void;
  onChooseClue: (clueId: string) => void;
  onConfront: (suspectId: string, clueId: string) => void;
}

function MobileDeductionBoard({
  caseView,
  ledger,
  clues,
  verifiedLinks,
  hypothesisLinks,
  selectedSuspectId,
  notice,
  onChooseSuspect,
  onChooseClue,
  onConfront,
}: MobileDeductionBoardProps) {
  const suspectName = (suspectId: string) =>
    caseView.suspects.find((suspect) => suspect.id === suspectId)?.name ?? suspectId;
  const clueName = (clueId: string) =>
    caseView.clues.find((clue) => clue.id === clueId)?.title ?? clueId;

  return (
    <div data-deduction-mobile="true" className="min-h-0 space-y-5 p-4 md:hidden">
      <section aria-labelledby="mobile-suspects-heading">
        <h3 id="mobile-suspects-heading" className="font-serif text-xl text-stage-chalk">
          Suspects
        </h3>
        <div className="mt-3 space-y-2">
          {caseView.suspects.map((suspect) => {
            const value = ledger.suspectComposure[suspect.id] ?? suspect.initialComposure;
            return (
              <button
                key={suspect.id}
                type="button"
                data-mobile-suspect={suspect.id}
                aria-pressed={selectedSuspectId === suspect.id}
                onClick={() => onChooseSuspect(suspect.id)}
                className={`flex w-full min-w-0 items-center gap-3 border p-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot ${
                  selectedSuspectId === suspect.id
                    ? "border-amber-spot bg-amber-spot/10"
                    : "border-stage-line bg-stage-surface"
                }`}
              >
                <span className="w-20 shrink-0">
                  <SuspectPortrait
                    seed={suspect.portraitSeed}
                    name={suspect.name}
                    composure={value}
                    active={selectedSuspectId === suspect.id}
                    size="sm"
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-serif text-lg text-stage-chalk">
                    {suspect.name}
                  </span>
                  <span className="block truncate text-xs text-muted-chalk">{suspect.role}</span>
                  <span className="mt-1 block font-mono text-[11px] text-amber-spot">
                    Composure {value}%
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="mobile-clues-heading">
        <h3 id="mobile-clues-heading" className="font-serif text-xl text-stage-chalk">
          Ivory clues
        </h3>
        <div className="mt-3 space-y-2">
          {clues.map((clue) => {
            const linked = hypothesisLinks.some((link) => link.clueId === clue.id);
            const verified = verifiedLinks.some((link) => link.clueId === clue.id);
            return (
              <button
                key={clue.id}
                type="button"
                data-mobile-clue={clue.id}
                aria-pressed={linked}
                onClick={() => onChooseClue(clue.id)}
                className="clue-slip w-full min-w-0 break-words border border-dossier-ink/25 p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-spot"
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0 font-serif text-base leading-tight text-dossier-ink">
                    {clue.title}
                  </span>
                  <span
                    className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${
                      verified
                        ? "bg-crimson-seal"
                        : linked
                          ? "bg-amber-spot"
                          : "border border-dossier-ink/40"
                    }`}
                    aria-hidden="true"
                  />
                </span>
                <span className="mt-2 block font-mono text-[10px] leading-relaxed text-dossier-ink/65">
                  {clue.location}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="mobile-verified-heading">
        <h3 id="mobile-verified-heading" className="font-serif text-xl text-stage-chalk">
          Verified contradictions
        </h3>
        <div className="mt-3 space-y-2">
          {verifiedLinks.length === 0 ? (
            <p className="border border-stage-line bg-stage-surface p-3 text-sm text-muted-chalk">
              No verified contradictions yet.
            </p>
          ) : (
            verifiedLinks.map((link) => (
              <article
                key={link.contradictionId}
                data-mobile-verified={link.contradictionId}
                className="border-l-4 border-crimson-seal bg-crimson-seal/10 p-3"
              >
                <p className="font-sans text-sm font-semibold text-stage-chalk">
                  {suspectName(link.suspectId)} ↔ {clueName(link.clueId)}
                </p>
                <p className="mt-1 break-words text-sm leading-relaxed text-stage-chalk/80">
                  {link.explanation}
                </p>
              </article>
            ))
          )}
        </div>
      </section>

      <section aria-labelledby="mobile-hypotheses-heading">
        <h3 id="mobile-hypotheses-heading" className="font-serif text-xl text-stage-chalk">
          Amber hypotheses
        </h3>
        <div className="mt-3 space-y-2">
          {hypothesisLinks.length === 0 ? (
            <p className="border border-stage-line bg-stage-surface p-3 text-sm text-muted-chalk">
              Choose a suspect, then an ivory clue to pin a hypothesis.
            </p>
          ) : (
            hypothesisLinks.map((link) => (
              <article
                key={linkKey(link)}
                data-mobile-hypothesis={linkKey(link)}
                className="border border-amber-spot/45 bg-amber-spot/5 p-3"
              >
                <p className="break-words font-serif text-lg text-stage-chalk">
                  {suspectName(link.suspectId)} ↔ {clueName(link.clueId)}
                </p>
                <button
                  type="button"
                  onClick={() => onConfront(link.suspectId, link.clueId)}
                  className="mt-3 w-full bg-amber-spot px-4 py-2.5 text-sm font-medium text-stage-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-chalk"
                >
                  Confront on stage
                </button>
              </article>
            ))
          )}
        </div>
      </section>

      <p role="status" className="border-t border-stage-line pt-3 text-sm text-muted-chalk">
        {notice ?? "Choose a suspect portrait, then an ivory clue to pin an amber thread."}
      </p>
    </div>
  );
}

export function DeductionBoard({
  open,
  caseView,
  ledger,
  hypothesisLinks,
  onToggleLink,
  onConfront,
  onClose,
}: DeductionBoardProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [boardTab, setBoardTab] = useState<"web" | "timeline">("web");
  const [selectedSuspectId, setSelectedSuspectId] = useState<string | undefined>();
  const [selectedLinkKey, setSelectedLinkKey] = useState<string | null>(
    hypothesisLinks[0] ? linkKey(hypothesisLinks[0]) : null,
  );
  const [notice, setNotice] = useState<string | null>(null);

  const verifiedLinks = getVerifiedContradictionLinks(caseView, ledger);
  const timelineEvents = buildPublicCaseTimeline(caseView, ledger);
  const clues = caseView.clues.filter((clue) => ledger.unlockedClueIds.includes(clue.id));
  const selectedLink =
    hypothesisLinks.find((link) => linkKey(link) === selectedLinkKey) ?? null;
  const selectedSuspect = caseView.suspects.find((suspect) => suspect.id === selectedLink?.suspectId);
  const selectedClue = caseView.clues.find((clue) => clue.id === selectedLink?.clueId);
  const suspectX = [180, 540, 900];
  const clueX = (index: number) =>
    clues.length <= 1 ? 540 : 90 + (index * 900) / (clues.length - 1);

  useEffect(() => {
    if (!open) return;
    setBoardTab("web");
    setSelectedSuspectId(undefined);
    setSelectedLinkKey(hypothesisLinks[0] ? linkKey(hypothesisLinks[0]) : null);
    setNotice(null);
  }, [open, caseView.id]);

  useEffect(() => {
    setSelectedLinkKey((current) => {
      if (current && hypothesisLinks.some((link) => linkKey(link) === current)) return current;
      return hypothesisLinks[0] ? linkKey(hypothesisLinks[0]) : null;
    });
  }, [hypothesisLinks]);

  useModalFocus(open, dialogRef, onClose, { initialFocusRef: closeRef });

  if (!open) return null;

  function chooseSuspect(suspectId: string) {
    setSelectedSuspectId(suspectId);
    setSelectedLinkKey(null);
    setNotice("Now choose an ivory clue to pin or unpin an amber hypothesis.");
  }

  function chooseClue(clueId: string) {
    if (!selectedSuspectId) {
      setNotice("Choose a suspect portrait first, then choose the clue to connect.");
      return;
    }
    const alreadyVerified = verifiedLinks.some(
      (link) => link.suspectId === selectedSuspectId && link.clueId === clueId,
    );
    if (alreadyVerified) {
      setNotice("That thread is already pinned in crimson by a verified contradiction.");
      return;
    }
    const key = linkKey({ suspectId: selectedSuspectId, clueId });
    const removing = hypothesisLinks.some((link) => linkKey(link) === key);
    onToggleLink(selectedSuspectId, clueId);
    setSelectedLinkKey(removing ? null : key);
    setNotice(removing ? "Amber hypothesis removed." : "Amber hypothesis pinned.");
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-stage-ink/92 p-0 sm:p-4"
      role="presentation"
      onClick={onClose}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-deduction-board="true"
        className="flex h-full w-full max-w-7xl flex-col overflow-hidden border border-stage-line bg-stage-ink shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-stage-line bg-stage-surface px-5 py-4 sm:px-7">
          <div>
            <p className="font-mono text-xs text-muted-chalk">{caseView.title}</p>
            <h2 id={titleId} className="mt-1 font-serif text-3xl text-stage-chalk">
              Deduction board
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-chalk">
              Pin a suspect to a clue or inspect the chronological clock to spot overlapping alibis.
            </p>
            <div role="tablist" aria-label="Deduction board view" className="mt-3 inline-flex border border-stage-line bg-stage-ink">
              <button
                type="button"
                role="tab"
                aria-selected={boardTab === "web"}
                onClick={() => setBoardTab("web")}
                className={`px-3 py-1.5 font-mono text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot ${
                  boardTab === "web" ? "bg-amber-spot/15 text-amber-spot" : "text-muted-chalk hover:text-stage-chalk"
                }`}
              >
                Red-string web
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={boardTab === "timeline"}
                onClick={() => setBoardTab("timeline")}
                className={`px-3 py-1.5 font-mono text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot ${
                  boardTab === "timeline" ? "bg-amber-spot/15 text-amber-spot" : "text-muted-chalk hover:text-stage-chalk"
                }`}
              >
                Case timeline ({timelineEvents.length})
              </button>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden items-center gap-4 text-xs text-muted-chalk sm:flex">
              <span className="flex items-center gap-2">
                <span className="h-0.5 w-6 bg-crimson-seal" aria-hidden="true" /> Verified
              </span>
              <span className="flex items-center gap-2">
                <span className="h-0.5 w-6 border-t border-dashed border-amber-spot" aria-hidden="true" /> Hypothesis
              </span>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="border border-stage-line px-3 py-1.5 text-sm text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
            >
              Close
            </button>
          </div>
        </header>

        {boardTab === "timeline" ? (
          <div data-case-timeline="true" className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-7">
            <div className="mx-auto max-w-4xl">
              <p className="font-mono text-xs text-muted-chalk">
                Chronological clock derived strictly from unlocked public clues, alibis, and recorded statements.
              </p>
              {timelineEvents.length === 0 ? (
                <p className="mt-4 border border-stage-line bg-stage-surface p-4 text-sm text-muted-chalk">
                  No timestamped facts are in the public ledger yet. Question suspects to pin exact times.
                </p>
              ) : (
                <ol className="mt-5 space-y-3 border-l border-stage-line pl-5">
                  {timelineEvents.map((event) => (
                    <li
                      key={event.id}
                      data-timeline-event={event.kind}
                      className="relative border border-stage-line bg-stage-surface p-4"
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute -left-[25px] top-5 h-2.5 w-2.5 rounded-full ${
                          event.overlapsSuspectIds.length > 0
                            ? "bg-crimson-seal"
                            : event.kind === "clue"
                              ? "bg-amber-spot"
                              : "bg-muted-chalk"
                        }`}
                      />
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="border border-stage-line bg-stage-ink px-2 py-0.5 font-mono text-xs text-amber-spot">
                            {event.timeLabel}
                          </span>
                          <span className="font-mono text-[10px] uppercase tracking-wider text-muted-chalk">
                            {event.kind}
                          </span>
                          <h3 className="font-serif text-lg text-stage-chalk">{event.title}</h3>
                        </div>
                      </div>
                      <p className="mt-2 text-sm leading-relaxed text-muted-chalk">{event.detail}</p>
                      {event.clueId && event.overlapsSuspectIds.length > 0 && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stage-line pt-3">
                          <span className="font-mono text-[11px] text-crimson-seal">
                            Alibi window overlap:
                          </span>
                          {event.overlapsSuspectIds.map((suspectId) => {
                            const suspect = caseView.suspects.find((s) => s.id === suspectId);
                            if (!suspect) return null;
                            return (
                              <button
                                key={suspectId}
                                type="button"
                                onClick={() => onConfront(suspectId, event.clueId!)}
                                className="border border-amber-spot bg-amber-spot/10 px-2.5 py-1 text-xs font-medium text-amber-spot hover:bg-amber-spot/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
                              >
                                Confront {suspect.name}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        ) : (
        <div className="min-h-0 flex-1 overflow-y-auto md:overflow-hidden">
          <MobileDeductionBoard
            caseView={caseView}
            ledger={ledger}
            clues={clues}
            verifiedLinks={verifiedLinks}
            hypothesisLinks={hypothesisLinks}
            selectedSuspectId={selectedSuspectId}
            notice={notice}
            onChooseSuspect={chooseSuspect}
            onChooseClue={chooseClue}
            onConfront={onConfront}
          />
          <div data-deduction-desktop="true" className="hidden md:block h-full overflow-x-auto">
          <div
            className="relative mx-auto h-[560px] min-w-[1080px] max-w-[1400px] overflow-hidden"
            style={{
              backgroundColor: "#12151C",
              backgroundImage:
                "radial-gradient(circle at 50% 18%, rgba(229,169,59,.09), transparent 42%), linear-gradient(rgba(234,228,215,.025) 1px, transparent 1px), linear-gradient(90deg, rgba(234,228,215,.025) 1px, transparent 1px)",
              backgroundSize: "auto, 28px 28px, 28px 28px",
            }}
          >
            <svg
              viewBox="0 0 1080 560"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              {verifiedLinks.map((link, index) => {
                const suspectIndex = caseView.suspects.findIndex(
                  (suspect) => suspect.id === link.suspectId,
                );
                const clueIndex = clues.findIndex((clue) => clue.id === link.clueId);
                if (suspectIndex < 0 || clueIndex < 0) return null;
                const startX = suspectX[suspectIndex];
                const endX = clueX(clueIndex);
                const path = stringPath(startX, endX, index);
                return (
                  <g key={link.contradictionId}>
                    <path d={path} fill="none" stroke="#7A1F1A" strokeWidth="8" opacity=".38" />
                    <path
                      data-link-type="verified"
                      data-contradiction-id={link.contradictionId}
                      data-suspect-id={link.suspectId}
                      data-clue-id={link.clueId}
                      d={path}
                      fill="none"
                      stroke="#C94038"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                    <path
                      d={path}
                      fill="none"
                      stroke="#EAE4D7"
                      strokeWidth="1.4"
                      strokeDasharray="2 7"
                      strokeLinecap="round"
                      opacity=".34"
                    />
                    <g transform={`translate(${(startX + endX) / 2} 282)`} data-wax-seal="true">
                      <circle r="17" fill="#C94038" stroke="#EAE4D7" strokeWidth="1.5" />
                      <text
                        y="5"
                        textAnchor="middle"
                        fill="#EAE4D7"
                        fontFamily="var(--font-serif)"
                        fontSize="17"
                      >
                        ✓
                      </text>
                    </g>
                  </g>
                );
              })}

              {hypothesisLinks.map((link, index) => {
                const suspectIndex = caseView.suspects.findIndex(
                  (suspect) => suspect.id === link.suspectId,
                );
                const clueIndex = clues.findIndex((clue) => clue.id === link.clueId);
                if (suspectIndex < 0 || clueIndex < 0) return null;
                const path = stringPath(suspectX[suspectIndex], clueX(clueIndex), index + 1);
                return (
                  <g key={linkKey(link)}>
                    <path
                      data-link-type="hypothesis"
                      data-suspect-id={link.suspectId}
                      data-clue-id={link.clueId}
                      data-selected={linkKey(link) === selectedLinkKey}
                      d={path}
                      fill="none"
                      stroke="#E5A93B"
                      strokeWidth={linkKey(link) === selectedLinkKey ? 4 : 2.5}
                      strokeDasharray="8 8"
                      strokeLinecap="round"
                    />
                    <circle
                      cx={(suspectX[suspectIndex] + clueX(clueIndex)) / 2}
                      cy="282"
                      r="5"
                      fill="#E5A93B"
                      stroke="#12151C"
                      strokeWidth="2"
                    />
                  </g>
                );
              })}
            </svg>

            {caseView.suspects.map((suspect, index) => {
              const value = ledger.suspectComposure[suspect.id] ?? suspect.initialComposure;
              return (
                <button
                  key={suspect.id}
                  type="button"
                  data-board-suspect={suspect.id}
                  aria-pressed={selectedSuspectId === suspect.id}
                  onClick={() => chooseSuspect(suspect.id)}
                  className="absolute top-5 w-[190px] -translate-x-1/2 border border-stage-line bg-stage-surface p-2 text-left shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
                  style={{ left: `${(suspectX[index] / 1080) * 100}%` }}
                >
                  <SuspectPortrait
                    seed={suspect.portraitSeed}
                    name={suspect.name}
                    composure={value}
                    active={selectedSuspectId === suspect.id}
                    size="sm"
                  />
                  <span className="mt-2 block truncate font-serif text-lg text-stage-chalk">
                    {suspect.name}
                  </span>
                  <span className="block truncate text-xs text-muted-chalk">{suspect.role}</span>
                </button>
              );
            })}

            {clues.map((clue, index) => {
              const linked = hypothesisLinks.some((link) => link.clueId === clue.id);
              const verified = verifiedLinks.some((link) => link.clueId === clue.id);
              return (
                <button
                  key={clue.id}
                  type="button"
                  data-board-clue={clue.id}
                  aria-pressed={linked}
                  onClick={() => chooseClue(clue.id)}
                  className="clue-slip absolute bottom-5 w-[132px] -translate-x-1/2 border border-dossier-ink/25 p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-spot"
                  style={{ left: `${(clueX(index) / 1080) * 100}%` }}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="font-serif text-sm leading-tight text-dossier-ink">{clue.title}</span>
                    <span
                      className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                        verified ? "bg-crimson-seal" : linked ? "bg-amber-spot" : "border border-dossier-ink/40"
                      }`}
                      aria-hidden="true"
                    />
                  </span>
                  <span className="mt-2 block font-mono text-[9px] leading-relaxed text-dossier-ink/60">
                    {clue.location}
                  </span>
                </button>
              );
            })}
            </div>
          </div>
        </div>
        )}

        <footer className="border-t border-stage-line bg-stage-surface px-5 py-4 sm:px-7">
          {selectedLink && selectedSuspect && selectedClue ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-mono text-xs text-amber-spot">Amber hypothesis</p>
                <p className="mt-1 font-serif text-xl text-stage-chalk">
                  {selectedSuspect.name} ↔ {selectedClue.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => confrontWithLink(selectedLink, onConfront)}
                className="bg-amber-spot px-5 py-2.5 text-sm font-medium text-stage-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-chalk"
              >
                Confront on stage
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-chalk">
                {notice ?? "Choose a suspect portrait, then an ivory clue to pin an amber thread."}
              </p>
              <p className="font-mono text-xs text-muted-chalk">
                {verifiedLinks.length} verified · {hypothesisLinks.length} hypotheses
              </p>
            </div>
          )}
        </footer>
      </section>
    </div>
  );
}
