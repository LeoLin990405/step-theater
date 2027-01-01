"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { EngineBadge, type EngineAvailability } from "../components/EngineBadge";
import { EpisodeForgeBar } from "../components/EpisodeForgeBar";
import { JudgeGuideModal } from "../components/JudgeGuideModal";
import { TheaterMarquee } from "../components/TheaterMarquee";
import type { PublicCaseSummary, PublicCaseView } from "../lib/schema";
import { FORMAL_PROOF_SUMMARY } from "../lib/formal-proofs";
import { createStoredSession, findResumableSession, saveSession } from "../lib/storage";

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
  const closeGuide = useCallback(() => setGuideOpen(false), []);
  const handleEngineChange = useCallback((next: EngineAvailability) => setEngineAvailability(next), []);
  const engineUnavailable = engineAvailability === "unavailable";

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

  async function enterCase(summary: PublicCaseSummary) {
    setOpeningId(summary.id);
    setError(null);
    try {
      const response = await fetch(`/api/cases/${summary.id}`, { cache: "no-store" });
      const payload = (await response.json()) as { caseView?: PublicCaseView; message?: string };
      if (!response.ok || !payload.caseView) {
        throw new Error(payload.message ?? "This case could not be opened.");
      }
      const existing = findResumableSession(summary.id);
      if (existing) {
        routeToSession(existing);
        return;
      }
      const session = createStoredSession(payload.caseView);
      if (!saveSession(session)) {
        throw new Error("Browser storage is unavailable. Enable local storage to save your progress.");
      }
      routeToSession(session);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "This case could not be opened.");
    } finally {
      setOpeningId(null);
    }
  }

  function handleForged(payload: ForgePayload) {
    const session = createStoredSession(payload.caseView, payload.caseToken);
    if (!saveSession(session)) {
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

        <TheaterMarquee
          cases={cases}
          loading={loading}
          openingId={openingId}
          onEnterCase={(summary) => {
            void enterCase(summary);
          }}
        />

        <div className="mt-10">
          <EpisodeForgeBar onCreated={handleForged} disabled={engineUnavailable} />
        </div>
      </div>
      <JudgeGuideModal open={guideOpen} onClose={closeGuide} />
    </main>
  );
}
