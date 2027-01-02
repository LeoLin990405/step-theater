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
  | {
      ok: false;
      reason: "unavailable" | "stale" | "conflict" | "deleted" | "quota";
      current?: StoredSession;
    };

export interface SaveSessionOptions {
  mode?: "upsert" | "create" | "update";
  expectedRevision?: number;
}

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

function verdictsEqual(
  left: SessionLedger["verdict"],
  right: SessionLedger["verdict"],
): boolean {
  if (!left && !right) return true;
  if (!left || !right) return false;
  return JSON.stringify(left) === JSON.stringify(right);
}

function sameStringList(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function hasAllStrings(superset: readonly string[], subset: readonly string[]): boolean {
  const allowed = new Set(superset);
  return subset.every((value) => allowed.has(value));
}

export function sanitizeStoredSession(raw: unknown): StoredSession | null {
  try {
    const parsed = StoredSessionSchema.parse(raw);
    if (parsed.sessionId !== parsed.ledger.sessionId) return null;
    return {
      ...parsed,
      hypothesisLinks: sanitizeHypothesisLinks(parsed.hypothesisLinks, parsed.caseView, parsed.ledger),
    } as StoredSession;
  } catch {
    return null;
  }
}

export function isStaleSessionRegression(existing: StoredSession, incoming: StoredSession): boolean {
  // Terminal verdicts seal the entire ledger immutably: once sealed, NO verdict field
  // (including supportingClueIds, covered/missed contradictions, correctCulprit, hiddenTruth)
  // and NO ledger progression field (turn, puzzleSolved, unlockedClues, statements, history)
  // may be cleared or altered.
  if (existing.ledger.verdict) {
    if (!incoming.ledger.verdict) return true;
    if (!verdictsEqual(existing.ledger.verdict, incoming.ledger.verdict)) return true;
    if (incoming.ledger.turn !== existing.ledger.turn) return true;
    if (incoming.ledger.puzzleSolved !== existing.ledger.puzzleSolved) return true;
    if (!sameStringList(existing.ledger.unlockedClueIds, incoming.ledger.unlockedClueIds)) return true;
    if (
      !sameStringList(
        existing.ledger.verifiedContradictionIds,
        incoming.ledger.verifiedContradictionIds,
      )
    ) {
      return true;
    }
    if (JSON.stringify(existing.ledger.statements) !== JSON.stringify(incoming.ledger.statements)) {
      return true;
    }
    if (JSON.stringify(existing.ledger.history) !== JSON.stringify(incoming.ledger.history)) {
      return true;
    }
  }
  // Turn counter is monotonically non-decreasing.
  if (incoming.ledger.turn < existing.ledger.turn) return true;
  // A solved mechanism can never revert to unsolved.
  if (existing.ledger.puzzleSolved && !incoming.ledger.puzzleSolved) return true;
  // Unlocked clues and verified contradictions are monotonic sets (never dropped or swapped out).
  if (!hasAllStrings(incoming.ledger.unlockedClueIds, existing.ledger.unlockedClueIds)) {
    return true;
  }
  if (
    !hasAllStrings(
      incoming.ledger.verifiedContradictionIds,
      existing.ledger.verifiedContradictionIds,
    )
  ) {
    return true;
  }
  return false;
}

/**
 * Reconciles an incoming storage snapshot (e.g. from another browser tab) against
 * the current mounted session. Revision is strictly authoritative: a lower revision
 * can NEVER override a higher revision regardless of updatedAt clock skew.
 */
export function reconcileStoredSession(
  current: StoredSession,
  incoming: StoredSession,
): StoredSession | null {
  if (current.sessionId !== incoming.sessionId) return null;
  if (isStaleSessionRegression(current, incoming)) return null;

  const currentRev = current.revision ?? 0;
  const incomingRev = incoming.revision ?? 0;
  if (incomingRev < currentRev) return null;

  if (incomingRev > currentRev) {
    return incoming;
  }

  // Same revision: only accept if authoritative progress strictly advanced.
  const progressAdvanced =
    (!current.ledger.verdict && Boolean(incoming.ledger.verdict)) ||
    incoming.ledger.turn > current.ledger.turn ||
    (!current.ledger.puzzleSolved && incoming.ledger.puzzleSolved) ||
    incoming.ledger.unlockedClueIds.length > current.ledger.unlockedClueIds.length ||
    incoming.ledger.verifiedContradictionIds.length >
      current.ledger.verifiedContradictionIds.length;
  return progressAdvanced ? incoming : null;
}

/**
 * Serializes cross-tab mutations on the same sessionId using the Web Locks API
 * when available, falling back to immediate execution in non-browser environments.
 */
export async function withSessionLock<T>(
  sessionId: string,
  task: () => Promise<T> | T,
): Promise<T> {
  const lockManager =
    typeof navigator !== "undefined" &&
    "locks" in navigator &&
    typeof navigator.locks?.request === "function"
      ? navigator.locks
      : undefined;
  if (!lockManager) {
    return await task();
  }
  return await lockManager.request(`step-theater:session:${sessionId}`, async () => await task());
}

export function saveSessionWithResult(
  session: StoredSession,
  storage?: SessionStorage,
  options: SaveSessionOptions = {},
): SaveSessionResult {
  const target = resolveStorage(storage);
  if (!target) return { ok: false, reason: "unavailable" };

  const mode = options.mode ?? "upsert";
  const existing = loadSession(session.sessionId, target);

  if (mode === "create" && existing) {
    return { ok: false, reason: "conflict", current: existing };
  }
  if (mode === "update" && !existing) {
    return { ok: false, reason: "deleted" };
  }

  if (existing) {
    const existingRevision = existing.revision ?? 0;
    if (
      options.expectedRevision !== undefined &&
      existingRevision !== options.expectedRevision
    ) {
      return { ok: false, reason: "conflict", current: existing };
    }
    if (isStaleSessionRegression(existing, session)) {
      return { ok: false, reason: "stale", current: existing };
    }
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

export async function commitSessionUpdate(
  session: StoredSession,
  options: SaveSessionOptions = {},
  storage?: SessionStorage,
): Promise<SaveSessionResult> {
  return await withSessionLock(session.sessionId, () =>
    saveSessionWithResult(session, storage, options),
  );
}

export function saveSession(
  session: StoredSession,
  storage?: SessionStorage,
  options?: SaveSessionOptions,
): boolean {
  return saveSessionWithResult(session, storage, options).ok;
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

export async function clearSessionLocked(
  sessionId: string,
  storage?: SessionStorage,
): Promise<boolean> {
  return await withSessionLock(sessionId, () => clearSession(sessionId, storage));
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

export function computeCaseCareerStampsFromSessions(
  sessions: readonly StoredSession[],
): Record<string, CaseCareerStamp> {
  const stamps: Record<string, CaseCareerStamp> = {};
  const resumables: Record<string, { sessionId: string; turn: number }> = {};
  const priority: Record<CaseCareerStamp["status"], number> = {
    solved: 4,
    partial: 3,
    in_progress: 2,
    cold_case: 1,
  };

  for (const session of sessions) {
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

export function getCaseCareerStamps(storage?: SessionStorage): Record<string, CaseCareerStamp> {
  return computeCaseCareerStampsFromSessions(listSavedSessions(storage));
}

export interface DetectiveCareerSummary {
  totalFlagship: number;
  solvedFlagship: number;
  bestAverageScore: number | null;
  activeRuns: number;
  forgedCount: number;
  totalSessions: number;
}

export function computeDetectiveCareerSummaryFromSessions(
  flagshipCaseIds: readonly string[],
  sessions: readonly StoredSession[],
): DetectiveCareerSummary {
  const stamps = computeCaseCareerStampsFromSessions(sessions);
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

export function getDetectiveCareerSummary(
  flagshipCaseIds: readonly string[],
  storage?: SessionStorage,
): DetectiveCareerSummary {
  return computeDetectiveCareerSummaryFromSessions(flagshipCaseIds, listSavedSessions(storage));
}

export function findResumableSession(caseId: string, storage?: SessionStorage): StoredSession | null {
  return (
    listSavedSessions(storage).find(
      (session) => session.caseView.id === caseId && !session.ledger.verdict,
    ) ?? null
  );
}
