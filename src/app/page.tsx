"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { EngineBadge, type EngineAvailability } from "../components/EngineBadge";
import { EpisodeForgeBar } from "../components/EpisodeForgeBar";
import { JudgeGuideModal } from "../components/JudgeGuideModal";
import { TheaterMarquee } from "../components/TheaterMarquee";
import type { PublicCaseSummary, PublicCaseView } from "../lib/schema";
import { FORMAL_PROOF_SUMMARY } from "../lib/formal-proofs";
import {
  commitSessionAtomic,
  deleteSessionAtomic,
  listSavedSessionsAsync,
  subscribeSessionEvents,
} from "../lib/session-idb";
import {
  computeCaseCareerStampsFromSessions,
  computeDetectiveCareerSummaryFromSessions,
  createStoredSession,
  type CaseCareerStamp,
  type DetectiveCareerSummary,
  type StoredSession,
} from "../lib/storage";

type CasesResponse = { cases: PublicCaseSummary[] };
type ForgePayload = { caseView: PublicCaseView; caseToken: string };

export default function HomePage() {
  const router = useRouter();
  const [cases, setCases] = useState<PublicCaseSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [engineAvailability, setEngineAvailability] = useState<EngineAvailability>("checking");
  const [careerStamps, setCareerStamps] = useState<Record<string, CaseCareerStamp>>({});
  const [careerSummary, setCareerSummary] = useState<DetectiveCareerSummary | null>(null);
  const [forgedSessions, setForgedSessions] = useState<StoredSession[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [manualShare, setManualShare] = useState<{ title: string; url: string } | null>(null);
  const closeGuide = useCallback(() => setGuideOpen(false), []);
  const handleEngineChange = useCallback((next: EngineAvailability) => setEngineAvailability(next), []);
  const engineUnavailable = engineAvailability === "unavailable";

  const refreshArchive = useCallback(() => {
    void listSavedSessionsAsync().then((sessions) => {
      setCareerStamps(computeCaseCareerStampsFromSessions(sessions));
      setCareerSummary(
        computeDetectiveCareerSummaryFromSessions(
          cases.length > 0
            ? cases.map((item) => item.id)
            : ["last-signal-deck-4", "velvet-auction", "midnight-sleeper"],
          sessions,
        ),
      );
      setForgedSessions(sessions.filter((session) => Boolean(session.caseToken)).slice(0, 6));
    });
  }, [cases]);

  useEffect(() => {
    refreshArchive();
  }, [refreshArchive]);

  useEffect(() => {
    function handleStorage() {
      refreshArchive();
    }
    window.addEventListener("storage", handleStorage);
    const unsubscribe = subscribeSessionEvents(() => refreshArchive());
    return () => {
      window.removeEventListener("storage", handleStorage);
      unsubscribe();
    };
  }, [refreshArchive]);

  useEffect(() => {
    let active = true;
    fetch("/api/cases", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("cases"))))
      .then((data: CasesResponse) => {
        if (active) setCases(data.cases);
      })
      .catch(() => {
        if (active) setError("The playbills could not be loaded. Refresh to try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function routeToSession(session: { sessionId: string }) {
    router.push(`/play/${session.sessionId}`);
  }

  async function enterCase(summary: PublicCaseSummary, options?: { forceNew?: boolean }) {
    setOpeningId(summary.id);
    setError(null);
    try {
      const response = await fetch(`/api/cases/${summary.id}`, { cache: "no-store" });
      const payload = (await response.json()) as { caseView?: PublicCaseView; message?: string };
      if (!response.ok || !payload.caseView) {
        throw new Error(payload.message ?? "This case could not be opened.");
      }
      if (!options?.forceNew) {
        const sessions = await listSavedSessionsAsync();
        const existing = sessions.find(
          (session) => session.caseView.id === summary.id && !session.ledger.verdict,
        );
        if (existing) {
          routeToSession(existing);
          return;
        }
      }
      const session = createStoredSession(payload.caseView);
      const created = await commitSessionAtomic(session, { mode: "create" });
      if (!created.ok) {
        throw new Error("Browser storage is unavailable. Enable local storage to save your progress.");
      }
      routeToSession(session);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "This case could not be opened.");
    } finally {
      setOpeningId(null);
    }
  }

  async function handleForged(payload: ForgePayload) {
    const session = createStoredSession(payload.caseView, payload.caseToken);
    const created = await commitSessionAtomic(session, { mode: "create" });
    if (!created.ok) {
      setError("Browser storage is unavailable. Enable local storage to save your progress.");
      return;
    }
    routeToSession(session);
  }

  return (
    <main className="min-h-screen bg-stage-ink text-stage-chalk">
      <header className="border-b border-stage-line bg-stage-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div>
            <p className="font-serif text-2xl leading-none">Step Theater</p>
            <p className="mt-1 text-sm text-muted-chalk">Interactive mystery stage</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={guideOpen}
              className="border border-stage-line px-3 py-1.5 text-sm text-muted-chalk hover:text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
            >
              How to play
            </button>
            <EngineBadge onAvailabilityChange={handleEngineChange} />
            {FORMAL_PROOF_SUMMARY.report.overallPass && (
              <span
                data-formal-verified-pill="true"
                title="Six formal verification engines pass in the checked-in machine report"
                className="border border-amber-spot/50 bg-amber-spot/5 px-3 py-1.5 font-mono text-[11px] text-amber-spot"
              >
                6-engine verified
              </span>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-6 sm:px-8 sm:py-8">
        <section className="mb-6 grid gap-4 lg:grid-cols-[1.1fr_.9fr] lg:items-end">
          <div>
            <h1 className="max-w-3xl font-serif text-4xl leading-[1.08] sm:text-5xl">
              Every clue is a cue.
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-chalk sm:text-lg">
              Step into a living noir dossier. Question the cast, present evidence, and let Step 5
              direct the consequences in real time.
            </p>
          </div>
          <p className="max-w-md border-l border-amber-spot pl-4 text-sm leading-relaxed text-muted-chalk lg:justify-self-end">
            No login. No chat bubbles. Just a stage, an evidence ledger, and fifteen turns to find
            the truth.
          </p>
        </section>

        {engineUnavailable && (
          <div role="alert" className="mb-6 border border-crimson-seal/60 bg-crimson-seal/10 px-4 py-3 text-sm text-stage-chalk">
            Live Step 5 engine is not configured (`STEPFUN_API_KEY` missing). Configure the key or set `STEP_THEATER_ALLOW_MOCK=1` for Offline Demo.
          </div>
        )}

        {error && (
          <div role="alert" className="mb-6 border border-crimson-seal bg-crimson-seal/10 px-4 py-3 text-sm text-stage-chalk">
            {error}
          </div>
        )}

        {careerSummary && careerSummary.totalSessions > 0 && (
          <section
            aria-label="Detective career dossier"
            data-career-summary="true"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 border border-stage-line bg-stage-surface/70 px-4 py-2.5 font-mono text-xs text-muted-chalk"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-serif text-sm text-stage-chalk">Detective dossier</span>
              <span>
                Flagship solved:{" "}
                <strong className="text-amber-spot">
                  {careerSummary.solvedFlagship}/{careerSummary.totalFlagship}
                </strong>
              </span>
              {careerSummary.bestAverageScore !== null && (
                <span>
                  Best avg score:{" "}
                  <strong className="text-stage-chalk">{careerSummary.bestAverageScore}/100</strong>
                </span>
              )}
              <span>Active runs: {careerSummary.activeRuns}</span>
              {careerSummary.forgedCount > 0 && (
                <span>Forged commissions: {careerSummary.forgedCount}</span>
              )}
            </div>
            <span className="text-[11px] text-muted-chalk/80">Local browser ledger</span>
          </section>
        )}

        <TheaterMarquee
          cases={cases}
          loading={loading}
          openingId={openingId}
          careerStamps={careerStamps}
          onEnterCase={(summary, options) => {
            void enterCase(summary, options);
          }}
        />

        <div className="mt-10">
          <EpisodeForgeBar onCreated={handleForged} disabled={engineUnavailable} />
        </div>

        {forgedSessions.length > 0 && (
          <section
            aria-labelledby="commissions-heading"
            data-forged-commissions="true"
            className="mt-10 border border-stage-line bg-stage-surface p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="font-mono text-[11px] text-amber-spot">Personal playbill archive</p>
                <h2 id="commissions-heading" className="mt-1 font-serif text-2xl text-stage-chalk">
                  Your forged commissions
                </h2>
              </div>
              <p className="font-mono text-xs text-muted-chalk">
                {forgedSessions.length} saved in this browser
              </p>
            </div>
            {archiveError && (
              <div
                role="alert"
                data-archive-error="true"
                className="mt-4 border border-crimson-seal bg-crimson-seal/10 px-4 py-2.5 text-xs text-stage-chalk"
              >
                <p>{archiveError}</p>
                {manualShare && (
                  <div data-manual-share-url="true" className="mt-2.5 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={manualShare.url}
                      aria-label={`Manual shareable link for ${manualShare.title}`}
                      onFocus={(event) => event.currentTarget.select()}
                      onClick={(event) => event.currentTarget.select()}
                      className="min-w-[14rem] flex-1 border border-stage-line bg-stage-ink px-2.5 py-1.5 font-mono text-[11px] text-amber-spot focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setManualShare(null);
                        setArchiveError(null);
                      }}
                      className="border border-stage-line px-2.5 py-1.5 text-[11px] text-muted-chalk hover:text-stage-chalk"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            )}
            <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {forgedSessions.map((item) => (
                <article
                  key={item.sessionId}
                  className="flex flex-col border border-stage-line bg-stage-ink p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-serif text-lg leading-tight text-stage-chalk">
                      {item.caseView.title}
                    </h3>
                    <span className="shrink-0 border border-stage-line px-2 py-0.5 font-mono text-[10px] text-amber-spot">
                      {item.ledger.verdict
                        ? `${item.ledger.verdict.outcome} · ${item.ledger.verdict.score}`
                        : `Turn ${String(item.ledger.turn).padStart(2, "0")}/${item.caseView.maxTurns}`}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-chalk">
                    {item.caseView.premise}
                  </p>
                  <div className="mt-auto flex flex-wrap gap-2 pt-4">
                    <button
                      type="button"
                      onClick={() => routeToSession(item)}
                      className="bg-amber-spot px-3 py-1.5 text-xs font-medium text-stage-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-chalk"
                    >
                      {item.ledger.verdict ? "Review verdict" : "Resume stage"}
                    </button>
                    {item.caseToken && (
                      <button
                        type="button"
                        onClick={async () => {
                          const link = `${window.location.origin}/play/shared#token=${encodeURIComponent(item.caseToken!)}`;
                          try {
                            await navigator.clipboard.writeText(link);
                            setCopiedId(item.sessionId);
                            setArchiveError(null);
                            setManualShare(null);
                          } catch {
                            setCopiedId(null);
                            setArchiveError(
                              "Clipboard access is unavailable — select and copy the shareable episode link below.",
                            );
                            setManualShare({ title: item.caseView.title, url: link });
                          }
                        }}
                        className="border border-stage-line px-3 py-1.5 text-xs text-stage-chalk hover:border-amber-spot focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
                      >
                        {copiedId === item.sessionId ? "Link copied" : "Copy link"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        if (!(await deleteSessionAtomic(item.sessionId))) {
                          setArchiveError(
                            "Could not remove that commission from browser storage. Check storage permissions and try again.",
                          );
                          return;
                        }
                        setArchiveError(null);
                        setManualShare(null);
                        refreshArchive();
                      }}
                      className="border border-stage-line px-2.5 py-1.5 text-xs text-muted-chalk hover:border-crimson-seal hover:text-crimson-seal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson-seal"
                    >
                      Remove
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
      <JudgeGuideModal open={guideOpen} onClose={closeGuide} />
    </main>
  );
}
