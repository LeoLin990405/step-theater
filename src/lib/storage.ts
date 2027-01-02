import { z } from "zod";
import { DirectorTurnTelemetryEntrySchema, TurnTelemetrySchema } from "./director-telemetry";
import {
  PublicCaseViewSchema,
  SessionLedgerSchema,
  type PublicCaseView,
  type SessionLedger,
} from "./schema";

const STORAGE_PREFIX = "step-theater:session:";
const SESSION_VERSION = 1;

export interface SessionStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}

export const HypothesisLinkSchema = z.object({
  suspectId: z.string().trim().min(1).max(120),
  clueId: z.string().trim().min(1).max(120),
  note: z.string().trim().max(240).optional(),
});

export type HypothesisLink = z.infer<typeof HypothesisLinkSchema>;

const StoredSessionSchema = z.object({
  version: z.literal(SESSION_VERSION),
  sessionId: z.string().min(1),
  revision: z.number().int().min(0).default(0),
  caseView: PublicCaseViewSchema,
  caseToken: z.string().min(1).optional(),
  ledger: SessionLedgerSchema,
  hypothesisLinks: z.array(HypothesisLinkSchema).max(42).default([]),
  directorTelemetry: z.array(TurnTelemetrySchema).max(50).default([]),
  turnLog: z.array(DirectorTurnTelemetryEntrySchema).max(50).default([]),
  updatedAt: z.number().finite(),
});

type StoredSessionInferred = z.infer<typeof StoredSessionSchema>;

export type StoredSession = Omit<StoredSessionInferred, "ledger" | "revision"> & {
  revision?: number;
  ledger: SessionLedger;
};

export type SaveSessionResult =
  | { ok: true; revision: number }
  | { ok: false; reason: "unavailable" | "stale" | "quota" };

function sanitizeHypothesisLinks(
  links: HypothesisLink[],
  caseView: PublicCaseView,
  ledger: SessionLedger,
): HypothesisLink[] {
  const suspectIds = new Set(caseView.suspects.map((suspect) => suspect.id));
  const clueIds = new Set(
    ledger.unlockedClueIds.filter((clueId) => caseView.clues.some((clue) => clue.id === clueId)),
  );
  const seen = new Set<string>();

  return links.filter((link) => {
    const key = `${link.suspectId}:${link.clueId}`;
    if (!suspectIds.has(link.suspectId) || !clueIds.has(link.clueId) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function defaultStorage(): SessionStorage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function resolveStorage(storage?: SessionStorage): SessionStorage | undefined {
  return storage ?? defaultStorage();
}

export function sessionKey(sessionId: string): string {
  return `${STORAGE_PREFIX}${sessionId}`;
}

function createSessionId(): string {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `session_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createInitialLedgerFromPublicCase(
  caseView: PublicCaseView,
  sessionId: string,
  caseToken?: string,
): SessionLedger {
  return SessionLedgerSchema.parse({
    sessionId,
    caseId: caseView.id,
    ...(caseToken ? { caseToken } : {}),
    turn: 0,
    unlockedClueIds: caseView.clues.filter((clue) => clue.startsUnlocked).map((clue) => clue.id),
    puzzleSolved: false,
    verifiedContradictionIds: [],
    suspectComposure: Object.fromEntries(
      caseView.suspects.map((suspect) => [suspect.id, suspect.initialComposure]),
    ),
    statements: [],
    history: [{ turn: 0, playerAction: "Opening scene", beat: caseView.openingScene }],
  }) as SessionLedger;
}

export function createStoredSession(caseView: PublicCaseView, caseToken?: string): StoredSession {
  const sessionId = createSessionId();
  return {
    version: SESSION_VERSION,
    sessionId,
    caseView,
    ...(caseToken ? { caseToken } : {}),
    ledger: createInitialLedgerFromPublicCase(caseView, sessionId, caseToken),
    hypothesisLinks: [],
    directorTelemetry: [],
    turnLog: [],
    updatedAt: Date.now(),
  };
}

export function createReplaySession(caseView: PublicCaseView, caseToken?: string): StoredSession {
  const replayCaseView = {
    ...caseView,
    clues: caseView.clues.filter((clue) => clue.startsUnlocked),
  };
  return createStoredSession(replayCaseView, caseToken);
}

export function isStaleSessionRegression(existing: StoredSession, incoming: StoredSession): boolean {
  // Terminal verdicts are irreversible: a pre-verdict snapshot must never overwrite a sealed verdict.
  if (existing.ledger.verdict && !incoming.ledger.verdict) return true;
  // Turn counter is monotonically non-decreasing.
  if (incoming.ledger.turn < existing.ledger.turn) return true;
  // A solved mechanism can never revert to unsolved.
  if (existing.ledger.puzzleSolved && !incoming.ledger.puzzleSolved) return true;
  // At the same turn without sealing a verdict, unlocked evidence and verified contradictions cannot shrink.
  if (incoming.ledger.turn === existing.ledger.turn && !incoming.ledger.verdict) {
    if (incoming.ledger.unlockedClueIds.length < existing.ledger.unlockedClueIds.length) return true;
    if (
      incoming.ledger.verifiedContradictionIds.length <
      existing.ledger.verifiedContradictionIds.length
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Reconciles an incoming storage snapshot (e.g. from another browser tab) against
 * the current mounted session. Returns the incoming session only if it advances
 * or safely updates state without regressing verdict, turn, puzzle, or evidence.
 */
export function reconcileStoredSession(
  current: StoredSession,
  incoming: StoredSession,
): StoredSession | null {
  if (current.sessionId !== incoming.sessionId) return null;
  if (isStaleSessionRegression(current, incoming)) return null;

  const progressAdvanced =
    (!current.ledger.verdict && Boolean(incoming.ledger.verdict)) ||
    incoming.ledger.turn > current.ledger.turn ||
    (!current.ledger.puzzleSolved && incoming.ledger.puzzleSolved) ||
    incoming.ledger.unlockedClueIds.length > current.ledger.unlockedClueIds.length ||
    incoming.ledger.verifiedContradictionIds.length >
      current.ledger.verifiedContradictionIds.length;

  const currentRev = current.revision ?? 0;
  const incomingRev = incoming.revision ?? 0;
  if (progressAdvanced || incomingRev > currentRev || incoming.updatedAt > current.updatedAt) {
    return incoming;
  }
  return null;
}

export function saveSessionWithResult(
  session: StoredSession,
  storage?: SessionStorage,
): SaveSessionResult {
  const target = resolveStorage(storage);
  if (!target) return { ok: false, reason: "unavailable" };

  const existing = loadSession(session.sessionId, target);
  if (existing && isStaleSessionRegression(existing, session)) {
    return { ok: false, reason: "stale" };
  }

  const nextRevision = (existing?.revision ?? session.revision ?? 0) + 1;
  try {
    const hypothesisLinks = sanitizeHypothesisLinks(
      session.hypothesisLinks ?? [],
      session.caseView,
      session.ledger,
    );
    target.setItem(
      sessionKey(session.sessionId),
      JSON.stringify({
        ...session,
        revision: nextRevision,
        hypothesisLinks,
        turnLog: session.turnLog ?? [],
        updatedAt: Date.now(),
      }),
    );
    return { ok: true, revision: nextRevision };
  } catch {
    return { ok: false, reason: "quota" };
  }
}

export function saveSession(session: StoredSession, storage?: SessionStorage): boolean {
  return saveSessionWithResult(session, storage).ok;
}

function safeRemoveItem(target: SessionStorage, key: string): boolean {
  try {
    target.removeItem(key);
    return true;
  } catch {
    // Ignore cleanup errors on restricted/full storage backends.
    return false;
  }
}

export function loadSession(sessionId: string, storage?: SessionStorage): StoredSession | null {
  const target = resolveStorage(storage);
  if (!target) return null;
  const key = sessionKey(sessionId);
  let raw: string | null;
  try {
    raw = target.getItem(key);
  } catch {
    return null;
  }
  if (!raw) return null;

  try {
    const parsed = StoredSessionSchema.parse(JSON.parse(raw));
    if (parsed.sessionId !== sessionId || parsed.ledger.sessionId !== sessionId) {
      safeRemoveItem(target, key);
      return null;
    }
    return {
      ...parsed,
      hypothesisLinks: sanitizeHypothesisLinks(parsed.hypothesisLinks, parsed.caseView, parsed.ledger),
    } as StoredSession;
  } catch {
    safeRemoveItem(target, key);
    return null;
  }
}

export function clearSession(sessionId: string, storage?: SessionStorage): boolean {
  const target = resolveStorage(storage);
  if (!target) return false;
  return safeRemoveItem(target, sessionKey(sessionId));
}

export interface CaseCareerStamp {
  caseId: string;
  sessionId: string;
  status: "solved" | "partial" | "cold_case" | "in_progress";
  score?: number;
  turn: number;
  maxTurns: number;
  updatedAt: number;
  resumableSessionId?: string;
  resumableTurn?: number;
}

export function listSavedSessions(storage?: SessionStorage): StoredSession[] {
  const target = resolveStorage(storage);
  if (!target) return [];

  const keys: string[] = [];
  try {
    const count = target.length;
    for (let index = 0; index < count; index += 1) {
      const key = target.key(index);
      if (key?.startsWith(STORAGE_PREFIX)) keys.push(key);
    }
  } catch {
    return [];
  }

  const sessions: StoredSession[] = [];
  for (const key of keys) {
    const session = loadSession(key.slice(STORAGE_PREFIX.length), target);
    if (session) sessions.push(session);
  }
  sessions.sort((left, right) => right.updatedAt - left.updatedAt);
  return sessions;
}

export function getCaseCareerStamps(storage?: SessionStorage): Record<string, CaseCareerStamp> {
  const stamps: Record<string, CaseCareerStamp> = {};
  const resumables: Record<string, { sessionId: string; turn: number }> = {};
  const priority: Record<CaseCareerStamp["status"], number> = {
    solved: 4,
    partial: 3,
    in_progress: 2,
    cold_case: 1,
  };

  for (const session of listSavedSessions(storage)) {
    const status: CaseCareerStamp["status"] = session.ledger.verdict
      ? session.ledger.verdict.outcome
      : "in_progress";
    if (!session.ledger.verdict && !resumables[session.caseView.id]) {
      resumables[session.caseView.id] = {
        sessionId: session.sessionId,
        turn: session.ledger.turn,
      };
    }
    const candidate: CaseCareerStamp = {
      caseId: session.caseView.id,
      sessionId: session.sessionId,
      status,
      ...(session.ledger.verdict ? { score: session.ledger.verdict.score } : {}),
      turn: session.ledger.turn,
      maxTurns: session.caseView.maxTurns,
      updatedAt: session.updatedAt,
    };
    const existing = stamps[candidate.caseId];
    if (
      !existing ||
      priority[candidate.status] > priority[existing.status] ||
      (priority[candidate.status] === priority[existing.status] &&
        (candidate.score ?? -1) > (existing.score ?? -1))
    ) {
      stamps[candidate.caseId] = candidate;
    }
  }

  for (const [caseId, resumable] of Object.entries(resumables)) {
    const stamp = stamps[caseId];
    if (stamp) {
      stamps[caseId] = {
        ...stamp,
        resumableSessionId: resumable.sessionId,
        resumableTurn: resumable.turn,
      };
    }
  }

  return stamps;
}

export interface DetectiveCareerSummary {
  totalFlagship: number;
  solvedFlagship: number;
  bestAverageScore: number | null;
  activeRuns: number;
  forgedCount: number;
  totalSessions: number;
}

export function getDetectiveCareerSummary(
  flagshipCaseIds: readonly string[],
  storage?: SessionStorage,
): DetectiveCareerSummary {
  const sessions = listSavedSessions(storage);
  const stamps = getCaseCareerStamps(storage);
  const flagshipSet = new Set(flagshipCaseIds);

  let solvedFlagship = 0;
  const scores: number[] = [];
  for (const caseId of flagshipCaseIds) {
    const stamp = stamps[caseId];
    if (!stamp) continue;
    if (stamp.status === "solved") solvedFlagship += 1;
    if (typeof stamp.score === "number") scores.push(stamp.score);
  }

  const activeRuns = sessions.filter(
    (session) => !session.ledger.verdict && flagshipSet.has(session.caseView.id),
  ).length;
  const forgedCount = sessions.filter((session) => Boolean(session.caseToken)).length;
  const bestAverageScore =
    scores.length > 0
      ? Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length)
      : null;

  return {
    totalFlagship: flagshipCaseIds.length,
    solvedFlagship,
    bestAverageScore,
    activeRuns,
    forgedCount,
    totalSessions: sessions.length,
  };
}

export function findResumableSession(caseId: string, storage?: SessionStorage): StoredSession | null {
  return (
    listSavedSessions(storage).find(
      (session) => session.caseView.id === caseId && !session.ledger.verdict,
    ) ?? null
  );
}
