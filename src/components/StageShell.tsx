"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { AccusationModal } from "./AccusationModal";
import { DeductionBoard, toggleHypothesisLink } from "./DeductionBoard";
import { DirectorInspectorDrawer } from "./DirectorInspectorDrawer";
import { EvidenceLedger } from "./EvidenceLedger";
import { InlinePuzzleCard } from "./InlinePuzzleCard";
import { PlayscriptHistoryDrawer } from "./PlayscriptHistoryDrawer";
import { StageCurtainLoader } from "./StageCurtainLoader";
import { StageViewport } from "./StageViewport";
import { SuspectDossierModal } from "./SuspectDossierModal";
import { VerdictPlaybill } from "./VerdictPlaybill";
import type { PublicCaseView, SessionLedger, StageBeat } from "../lib/schema";
import {
  buildDirectorTurnLogEntry,
  type DirectorTurnTelemetryEntry,
  type TurnTelemetry,
} from "../lib/director-telemetry";
import { getActProgression, type DramaticAct } from "../lib/act-progression";
import { getLatestComposureDeltas } from "../lib/composure-history";
import { createStageAudio, type StageAudio } from "../lib/stage-audio";
import {
  commitSessionAtomic,
  loadSessionAsync,
  subscribeSessionEvents,
} from "../lib/session-idb";
import {
  createReplaySession,
  createStoredSession,
  reconcileStoredSession,
  sessionKey,
  type HypothesisLink,
  type SaveSessionResult,
  type StoredSession,
} from "../lib/storage";
import type { AccusationInput } from "../lib/stepfun-prompts";
import type { InterrogationStance } from "../lib/api-schemas";
import {
  getStagehandHint,
  isPuzzleAvailable,
  shouldIlluminateWhisper,
  type StagehandHint,
} from "../lib/stagehand-hint";
import { useModalFocus } from "../lib/use-modal-focus";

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
    usage: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
      cachedTokens?: number;
      reasoningTokens?: number;
    };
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

export function buildStatementChallengePrompt(statement: SessionLedger["statements"][number]): string {
  const prefix = `On Turn ${String(statement.turn).padStart(2, "0")} you stated: "`;
  const suffix = `" — reconcile that with the evidence.`;
  const maxQuoteLength = Math.max(0, 500 - prefix.length - suffix.length);
  let quote = statement.quote;
  if (quote.length > maxQuoteLength) {
    let trimmed = "";
    const budget = Math.max(0, maxQuoteLength - 1);
    for (const ch of Array.from(quote)) {
      if (trimmed.length + ch.length > budget) break;
      trimmed += ch;
    }
    quote = `${trimmed.trimEnd()}…`;
  }
  return `${prefix}${quote}${suffix}`;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tagName = target.tagName.toLowerCase();
  return tagName === "input" || tagName === "textarea" || tagName === "select" || target.isContentEditable;
}

const STANCE_OPTIONS: ReadonlyArray<{
  value: InterrogationStance;
  label: string;
  hint: string;
}> = [
  { value: "measured", label: "Measured", hint: "Procedural neutral questioning" },
  { value: "press", label: "Press", hint: "High-pressure cross-examination" },
  { value: "empathetic", label: "Gentle", hint: "Lower tension to draw admissions" },
];

const SHORTCUT_LEGEND = [
  ["B", "Deduction board"],
  ["H", "Playscript history"],
  ["I", "Director Inspector"],
  ["M", "Toggle SFX"],
  ["1 / 2 / 3", "Select next move"],
  ["?", "Shortcut legend"],
  ["Esc", "Close open panel"],
] as const;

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
  const [stance, setStance] = useState<InterrogationStance>("measured");
  const [targetSuspectId, setTargetSuspectId] = useState<string | undefined>();
  const [selectedClueId, setSelectedClueId] = useState<string | undefined>();
  const [cluePickCue, setCluePickCue] = useState(false);
  const [hypothesisLinks, setHypothesisLinks] = useState<HypothesisLink[]>(
    session.hypothesisLinks ?? [],
  );
  const [boardOpen, setBoardOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorRetryable, setErrorRetryable] = useState(false);
  const [saveWarning, setSaveWarning] = useState<string | null>(null);
  const [replayError, setReplayError] = useState<string | null>(null);
  const [saveCopyError, setSaveCopyError] = useState<string | null>(null);
  const [sessionRemoved, setSessionRemoved] = useState(false);
  const [crossTabNotice, setCrossTabNotice] = useState<string | null>(null);
  const [manualShareUrl, setManualShareUrl] = useState<string | null>(null);
  const [sfxEnabled, setSfxEnabled] = useState(false);
  const [accusationOpen, setAccusationOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [dossierSuspectId, setDossierSuspectId] = useState<string>();
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [whisper, setWhisper] = useState<StagehandHint | null>(null);
  const [telemetry, setTelemetry] = useState<TurnTelemetry[]>(session.directorTelemetry ?? []);
  const [turnLog, setTurnLog] = useState<DirectorTurnTelemetryEntry[]>(session.turnLog ?? []);
  const [runtime, setRuntime] = useState<{ engine: "mock" | "step5"; model: string }>();
  const [engineUnavailable, setEngineUnavailable] = useState(false);
  const [mobileLedgerOpen, setMobileLedgerOpen] = useState(false);
  const [linkCopyMessage, setLinkCopyMessage] = useState<string | null>(null);
  const [flash, setFlash] = useState<StageBeat["contradictionVerified"] | null>(null);
  const [seenClueIds, setSeenClueIds] = useState<string[]>(session.ledger.unlockedClueIds);
  const audioRef = useRef<StageAudio | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const actionInputRef = useRef<HTMLTextAreaElement>(null);
  const mobileLedgerRef = useRef<HTMLDivElement>(null);
  const pendingMutationRef = useRef(false);
  const operationSeqRef = useRef(0);
  const sessionIdRef = useRef(session.sessionId);
  const caseViewRef = useRef(caseView);
  const ledgerRef = useRef(ledger);
  const hypothesisLinksRef = useRef(hypothesisLinks);
  const telemetryRef = useRef(telemetry);
  const turnLogRef = useRef(turnLog);
  const revisionRef = useRef(session.revision ?? 0);
  const localHypothesisCommitsRef = useRef(0);
  const updatedAtRef = useRef(session.updatedAt);
  const mountedRef = useRef(true);
  const activeAbortRef = useRef<AbortController | null>(null);
  const pendingSnapshotRef = useRef<{
    sessionId: string;
    expectedRevision: number;
    snapshot: StoredSession;
  } | null>(null);

  caseViewRef.current = caseView;
  ledgerRef.current = ledger;
  sessionIdRef.current = session.sessionId;
  hypothesisLinksRef.current = hypothesisLinks;
  telemetryRef.current = telemetry;
  turnLogRef.current = turnLog;

  const busy = loading || mutating;
  const turnLimitReached = ledger.turn >= caseView.maxTurns;
  const puzzleVisible = isPuzzleAvailable(caseView, ledger);
  const hasOpenOverlay =
    Boolean(ledger.verdict) ||
    boardOpen ||
    historyOpen ||
    Boolean(dossierSuspectId) ||
    inspectorOpen ||
    accusationOpen ||
    mobileLedgerOpen ||
    shortcutsOpen;

  const currentBeat = ledger.history.at(-1)?.beat ?? caseView.openingScene;
  const latestComposureDeltas = getLatestComposureDeltas(caseView, ledger);
  const selectedClue = caseView.clues.find((clue) => clue.id === selectedClueId);
  const unreadCount = caseView.clues.filter((clue) => !seenClueIds.includes(clue.id)).length;
  const stagehandHint = getStagehandHint(caseView, ledger);
  const whisperIlluminated = shouldIlluminateWhisper(ledger);
  const act = getActProgression({
    turn: ledger.turn,
    maxTurns: caseView.maxTurns,
    unlockedClueCount: ledger.unlockedClueIds.length,
    puzzleSolved: ledger.puzzleSolved,
    contradictionCount: ledger.verifiedContradictionIds.length,
  });
  const acts: DramaticAct[] = ["Act I", "Act II", "Climax"];

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      activeAbortRef.current?.abort();
      activeAbortRef.current = null;
      audioRef.current?.dispose();
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  useEffect(() => {
    audioRef.current?.setAmbientTheme(caseView.theme);
  }, [caseView.theme]);

  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("health"))))
      .then((data: { mode: "live" | "mock"; model: string; configured: boolean }) => {
        if (!active) return;
        const unavailable = data.mode === "live" && !data.configured;
        setEngineUnavailable(unavailable);
        setRuntime({
          engine: data.mode === "mock" ? "mock" : "step5",
          model: data.model,
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useModalFocus(mobileLedgerOpen, mobileLedgerRef, () => setMobileLedgerOpen(false));

  useEffect(() => {
    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
    setCaseView(session.caseView);
    setLedger(session.ledger);
    setHypothesisLinks(session.hypothesisLinks ?? []);
    hypothesisLinksRef.current = session.hypothesisLinks ?? [];
    setSeenClueIds(session.ledger.unlockedClueIds);
    setAction("");
    setStance("measured");
    setTargetSuspectId(undefined);
    setSelectedClueId(undefined);
    setCluePickCue(false);
    setBoardOpen(false);
    setHistoryOpen(false);
    setDossierSuspectId(undefined);
    setInspectorOpen(false);
    setShortcutsOpen(false);
    setWhisper(null);
    setTelemetry(session.directorTelemetry ?? []);
    setTurnLog(session.turnLog ?? []);
    setAccusationOpen(false);
    setMobileLedgerOpen(false);
    setLinkCopyMessage(null);
    setManualShareUrl(null);
    setFlash(null);
    setError(null);
    setSaveWarning(null);
    setReplayError(null);
    setSaveCopyError(null);
    setSessionRemoved(false);
    setCrossTabNotice(null);
    revisionRef.current = session.revision ?? 0;
    localHypothesisCommitsRef.current = 0;
    updatedAtRef.current = session.updatedAt;
    pendingSnapshotRef.current = null;
    pendingMutationRef.current = false;
    setMutating(false);
    operationSeqRef.current += 1;
  }, [
    session.sessionId,
    session.caseView,
    session.ledger,
    session.hypothesisLinks,
    session.directorTelemetry,
    session.turnLog,
    session.revision,
    session.updatedAt,
  ]);

  function applyReconciledSession(incoming: StoredSession, notice: string) {
    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
    operationSeqRef.current += 1;
    pendingMutationRef.current = false;
    pendingSnapshotRef.current = null;
    localHypothesisCommitsRef.current = 0;
    caseViewRef.current = incoming.caseView;
    ledgerRef.current = incoming.ledger;
    hypothesisLinksRef.current = incoming.hypothesisLinks ?? [];
    telemetryRef.current = incoming.directorTelemetry ?? [];
    turnLogRef.current = incoming.turnLog ?? [];
    revisionRef.current = incoming.revision ?? 0;
    updatedAtRef.current = incoming.updatedAt;
    setCaseView(incoming.caseView);
    setLedger(incoming.ledger);
    setHypothesisLinks(incoming.hypothesisLinks ?? []);
    setTelemetry(incoming.directorTelemetry ?? []);
    setTurnLog(incoming.turnLog ?? []);
    setMutating(false);
    setLoading(false);
    setSaveWarning(null);
    setReplayError(null);
    setSaveCopyError(null);
    setSessionRemoved(false);
    if (incoming.ledger.verdict) {
      closeOverlays();
    }
    setCrossTabNotice(notice);
  }

  function handleExternalRemoval() {
    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
    operationSeqRef.current += 1;
    pendingMutationRef.current = false;
    pendingSnapshotRef.current = null;
    setMutating(false);
    setLoading(false);
    setSaveWarning(null);
    setSaveCopyError(null);
    setSessionRemoved(true);
    setCrossTabNotice(null);
  }

  useEffect(() => {
    let active = true;
    const key = sessionKey(session.sessionId);

    async function syncFromStore(kind: "updated" | "deleted") {
      const latest = await loadSessionAsync(session.sessionId);
      if (!active) return;
      if (latest === null) {
        if (kind === "deleted") {
          handleExternalRemoval();
        }
        return;
      }
      const currentSnapshot: StoredSession = {
        version: 1,
        sessionId: session.sessionId,
        revision: revisionRef.current,
        caseView: caseViewRef.current,
        ...(session.caseToken ? { caseToken: session.caseToken } : {}),
        ledger: ledgerRef.current,
        hypothesisLinks: hypothesisLinksRef.current,
        directorTelemetry: telemetryRef.current,
        turnLog: turnLogRef.current,
        updatedAt: updatedAtRef.current,
      };
      const reconciled = reconcileStoredSession(currentSnapshot, latest);
      if (reconciled) {
        applyReconciledSession(
          reconciled,
          reconciled.ledger.verdict
            ? "Synced sealed verdict from another tab."
            : "Synced newer stage progress from another tab.",
        );
      }
    }

    const unsubscribe = subscribeSessionEvents((event) => {
      if (event.sessionId !== session.sessionId) return;
      void syncFromStore(event.type);
    });

    function handleStorage(event: StorageEvent) {
      if (event.key !== key) return;
      void syncFromStore(event.newValue === null ? "deleted" : "updated");
    }

    window.addEventListener("storage", handleStorage);
    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener("storage", handleStorage);
    };
  }, [session.sessionId, session.caseToken]);

  async function commitSnapshot(
    snapshot: StoredSession,
    expectedRevision: number,
  ): Promise<SaveSessionResult> {
    const result = await commitSessionAtomic(snapshot, {
      mode: "update",
      expectedRevision,
    });
    if (result.ok) {
      revisionRef.current = result.revision;
      updatedAtRef.current = snapshot.updatedAt;
      pendingSnapshotRef.current = null;
      if (mountedRef.current) {
        setSaveWarning(null);
        setReplayError(null);
      }
      return result;
    }
    if (result.reason === "deleted") {
      if (mountedRef.current) handleExternalRemoval();
      return result;
    }
    if (result.reason === "conflict" || result.reason === "stale") {
      const authoritative = result.current ?? (await loadSessionAsync(session.sessionId));
      if (authoritative && mountedRef.current) {
        applyReconciledSession(
          authoritative,
          authoritative.ledger.verdict
            ? "Another tab sealed the verdict first. Synced the authoritative verdict."
            : "Another tab updated this session first. Synced the latest stage state — your draft remains intact.",
        );
      }
      return result;
    }
    // Quota or storage unavailable: retain in-memory pending snapshot strictly scoped to this sessionId.
    pendingSnapshotRef.current = {
      sessionId: session.sessionId,
      expectedRevision,
      snapshot,
    };
    if (mountedRef.current) {
      setSaveWarning(
        "Progress could not be saved to browser storage. Your current stage remains in memory — free storage space and retry saving.",
      );
    }
    return result;
  }

  async function retryPersist() {
    if (sessionRemoved) return;
    const pending = pendingSnapshotRef.current;
    if (!pending || pending.sessionId !== session.sessionId) return;
    const retrySnapshot: StoredSession = {
      ...pending.snapshot,
      updatedAt: Date.now(),
    };
    await commitSnapshot(retrySnapshot, pending.expectedRevision);
  }

  async function saveRemovedSessionAsCopy() {
    const copy = createStoredSession(caseViewRef.current, session.caseToken);
    const copiedSession: StoredSession = {
      ...copy,
      ledger: {
        ...ledgerRef.current,
        sessionId: copy.sessionId,
      },
      hypothesisLinks: hypothesisLinksRef.current,
      directorTelemetry: telemetryRef.current,
      turnLog: turnLogRef.current,
      updatedAt: Date.now(),
    };
    const result = await commitSessionAtomic(copiedSession, { mode: "create" });
    if (result.ok) {
      setSaveCopyError(null);
      router.push(`/play/${copiedSession.sessionId}`);
    } else {
      const message =
        "Could not save a new copy to browser storage. Free storage space and try again.";
      setSaveCopyError(message);
      setError(message);
    }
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
    if (next) audio.setAmbientTheme(caseView.theme);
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
    if (
      pendingMutationRef.current ||
      loading ||
      ledgerRef.current.verdict ||
      turnLimitReached ||
      engineUnavailable ||
      sessionRemoved
    ) {
      return;
    }
    const cleaned = action.trim();
    if (!cleaned) {
      setError("Enter a question, instruction, or confrontation.");
      setErrorRetryable(false);
      return;
    }

    const requestSessionId = session.sessionId;
    const baseRevision = revisionRef.current;
    const hypothesisCommitsAtStart = localHypothesisCommitsRef.current;
    const seq = ++operationSeqRef.current;
    const controller = new AbortController();
    activeAbortRef.current = controller;
    pendingMutationRef.current = true;
    dismissContradiction();
    setMutating(true);
    setLoading(true);
    setError(null);
    setErrorRetryable(false);
    const previousClueCount = caseViewRef.current.clues.length;
    try {
      const response = await fetch("/api/director/turn", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          caseId: caseViewRef.current.id,
          ...(session.caseToken ? { caseToken: session.caseToken } : {}),
          ledger: ledgerRef.current,
          action: cleaned,
          targetSuspectId,
          presentedClueId: selectedClueId,
          stance,
        }),
      });
      if (!response.ok) throw await responseError(response);
      const data = (await response.json()) as TurnResponse;
      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        seq !== operationSeqRef.current ||
        sessionIdRef.current !== requestSessionId ||
        Boolean(ledgerRef.current.verdict)
      ) {
        return;
      }
      const nextCaseView = {
        ...caseViewRef.current,
        clues: mergeClues(caseViewRef.current.clues, data.clues),
      };
      const telemetryEntry: TurnTelemetry = {
        turn: data.nextLedger.turn,
        engine: data.meta.engine,
        model: data.meta.model,
        repaired: data.meta.repaired,
        latencyMs: data.meta.latencyMs,
        violations: data.meta.violations,
        usage: data.meta.usage,
      };
      const nextTelemetry = [...telemetryRef.current, telemetryEntry];
      const nextTurnLog = [...turnLogRef.current, buildDirectorTurnLogEntry(telemetryEntry)];
      const expectedRevision =
        baseRevision + (localHypothesisCommitsRef.current - hypothesisCommitsAtStart);
      const snapshot: StoredSession = {
        version: 1,
        sessionId: session.sessionId,
        revision: expectedRevision,
        caseView: nextCaseView,
        ...(session.caseToken ? { caseToken: session.caseToken } : {}),
        ledger: data.nextLedger,
        hypothesisLinks: hypothesisLinksRef.current,
        directorTelemetry: nextTelemetry,
        turnLog: nextTurnLog,
        updatedAt: Date.now(),
      };
      const commit = await commitSnapshot(snapshot, expectedRevision);
      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        (!commit.ok && commit.reason !== "quota" && commit.reason !== "unavailable")
      ) {
        return;
      }
      caseViewRef.current = nextCaseView;
      ledgerRef.current = data.nextLedger;
      telemetryRef.current = nextTelemetry;
      turnLogRef.current = nextTurnLog;
      setCaseView(nextCaseView);
      setLedger(data.nextLedger);
      setTelemetry(nextTelemetry);
      setTurnLog(nextTurnLog);
      if (data.beat.contradictionVerified) {
        showContradiction(data.beat.contradictionVerified);
      } else if (data.clues.length > previousClueCount) {
        ensureAudio()?.playClueSlip();
      }
      setAction("");
      setTargetSuspectId(undefined);
      setSelectedClueId(undefined);
      setCluePickCue(false);
    } catch (caught) {
      if (
        mountedRef.current &&
        !controller.signal.aborted &&
        seq === operationSeqRef.current &&
        sessionIdRef.current === requestSessionId
      ) {
        setError(caught instanceof Error ? caught.message : "The director did not answer. Try again.");
        setErrorRetryable(Boolean((caught as Error & { retryable?: boolean }).retryable));
      }
    } finally {
      if (activeAbortRef.current === controller) {
        activeAbortRef.current = null;
      }
      if (seq === operationSeqRef.current) {
        pendingMutationRef.current = false;
        if (mountedRef.current) {
          setMutating(false);
          setLoading(false);
        }
      }
    }
  }

  function handleActionKeyDown(event: ReactKeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submitAction();
    }
  }

  function chooseChoice(choice: StageBeat["choices"][number]) {
    setAction(choice.label);
    setTargetSuspectId(choice.targetSuspectId);
    if (choice.suggestedClueId) setSelectedClueId(choice.suggestedClueId);
    setCluePickCue(false);
    actionInputRef.current?.focus();
  }

  function closeOverlays() {
    setBoardOpen(false);
    setHistoryOpen(false);
    setDossierSuspectId(undefined);
    setInspectorOpen(false);
    setAccusationOpen(false);
    setMobileLedgerOpen(false);
    setShortcutsOpen(false);
    setWhisper(null);
  }

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === 229 ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.repeat
      ) {
        return;
      }
      if (isTypingTarget(event.target)) return;

      if (event.key === "Escape") {
        event.preventDefault();
        closeOverlays();
        return;
      }
      if (hasOpenOverlay) return;
      if (event.key === "?") {
        event.preventDefault();
        setShortcutsOpen((open) => !open);
        return;
      }
      if (ledger.verdict) return;

      const key = event.key.toLowerCase();
      if (key === "b") {
        event.preventDefault();
        setBoardOpen((open) => !open);
      } else if (key === "h") {
        event.preventDefault();
        setHistoryOpen((open) => !open);
      } else if (key === "i") {
        event.preventDefault();
        setInspectorOpen((open) => !open);
      } else if (key === "m") {
        event.preventDefault();
        toggleSfx();
      } else if (["1", "2", "3"].includes(event.key)) {
        const choice = currentBeat.choices[Number(event.key) - 1];
        if (choice) {
          event.preventDefault();
          chooseChoice(choice);
        }
      }
    }

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [currentBeat, ledger.verdict, sfxEnabled, hasOpenOverlay]);

  async function handleToggleLink(suspectId: string, clueId: string) {
    if (sessionRemoved) return;
    const expectedRevision = revisionRef.current;
    const nextLinks = toggleHypothesisLink(hypothesisLinksRef.current, suspectId, clueId);
    const snapshot: StoredSession = {
      version: 1,
      sessionId: session.sessionId,
      revision: expectedRevision,
      caseView: caseViewRef.current,
      ...(session.caseToken ? { caseToken: session.caseToken } : {}),
      ledger: ledgerRef.current,
      hypothesisLinks: nextLinks,
      directorTelemetry: telemetryRef.current,
      turnLog: turnLogRef.current,
      updatedAt: Date.now(),
    };
    const commit = await commitSnapshot(snapshot, expectedRevision);
    if (commit.ok) {
      localHypothesisCommitsRef.current += 1;
      hypothesisLinksRef.current = nextLinks;
      setHypothesisLinks(nextLinks);
      ensureAudio()?.playClueSlip();
    } else if (commit.reason === "quota" || commit.reason === "unavailable") {
      hypothesisLinksRef.current = nextLinks;
      setHypothesisLinks(nextLinks);
      ensureAudio()?.playClueSlip();
    }
  }

  function handleSelectClue(clueId: string) {
    setSelectedClueId(clueId);
    setCluePickCue(false);
    if (mobileLedgerOpen) window.setTimeout(() => actionInputRef.current?.focus(), 0);
  }

  function handleChallengeStatement(statement: SessionLedger["statements"][number]) {
    setTargetSuspectId(statement.suspectId);
    setSelectedClueId(undefined);
    setAction(buildStatementChallengePrompt(statement));
    setCluePickCue(true);
    setMobileLedgerOpen(false);
    window.setTimeout(() => actionInputRef.current?.focus(), 0);
  }

  function handleConfront(suspectId: string, clueId: string) {
    const suspect = caseView.suspects.find((candidate) => candidate.id === suspectId);
    const clue = caseView.clues.find((candidate) => candidate.id === clueId);
    if (!suspect || !clue) return;
    setTargetSuspectId(suspectId);
    setSelectedClueId(clueId);
    setAction(`Confront ${suspect.name} with ${clue.title}.`);
    setCluePickCue(false);
    setBoardOpen(false);
    setMobileLedgerOpen(false);
    window.setTimeout(() => actionInputRef.current?.focus(), 0);
  }

  async function solvePuzzle(attempt: string): Promise<{ solved: boolean; message: string }> {
    if (pendingMutationRef.current || ledgerRef.current.verdict || sessionRemoved) {
      return { solved: false, message: "Wait for the current action to finish." };
    }
    const requestSessionId = session.sessionId;
    const baseRevision = revisionRef.current;
    const hypothesisCommitsAtStart = localHypothesisCommitsRef.current;
    const seq = ++operationSeqRef.current;
    const controller = new AbortController();
    activeAbortRef.current = controller;
    pendingMutationRef.current = true;
    setMutating(true);
    try {
      const response = await fetch("/api/puzzle/solve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          caseId: caseViewRef.current.id,
          ...(session.caseToken ? { caseToken: session.caseToken } : {}),
          ledger: ledgerRef.current,
          attempt,
        }),
      });
      if (!response.ok) throw await responseError(response);
      const data = (await response.json()) as PuzzleResponse;
      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        seq !== operationSeqRef.current ||
        sessionIdRef.current !== requestSessionId ||
        Boolean(ledgerRef.current.verdict)
      ) {
        return { solved: false, message: "The stage moved on before the mechanism answered." };
      }
      if (data.solved) {
        const baseLedger = ledgerRef.current;
        const unlockedClueIds = [
          ...new Set([...baseLedger.unlockedClueIds, ...(data.unlockedClue ? [data.unlockedClue.id] : [])]),
        ];
        const nextLedger = {
          ...baseLedger,
          puzzleSolved: true,
          puzzleSolvedTurn: baseLedger.turn,
          unlockedClueIds,
        };
        const nextCaseView = {
          ...caseViewRef.current,
          clues: data.unlockedClue
            ? mergeClues(caseViewRef.current.clues, [data.unlockedClue])
            : caseViewRef.current.clues,
        };
        const expectedRevision =
          baseRevision + (localHypothesisCommitsRef.current - hypothesisCommitsAtStart);
        const snapshot: StoredSession = {
          version: 1,
          sessionId: session.sessionId,
          revision: expectedRevision,
          caseView: nextCaseView,
          ...(session.caseToken ? { caseToken: session.caseToken } : {}),
          ledger: nextLedger,
          hypothesisLinks: hypothesisLinksRef.current,
          directorTelemetry: telemetryRef.current,
          turnLog: turnLogRef.current,
          updatedAt: Date.now(),
        };
        const commit = await commitSnapshot(snapshot, expectedRevision);
        if (!commit.ok && commit.reason !== "quota" && commit.reason !== "unavailable") {
          return {
            solved: false,
            message: "Another tab updated this session while solving. Synced latest state — retry if needed.",
          };
        }
        caseViewRef.current = nextCaseView;
        ledgerRef.current = nextLedger;
        setLedger(nextLedger);
        setCaseView(nextCaseView);
        ensureAudio()?.playPuzzleUnlock();
      }
      return { solved: data.solved, message: data.message };
    } catch (caught) {
      if (!mountedRef.current || controller.signal.aborted) {
        return { solved: false, message: "The stage moved on before the mechanism answered." };
      }
      throw caught;
    } finally {
      if (activeAbortRef.current === controller) {
        activeAbortRef.current = null;
      }
      if (seq === operationSeqRef.current) {
        pendingMutationRef.current = false;
        if (mountedRef.current) {
          setMutating(false);
        }
      }
    }
  }

  async function submitAccusation(accusation: AccusationInput) {
    if (pendingMutationRef.current || ledgerRef.current.verdict || engineUnavailable || sessionRemoved) {
      return;
    }
    const requestSessionId = session.sessionId;
    const baseRevision = revisionRef.current;
    const hypothesisCommitsAtStart = localHypothesisCommitsRef.current;
    const seq = ++operationSeqRef.current;
    const controller = new AbortController();
    activeAbortRef.current = controller;
    pendingMutationRef.current = true;
    setMutating(true);
    try {
      const response = await fetch("/api/director/accuse", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          caseId: caseViewRef.current.id,
          ...(session.caseToken ? { caseToken: session.caseToken } : {}),
          ledger: ledgerRef.current,
          ...accusation,
        }),
      });
      if (!response.ok) throw await responseError(response);
      const data = (await response.json()) as AccusationResponse;
      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        seq !== operationSeqRef.current ||
        sessionIdRef.current !== requestSessionId
      ) {
        return;
      }
      const nextLedger = { ...ledgerRef.current, verdict: data.verdict };
      const expectedRevision =
        baseRevision + (localHypothesisCommitsRef.current - hypothesisCommitsAtStart);
      const snapshot: StoredSession = {
        version: 1,
        sessionId: session.sessionId,
        revision: expectedRevision,
        caseView: caseViewRef.current,
        ...(session.caseToken ? { caseToken: session.caseToken } : {}),
        ledger: nextLedger,
        hypothesisLinks: hypothesisLinksRef.current,
        directorTelemetry: telemetryRef.current,
        turnLog: turnLogRef.current,
        updatedAt: Date.now(),
      };
      const commit = await commitSnapshot(snapshot, expectedRevision);
      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        (!commit.ok && commit.reason !== "quota" && commit.reason !== "unavailable")
      ) {
        return;
      }
      ledgerRef.current = nextLedger;
      setLedger(nextLedger);
      closeOverlays();
      ensureAudio()?.playVerdictCurtain(data.verdict.outcome === "solved");
    } catch (caught) {
      if (!mountedRef.current || controller.signal.aborted) {
        return;
      }
      throw caught;
    } finally {
      if (activeAbortRef.current === controller) {
        activeAbortRef.current = null;
      }
      if (seq === operationSeqRef.current) {
        pendingMutationRef.current = false;
        if (mountedRef.current) {
          setMutating(false);
        }
      }
    }
  }

  async function replay() {
    if (pendingMutationRef.current) return;
    // Never overwrite or discard an unsaved pending snapshot (e.g. an unsaved verdict on quota failure).
    if (pendingSnapshotRef.current && pendingSnapshotRef.current.sessionId === session.sessionId) {
      setReplayError(
        "Save your current session progress above before starting a fresh replay.",
      );
      return;
    }
    const fresh = createReplaySession(caseView, session.caseToken);
    const created = await commitSessionAtomic(fresh, { mode: "create" });
    if (created.ok) {
      setReplayError(null);
      router.push(`/play/${fresh.sessionId}`);
    } else {
      setReplayError(
        "Could not save a fresh replay session to browser storage. Free storage space and try again.",
      );
    }
  }

  async function copyEpisodeLink() {
    if (!session.caseToken) return;
    const link = `${window.location.origin}/play/shared#token=${encodeURIComponent(session.caseToken)}`;
    try {
      await navigator.clipboard.writeText(link);
      setLinkCopyMessage("Episode link copied.");
      setManualShareUrl(null);
    } catch {
      setLinkCopyMessage("Clipboard access is unavailable — copy the shareable link below.");
      setManualShareUrl(link);
    }
  }

  function openMobileLedger() {
    setSeenClueIds(ledger.unlockedClueIds);
    setMobileLedgerOpen(true);
  }

  return (
    <div className="min-h-screen bg-stage-ink text-stage-chalk lg:flex lg:h-dvh lg:flex-col lg:overflow-hidden">
      <header className="shrink-0 border-b border-stage-line bg-stage-surface">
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
              <div
                data-act-stage={act}
                aria-label={`Dramatic act: ${act}`}
                className="mt-1 flex items-center gap-2 font-mono text-[10px] text-muted-chalk"
              >
                {acts.map((item, index) => (
                  <span key={item} className="flex items-center gap-2">
                    {index > 0 && <span aria-hidden="true" className="h-px w-3 bg-stage-line" />}
                    <span className={item === act ? "text-amber-spot" : ""}>{item}</span>
                  </span>
                ))}
              </div>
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
              onClick={() => setWhisper(stagehandHint)}
              data-whisper-illuminated={whisperIlluminated}
              title="Ask the stagehand for a spoiler-free nudge"
              className={`border px-3 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot ${
                whisperIlluminated
                  ? "border-amber-spot bg-amber-spot/10 text-amber-spot shadow-[0_0_18px_rgba(229,169,59,.18)]"
                  : "border-stage-line text-muted-chalk hover:text-stage-chalk"
              }`}
            >
              Whisper
            </button>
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
              disabled={busy || Boolean(ledger.verdict) || engineUnavailable || sessionRemoved}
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
            <button
              type="button"
              onClick={() => setShortcutsOpen((open) => !open)}
              aria-label="Keyboard shortcuts"
              aria-expanded={shortcutsOpen}
              className="border border-stage-line px-3 py-1.5 text-sm text-muted-chalk hover:text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
            >
              ?
            </button>
          </div>
        </div>
      </header>

      {engineUnavailable && (
        <div role="alert" className="shrink-0 border-b border-crimson-seal/50 bg-crimson-seal/15 px-4 py-2.5 text-sm text-stage-chalk sm:px-6">
          Live Step 5 engine is not configured (`STEPFUN_API_KEY` missing). Configure the key or set `STEP_THEATER_ALLOW_MOCK=1` for Offline Demo.
        </div>
      )}

      {sessionRemoved && (
        <div
          role="alert"
          data-session-removed="true"
          className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-crimson-seal bg-crimson-seal/15 px-4 py-2.5 text-sm text-stage-chalk sm:px-6"
        >
          <span>
            This session was removed from browser storage in another tab. Writes to the deleted ID are disabled.
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void saveRemovedSessionAsCopy()}
              className="border border-amber-spot bg-amber-spot px-3 py-1 text-xs font-medium text-stage-ink hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-chalk"
            >
              Save as new copy
            </button>
            <button
              type="button"
              onClick={() => router.push("/")}
              className="border border-stage-line px-3 py-1 text-xs text-stage-chalk hover:border-amber-spot"
            >
              Return to playbill
            </button>
          </div>
        </div>
      )}

      {manualShareUrl && (
        <div
          role="status"
          data-manual-share-url="true"
          className="flex shrink-0 flex-wrap items-center gap-2 border-b border-amber-spot/40 bg-stage-surface px-4 py-2.5 text-xs text-stage-chalk sm:px-6"
        >
          <span className="font-mono text-amber-spot">Shareable episode link:</span>
          <input
            type="text"
            readOnly
            value={manualShareUrl}
            aria-label="Manual shareable episode link"
            onFocus={(event) => event.currentTarget.select()}
            onClick={(event) => event.currentTarget.select()}
            className="min-w-[14rem] flex-1 border border-stage-line bg-stage-ink px-2.5 py-1 font-mono text-[11px] text-amber-spot focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
          />
          <button
            type="button"
            onClick={() => setManualShareUrl(null)}
            className="border border-stage-line px-2.5 py-1 text-[11px] text-muted-chalk hover:text-stage-chalk"
          >
            Dismiss
          </button>
        </div>
      )}

      {saveWarning && (
        <div
          role="alert"
          data-save-warning="true"
          className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-amber-spot/50 bg-amber-spot/10 px-4 py-2.5 text-sm text-stage-chalk sm:px-6"
        >
          <span>{saveWarning}</span>
          <button
            type="button"
            onClick={() => void retryPersist()}
            className="border border-amber-spot px-3 py-1 text-xs font-medium text-amber-spot hover:bg-amber-spot/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
          >
            Retry save
          </button>
        </div>
      )}

      {crossTabNotice && !saveWarning && (
        <div
          role="status"
          data-cross-tab-sync="true"
          className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-stage-line bg-stage-surface px-4 py-2 text-xs text-amber-spot sm:px-6"
        >
          <span>{crossTabNotice}</span>
          <button
            type="button"
            onClick={() => setCrossTabNotice(null)}
            className="border border-stage-line px-2 py-0.5 text-[11px] text-muted-chalk hover:text-stage-chalk"
          >
            Dismiss
          </button>
        </div>
      )}

      {whisper && (
        <div role="status" className="flex items-start justify-between gap-4 border-b border-amber-spot/30 bg-amber-spot/5 px-4 py-3 sm:px-6">
          <div>
            <p className="font-serif text-lg text-amber-spot">{whisper.title}</p>
            <p className="mt-1 max-w-[66ch] text-sm leading-relaxed text-stage-chalk/80">{whisper.whisper}</p>
          </div>
          <button
            type="button"
            onClick={() => setWhisper(null)}
            aria-label="Dismiss stagehand whisper"
            className="shrink-0 border border-stage-line px-2.5 py-1 text-xs text-muted-chalk hover:text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
          >
            Dismiss
          </button>
        </div>
      )}

      {shortcutsOpen && (
        <div
          role="dialog"
          aria-label="Keyboard shortcuts"
          data-shortcut-legend="true"
          className="fixed right-4 top-20 z-[70] w-[min(92vw,26rem)] border border-stage-line bg-stage-surface p-5 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] text-amber-spot">Stage controls</p>
              <h2 className="mt-1 font-serif text-2xl text-stage-chalk">Keyboard shortcuts</h2>
            </div>
            <button
              type="button"
              onClick={() => setShortcutsOpen(false)}
              aria-label="Close keyboard shortcuts"
              className="border border-stage-line px-2.5 py-1 text-xs text-muted-chalk hover:text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
            >
              Close
            </button>
          </div>
          <dl className="mt-4 divide-y divide-stage-line">
            {SHORTCUT_LEGEND.map(([key, label]) => (
              <div key={key} className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-sm text-muted-chalk">{label}</dt>
                <dd className="border border-stage-line bg-stage-ink px-2 py-1 font-mono text-xs text-stage-chalk">{key}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <main className="grid lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,62fr)_minmax(0,38fr)]">
        <section className="flex min-h-0 min-w-0 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          <div className="relative">
            <StageViewport
              beat={currentBeat}
              suspects={caseView.suspects}
              composure={ledger.suspectComposure}
              latestComposureDeltas={latestComposureDeltas}
              theme={caseView.theme}
              contradictionFlash={flash}
              onDismissContradiction={dismissContradiction}
              targetSuspectId={targetSuspectId}
              onSelectSuspect={(suspectId) => {
                setTargetSuspectId(suspectId);
                actionInputRef.current?.focus();
              }}
              onOpenDossier={setDossierSuspectId}
            />
            {loading && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-stage-ink/80 p-4">
                <StageCurtainLoader mode="turn" active />
              </div>
            )}
          </div>

          {puzzleVisible && (
            <div className="mt-5">
              <InlinePuzzleCard puzzle={caseView.puzzle} disabled={busy || sessionRemoved} onSolve={solvePuzzle} />
            </div>
          )}

          {currentBeat.choices.length > 0 && (
            <div className="mt-6">
              <h2 className="text-sm font-semibold text-stage-chalk">Next moves</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {currentBeat.choices.map((choice, index) => (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => chooseChoice(choice)}
                    className="flex items-start gap-3 border border-stage-line bg-stage-surface px-4 py-3 text-left text-sm text-stage-chalk hover:border-amber-spot focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
                  >
                    <span className="mt-0.5 border border-stage-line px-1.5 py-0.5 font-mono text-[10px] text-muted-chalk">
                      {index + 1}
                    </span>
                    <span>{choice.label}</span>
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
              <div
                role="group"
                aria-label="Interrogation stance"
                data-stance-selector="true"
                className="inline-flex border border-stage-line bg-stage-ink"
              >
                {STANCE_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={stance === option.value}
                    title={option.hint}
                    onClick={() => setStance(option.value)}
                    className={`px-2.5 py-1.5 font-mono text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot ${
                      stance === option.value
                        ? "bg-amber-spot/15 text-amber-spot"
                        : "text-muted-chalk hover:text-stage-chalk"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={openMobileLedger}
                data-clue-pick-cue={cluePickCue || undefined}
                className={`border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot lg:hidden ${
                  cluePickCue
                    ? "border-amber-spot bg-amber-spot/15 text-amber-spot"
                    : "border-amber-spot bg-stage-surface text-stage-chalk hover:bg-amber-spot/10"
                }`}
              >
                Evidence · {caseView.clues.length}
                {unreadCount > 0 ? ` · ${unreadCount} new` : ""}
              </button>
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
            {cluePickCue && (
              <p role="status" className="mt-3 text-sm text-amber-spot">
                Challenge ready — pick an ivory clue from the Evidence ledger.
              </p>
            )}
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
              <span className="font-mono text-[11px] text-muted-chalk">
                {turnLimitReached && !ledger.verdict
                  ? "Turn limit reached — make your final accusation."
                  : `${action.length}/500`}
              </span>
              <button
                type="submit"
                disabled={busy || Boolean(ledger.verdict) || turnLimitReached || engineUnavailable || sessionRemoved}
                className="bg-amber-spot px-5 py-2.5 text-sm font-medium text-stage-ink disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-chalk"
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
            hypothesisLinks={hypothesisLinks}
            selectedClueId={selectedClueId}
            onSelectClue={handleSelectClue}
            onQuickConfront={handleConfront}
            onChallengeStatement={handleChallengeStatement}
            highlightClues={cluePickCue}
          />
        </aside>
      </main>

      {mobileLedgerOpen && (
        <div className="fixed inset-0 z-40 flex items-end bg-stage-ink/80 lg:hidden" role="presentation" onClick={() => setMobileLedgerOpen(false)}>
          <div
            ref={mobileLedgerRef}
            tabIndex={-1}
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
                hypothesisLinks={hypothesisLinks}
                selectedClueId={selectedClueId}
                onSelectClue={(clueId) => {
                  handleSelectClue(clueId);
                  setMobileLedgerOpen(false);
                }}
                onQuickConfront={handleConfront}
                onChallengeStatement={handleChallengeStatement}
                highlightClues={cluePickCue}
              />
            </div>
          </div>
        </div>
      )}

      <SuspectDossierModal
        open={Boolean(dossierSuspectId)}
        caseView={caseView}
        ledger={ledger}
        suspectId={dossierSuspectId}
        hypothesisLinks={hypothesisLinks}
        onAddress={(suspectId) => {
          setTargetSuspectId(suspectId);
          setDossierSuspectId(undefined);
          window.setTimeout(() => actionInputRef.current?.focus(), 0);
        }}
        onClose={() => setDossierSuspectId(undefined)}
      />

      <DeductionBoard
        open={boardOpen}
        caseView={caseView}
        ledger={ledger}
        hypothesisLinks={hypothesisLinks}
        onToggleLink={(suspectId, clueId) => {
          void handleToggleLink(suspectId, clueId);
        }}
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
        turnLog={turnLog}
        currentBeat={currentBeat}
        verdict={ledger.verdict}
        caseView={caseView}
        ledger={ledger}
        runtime={runtime}
        onClose={() => setInspectorOpen(false)}
      />

      <AccusationModal
        open={accusationOpen}
        caseView={caseView}
        ledger={ledger}
        hypothesisLinks={hypothesisLinks}
        disabled={busy || engineUnavailable || sessionRemoved}
        onClose={() => setAccusationOpen(false)}
        onSubmit={submitAccusation}
      />

      {ledger.verdict && (
        <VerdictPlaybill
          verdict={ledger.verdict}
          caseView={caseView}
          ledger={ledger}
          telemetry={telemetry}
          turnLog={turnLog}
          turnCount={ledger.turn}
          saveWarning={saveWarning}
          replayError={replayError}
          sessionRemoved={sessionRemoved}
          saveCopyError={saveCopyError}
          onSaveAsCopy={() => void saveRemovedSessionAsCopy()}
          onRetrySave={() => void retryPersist()}
          onReplay={() => void replay()}
          onHome={() => router.push("/")}
        />
      )}
    </div>
  );
}
