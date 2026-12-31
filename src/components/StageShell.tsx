"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { AccusationModal } from "./AccusationModal";
import { DeductionBoard, toggleHypothesisLink } from "./DeductionBoard";
import { DirectorInspectorDrawer } from "./DirectorInspectorDrawer";
import { EvidenceLedger } from "./EvidenceLedger";
import { InlinePuzzleCard } from "./InlinePuzzleCard";
import { PlayscriptHistoryDrawer } from "./PlayscriptHistoryDrawer";
import { StageViewport } from "./StageViewport";
import { VerdictPlaybill } from "./VerdictPlaybill";
import type { PublicCaseView, SessionLedger, StageBeat } from "../lib/schema";
import type { TurnTelemetry } from "../lib/director-telemetry";
import { createStageAudio, type StageAudio } from "../lib/stage-audio";
import {
  createReplaySession,
  saveSession,
  type HypothesisLink,
  type StoredSession,
} from "../lib/storage";
import type { AccusationInput } from "../lib/stepfun-prompts";

type PublicClue = PublicCaseView["clues"][number];

interface TurnResponse {
  ok: boolean;
  beat: StageBeat;
  nextLedger: SessionLedger;
  clues: PublicClue[];
  meta: {
    engine: "mock" | "step5";
    model: string;
    repaired: boolean;
    latencyMs: number;
    violations: string[];
    usage: { promptTokens: number; completionTokens: number; totalTokens: number };
  };
}

interface PuzzleResponse {
  ok: boolean;
  solved: boolean;
  unlockedClue?: PublicClue;
  message: string;
}

interface AccusationResponse {
  ok: boolean;
  verdict: NonNullable<SessionLedger["verdict"]>;
}

function mergeClues(current: PublicClue[], incoming: PublicClue[]): PublicClue[] {
  return [...new Map([...current, ...incoming].map((clue) => [clue.id, clue])).values()];
}

async function responseError(response: Response): Promise<Error & { retryable?: boolean }> {
  const payload = (await response.json().catch(() => ({}))) as { message?: string; retryable?: boolean };
  const error = new Error(payload.message ?? "The theater could not complete that action.") as Error & {
    retryable?: boolean;
  };
  error.retryable = payload.retryable;
  return error;
}

export function StageShell({ session }: { session: StoredSession }) {
  const router = useRouter();
  const [caseView, setCaseView] = useState(session.caseView);
  const [ledger, setLedger] = useState(session.ledger);
  const [action, setAction] = useState("");
  const [targetSuspectId, setTargetSuspectId] = useState<string | undefined>();
  const [selectedClueId, setSelectedClueId] = useState<string | undefined>();
  const [hypothesisLinks, setHypothesisLinks] = useState<HypothesisLink[]>(
    session.hypothesisLinks ?? [],
  );
  const [boardOpen, setBoardOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorRetryable, setErrorRetryable] = useState(false);
  const [sfxEnabled, setSfxEnabled] = useState(false);
  const [accusationOpen, setAccusationOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [telemetry, setTelemetry] = useState<TurnTelemetry[]>(session.directorTelemetry ?? []);
  const [runtime, setRuntime] = useState<{ engine: "mock" | "step5"; model: string }>();
  const [mobileLedgerOpen, setMobileLedgerOpen] = useState(false);
  const [linkCopyMessage, setLinkCopyMessage] = useState<string | null>(null);
  const [flash, setFlash] = useState<StageBeat["contradictionVerified"] | null>(null);
  const [seenClueIds, setSeenClueIds] = useState<string[]>(session.ledger.unlockedClueIds);
  const audioRef = useRef<StageAudio | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const actionInputRef = useRef<HTMLTextAreaElement>(null);

  const currentBeat = ledger.history.at(-1)?.beat ?? caseView.openingScene;
  const selectedClue = caseView.clues.find((clue) => clue.id === selectedClueId);
  const unreadCount = caseView.clues.filter((clue) => !seenClueIds.includes(clue.id)).length;

  useEffect(() => {
    return () => {
      audioRef.current?.dispose();
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("health"))))
      .then((data: { mode: "live" | "mock"; model: string; configured: boolean }) => {
        if (!active) return;
        setRuntime({
          engine: data.mode === "mock" || !data.configured ? "mock" : "step5",
          model: data.model,
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setCaseView(session.caseView);
    setLedger(session.ledger);
    setHypothesisLinks(session.hypothesisLinks ?? []);
    setSeenClueIds(session.ledger.unlockedClueIds);
    setAction("");
    setTargetSuspectId(undefined);
    setSelectedClueId(undefined);
    setBoardOpen(false);
    setHistoryOpen(false);
    setInspectorOpen(false);
    setTelemetry(session.directorTelemetry ?? []);
    setAccusationOpen(false);
    setMobileLedgerOpen(false);
    setLinkCopyMessage(null);
    setFlash(null);
    setError(null);
  }, [
    session.sessionId,
    session.caseView,
    session.ledger,
    session.hypothesisLinks,
    session.directorTelemetry,
  ]);

  function persist(
    nextLedger: SessionLedger,
    nextCaseView = caseView,
    nextHypothesisLinks = hypothesisLinks,
    nextTelemetry = telemetry,
  ) {
    saveSession({
      version: 1,
      sessionId: session.sessionId,
      caseView: nextCaseView,
      ...(session.caseToken ? { caseToken: session.caseToken } : {}),
      ledger: nextLedger,
      hypothesisLinks: nextHypothesisLinks,
      directorTelemetry: nextTelemetry,
      updatedAt: Date.now(),
    });
  }

  function ensureAudio(): StageAudio | null {
    if (!sfxEnabled) return null;
    const audio = audioRef.current ?? createStageAudio();
    audioRef.current = audio;
    audio.setEnabled(true);
    return audio;
  }

  function toggleSfx() {
    const next = !sfxEnabled;
    setSfxEnabled(next);
    const audio = audioRef.current ?? createStageAudio();
    audioRef.current = audio;
    audio.setEnabled(next);
    if (next) audio.playClueSlip();
  }

  function showContradiction(contradiction: NonNullable<StageBeat["contradictionVerified"]>) {
    setFlash(contradiction);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setFlash(null), 4500);
    ensureAudio()?.playContradictionStinger();
  }

  function dismissContradiction() {
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    setFlash(null);
  }

  async function submitAction() {
    if (loading || ledger.verdict) return;
    const cleaned = action.trim();
    if (!cleaned) {
      setError("Enter a question, instruction, or confrontation.");
      setErrorRetryable(false);
      return;
    }

    dismissContradiction();
    setLoading(true);
    setError(null);
    setErrorRetryable(false);
    const previousClueCount = caseView.clues.length;
    try {
      const response = await fetch("/api/director/turn", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          caseId: caseView.id,
          ...(session.caseToken ? { caseToken: session.caseToken } : {}),
          ledger,
          action: cleaned,
          targetSuspectId,
          presentedClueId: selectedClueId,
        }),
      });
      if (!response.ok) throw await responseError(response);
      const data = (await response.json()) as TurnResponse;
      const nextCaseView = { ...caseView, clues: mergeClues(caseView.clues, data.clues) };
      const nextTelemetry: TurnTelemetry[] = [
        ...telemetry,
        {
          turn: data.nextLedger.turn,
          engine: data.meta.engine,
          model: data.meta.model,
          repaired: data.meta.repaired,
          latencyMs: data.meta.latencyMs,
          violations: data.meta.violations,
          usage: data.meta.usage,
        },
      ];
      setCaseView(nextCaseView);
      setLedger(data.nextLedger);
      setTelemetry(nextTelemetry);
      persist(data.nextLedger, nextCaseView, hypothesisLinks, nextTelemetry);
      if (data.beat.contradictionVerified) {
        showContradiction(data.beat.contradictionVerified);
      } else if (data.clues.length > previousClueCount) {
        ensureAudio()?.playClueSlip();
      }
      setAction("");
      setTargetSuspectId(undefined);
      setSelectedClueId(undefined);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The director did not answer. Try again.");
      setErrorRetryable(Boolean((caught as Error & { retryable?: boolean }).retryable));
    } finally {
      setLoading(false);
    }
  }

  function handleActionKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submitAction();
    }
  }

  function chooseChoice(choice: StageBeat["choices"][number]) {
    setAction(choice.label);
    setTargetSuspectId(choice.targetSuspectId);
    if (choice.suggestedClueId) setSelectedClueId(choice.suggestedClueId);
    actionInputRef.current?.focus();
  }

  function handleToggleLink(suspectId: string, clueId: string) {
    const nextLinks = toggleHypothesisLink(hypothesisLinks, suspectId, clueId);
    setHypothesisLinks(nextLinks);
    persist(ledger, caseView, nextLinks);
    ensureAudio()?.playClueSlip();
  }

  function handleConfront(suspectId: string, clueId: string) {
    const suspect = caseView.suspects.find((candidate) => candidate.id === suspectId);
    const clue = caseView.clues.find((candidate) => candidate.id === clueId);
    if (!suspect || !clue) return;
    setTargetSuspectId(suspectId);
    setSelectedClueId(clueId);
    setAction(`Confront ${suspect.name} with ${clue.title}.`);
    setBoardOpen(false);
    window.setTimeout(() => actionInputRef.current?.focus(), 0);
  }

  async function solvePuzzle(attempt: string): Promise<{ solved: boolean; message: string }> {
    const response = await fetch("/api/puzzle/solve", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        caseId: caseView.id,
        ...(session.caseToken ? { caseToken: session.caseToken } : {}),
        ledger,
        attempt,
      }),
    });
    if (!response.ok) throw await responseError(response);
    const data = (await response.json()) as PuzzleResponse;
    if (data.solved) {
      const unlockedClueIds = [
        ...new Set([...ledger.unlockedClueIds, ...(data.unlockedClue ? [data.unlockedClue.id] : [])]),
      ];
      const nextLedger = { ...ledger, puzzleSolved: true, unlockedClueIds };
      const nextCaseView = {
        ...caseView,
        clues: data.unlockedClue ? mergeClues(caseView.clues, [data.unlockedClue]) : caseView.clues,
      };
      setLedger(nextLedger);
      setCaseView(nextCaseView);
      persist(nextLedger, nextCaseView);
      ensureAudio()?.playPuzzleUnlock();
    }
    return { solved: data.solved, message: data.message };
  }

  async function submitAccusation(accusation: AccusationInput) {
    const response = await fetch("/api/director/accuse", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        caseId: caseView.id,
        ...(session.caseToken ? { caseToken: session.caseToken } : {}),
        ledger,
        ...accusation,
      }),
    });
    if (!response.ok) throw await responseError(response);
    const data = (await response.json()) as AccusationResponse;
    const nextLedger = { ...ledger, verdict: data.verdict };
    setLedger(nextLedger);
    persist(nextLedger);
    setAccusationOpen(false);
    ensureAudio()?.playVerdictCurtain(data.verdict.outcome === "solved");
  }

  function replay() {
    const fresh = createReplaySession(caseView, session.caseToken);
    if (saveSession(fresh)) router.push(`/play/${fresh.sessionId}`);
  }

  async function copyEpisodeLink() {
    if (!session.caseToken) return;
    try {
      const link = `${window.location.origin}/play/shared#token=${encodeURIComponent(session.caseToken)}`;
      await navigator.clipboard.writeText(link);
      setLinkCopyMessage("Episode link copied.");
    } catch {
      setLinkCopyMessage("Clipboard access is unavailable in this browser.");
    }
  }

  function openMobileLedger() {
    setSeenClueIds(ledger.unlockedClueIds);
    setMobileLedgerOpen(true);
  }

  return (
    <div className="min-h-screen bg-stage-ink text-stage-chalk lg:h-screen lg:overflow-hidden">
      <header className="border-b border-stage-line bg-stage-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => router.push("/")}
              className="border border-stage-line px-2.5 py-1.5 text-sm text-muted-chalk hover:text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
            >
              Playbill
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-serif text-xl sm:text-2xl">{caseView.title}</h1>
              <p className="font-mono text-[11px] text-muted-chalk">
                Turn {String(ledger.turn).padStart(2, "0")} / {caseView.maxTurns}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {session.caseToken && (
              <button
                type="button"
                onClick={() => void copyEpisodeLink()}
                className="border border-amber-spot px-3 py-1.5 text-sm text-amber-spot hover:bg-amber-spot/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
              >
                Copy Episode Link
              </button>
            )}
            {linkCopyMessage && (
              <span role="status" className="font-mono text-[11px] text-muted-chalk">
                {linkCopyMessage}
              </span>
            )}
            <button
              type="button"
              onClick={() => setBoardOpen(true)}
              className="border border-stage-line px-3 py-1.5 text-sm text-muted-chalk hover:text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
            >
              Board
            </button>
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="border border-stage-line px-3 py-1.5 text-sm text-muted-chalk hover:text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
            >
              Script
            </button>
            <button
              type="button"
              onClick={() => setInspectorOpen(true)}
              className="border border-stage-line px-3 py-1.5 text-sm text-muted-chalk hover:text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
            >
              Inspector
            </button>
            <button
              type="button"
              onClick={() => setAccusationOpen(true)}
              disabled={Boolean(ledger.verdict)}
              className="border border-crimson-seal px-3 py-1.5 text-sm text-stage-chalk hover:bg-crimson-seal/15 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson-seal"
            >
              Accuse
            </button>
            <button
              type="button"
              onClick={toggleSfx}
              aria-pressed={sfxEnabled}
              className="border border-stage-line px-3 py-1.5 text-sm text-muted-chalk hover:text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
            >
              Sfx {sfxEnabled ? "on" : "off"}
            </button>
          </div>
        </div>
      </header>

      <main className="grid lg:h-[calc(100dvh-74px)] lg:grid-cols-[minmax(0,62fr)_minmax(0,38fr)]">
        <section className="flex min-h-0 min-w-0 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          <StageViewport
            beat={currentBeat}
            suspects={caseView.suspects}
            composure={ledger.suspectComposure}
            theme={caseView.theme}
            contradictionFlash={flash}
            onDismissContradiction={dismissContradiction}
            targetSuspectId={targetSuspectId}
            onSelectSuspect={(suspectId) => {
              setTargetSuspectId(suspectId);
              actionInputRef.current?.focus();
            }}
          />

          {currentBeat.puzzleTriggered && !ledger.puzzleSolved && (
            <div className="mt-5">
              <InlinePuzzleCard puzzle={caseView.puzzle} onSolve={solvePuzzle} />
            </div>
          )}

          {currentBeat.choices.length > 0 && (
            <div className="mt-6">
              <h2 className="text-sm font-semibold text-stage-chalk">Next moves</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {currentBeat.choices.map((choice) => (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => chooseChoice(choice)}
                    className="border border-stage-line bg-stage-surface px-4 py-3 text-left text-sm text-stage-chalk hover:border-amber-spot focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
                  >
                    {choice.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="mt-5 border border-crimson-seal bg-crimson-seal/10 p-4">
              <p className="text-sm text-stage-chalk">{error}</p>
              {errorRetryable && (
                <button
                  type="button"
                  onClick={() => void submitAction()}
                  className="mt-3 border border-crimson-seal px-3 py-1.5 text-sm text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson-seal"
                >
                  Try again
                </button>
              )}
            </div>
          )}

          </div>
          <form
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              void submitAction();
            }}
            className="shrink-0 border-t border-stage-line bg-stage-surface p-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="target-suspect" className="text-sm text-muted-chalk">
                Address
              </label>
              <select
                id="target-suspect"
                value={targetSuspectId ?? ""}
                onChange={(event) => setTargetSuspectId(event.target.value || undefined)}
                className="border border-stage-line bg-stage-surface px-3 py-2 text-sm text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
              >
                <option value="">The room</option>
                {caseView.suspects.map((suspect) => (
                  <option key={suspect.id} value={suspect.id}>
                    {suspect.name}
                  </option>
                ))}
              </select>
              {selectedClue && (
                <button
                  type="button"
                  onClick={() => setSelectedClueId(undefined)}
                  className="border border-amber-spot bg-amber-spot/10 px-3 py-2 text-sm text-amber-spot focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
                >
                  Presenting: {selectedClue.title} ×
                </button>
              )}
            </div>
            <textarea
              ref={actionInputRef}
              value={action}
              onChange={(event) => setAction(event.target.value)}
              onKeyDown={handleActionKeyDown}
              maxLength={500}
              rows={2}
              placeholder="Ask a suspect or confront the evidence..."
              className="mt-3 w-full resize-y border border-stage-line bg-stage-surface px-4 py-3 text-base text-stage-chalk placeholder:text-muted-chalk/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
            />
            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="font-mono text-[11px] text-muted-chalk">{action.length}/500</span>
              <button
                type="submit"
                disabled={loading || Boolean(ledger.verdict)}
                className="bg-amber-spot px-5 py-2.5 text-sm font-medium text-stage-ink disabled:cursor-wait disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-chalk"
              >
                {loading ? "Directing..." : "Act"}
              </button>
            </div>
          </form>
        </section>

        <aside className="hidden min-h-0 border-l border-stage-line lg:block">
          <EvidenceLedger
            caseView={caseView}
            ledger={ledger}
            selectedClueId={selectedClueId}
            onSelectClue={setSelectedClueId}
          />
        </aside>
      </main>

      <button
        type="button"
        onClick={openMobileLedger}
        className="fixed bottom-24 right-4 z-30 border border-amber-spot bg-stage-surface px-4 py-3 text-sm text-stage-chalk shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot lg:hidden"
      >
        Evidence · {caseView.clues.length}
        {unreadCount > 0 ? ` · ${unreadCount} new` : ""}
      </button>

      {mobileLedgerOpen && (
        <div className="fixed inset-0 z-40 flex items-end bg-stage-ink/80 lg:hidden" role="presentation" onClick={() => setMobileLedgerOpen(false)}>
          <div
            className="h-[78dvh] w-full border-t border-stage-line bg-stage-ink"
            role="dialog"
            aria-modal="true"
            aria-label="Evidence ledger"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stage-line px-4 py-2">
              <span className="text-sm text-muted-chalk">Swipe through the case file</span>
              <button
                type="button"
                onClick={() => setMobileLedgerOpen(false)}
                className="border border-stage-line px-3 py-1 text-sm text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
              >
                Close
              </button>
            </div>
            <div className="h-[calc(78dvh-45px)]">
              <EvidenceLedger
                caseView={caseView}
                ledger={ledger}
                selectedClueId={selectedClueId}
                onSelectClue={(clueId) => {
                  setSelectedClueId(clueId);
                  setMobileLedgerOpen(false);
                }}
              />
            </div>
          </div>
        </div>
      )}

      <DeductionBoard
        open={boardOpen}
        caseView={caseView}
        ledger={ledger}
        hypothesisLinks={hypothesisLinks}
        onToggleLink={handleToggleLink}
        onConfront={handleConfront}
        onClose={() => setBoardOpen(false)}
      />

      <PlayscriptHistoryDrawer
        open={historyOpen}
        history={ledger.history}
        caseTitle={caseView.title}
        onClose={() => setHistoryOpen(false)}
      />

      <DirectorInspectorDrawer
        open={inspectorOpen}
        telemetry={telemetry}
        currentBeat={currentBeat}
        verdict={ledger.verdict}
        runtime={runtime}
        onClose={() => setInspectorOpen(false)}
      />

      <AccusationModal
        open={accusationOpen}
        caseView={caseView}
        onClose={() => setAccusationOpen(false)}
        onSubmit={submitAccusation}
      />

      {ledger.verdict && (
        <VerdictPlaybill
          verdict={ledger.verdict}
          caseView={caseView}
          turnCount={ledger.turn}
          onReplay={replay}
          onHome={() => router.push("/")}
        />
      )}
    </div>
  );
}
