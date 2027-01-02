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
  caseView: PublicCaseViewSchema,
  caseToken: z.string().min(1).optional(),
  ledger: SessionLedgerSchema,
  hypothesisLinks: z.array(HypothesisLinkSchema).max(42).default([]),
  directorTelemetry: z.array(TurnTelemetrySchema).max(50).default([]),
  turnLog: z.array(DirectorTurnTelemetryEntrySchema).max(50).default([]),
  updatedAt: z.number().finite(),
});

type StoredSessionInferred = z.infer<typeof StoredSessionSchema>;

export type StoredSession = Omit<StoredSessionInferred, "ledger"> & {
  ledger: SessionLedger;
};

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

export function saveSession(session: StoredSession, storage?: SessionStorage): boolean {
  const target = resolveStorage(storage);
  if (!target) return false;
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
        hypothesisLinks,
        turnLog: session.turnLog ?? [],
        updatedAt: Date.now(),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

function safeRemoveItem(target: SessionStorage, key: string): void {
  try {
    target.removeItem(key);
  } catch {
    // Ignore cleanup errors on restricted/full storage backends.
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

export function clearSession(sessionId: string, storage?: SessionStorage): void {
  const target = resolveStorage(storage);
  if (target) safeRemoveItem(target, sessionKey(sessionId));
}

export interface CaseCareerStamp {
  caseId: string;
  sessionId: string;
  status: "solved" | "partial" | "cold_case" | "in_progress";
  score?: number;
  turn: number;
  maxTurns: number;
  updatedAt: number;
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
  return stamps;
}

export function findResumableSession(caseId: string, storage?: SessionStorage): StoredSession | null {
  return (
    listSavedSessions(storage).find(
      (session) => session.caseView.id === caseId && !session.ledger.verdict,
    ) ?? null
  );
}
