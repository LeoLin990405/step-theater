import { createInterface } from "node:readline";
import { getFlagshipCase } from "../src/cases";
import { computeCaseReadiness } from "../src/lib/case-readiness";
import { buildPublicCaseTimeline } from "../src/lib/case-timeline";
import { computeSuspectComposureHistory } from "../src/lib/composure-history";
import { applyContinuityGuard } from "../src/lib/continuity-guard";
import {
  createInitialLedger,
  projectPublicCase,
  type CaseBlueprint,
  type PublicCaseView,
  type SessionLedger,
  type StageBeat,
} from "../src/lib/schema";
import { sealBlueprint, unsealBlueprint } from "../src/lib/sealed-token";
import type { AccusationInput } from "../src/lib/stepfun-prompts";
import {
  clearSession,
  createStoredSession,
  loadSession,
  saveSessionWithResult,
  type SessionStorage,
} from "../src/lib/storage";
import { gradeAccusation } from "../src/lib/verdict";

interface StorageCasStep {
  writer: 0 | 1;
  op: "read" | "commit_turn" | "commit_puzzle" | "commit_solved" | "commit_partial" | "delete";
}

type BridgeRequest =
  | { op: "fixture"; caseId?: string }
  | {
      op: "guard";
      blueprint: CaseBlueprint;
      ledger: SessionLedger;
      rawBeat: StageBeat;
      playerAction: string;
      presentedClueId?: string;
      targetSuspectId?: string;
    }
  | { op: "project"; blueprint: CaseBlueprint; unlockedClueIds?: string[] }
  | {
      op: "grade";
      blueprint: CaseBlueprint;
      ledger: SessionLedger;
      accusation: AccusationInput;
    }
  | { op: "seal"; blueprint: CaseBlueprint; secret?: string }
  | { op: "unseal"; token: string; secret?: string }
  | { op: "storage_cas"; blueprint: CaseBlueprint; steps: StorageCasStep[] }
  | { op: "timeline"; caseView: PublicCaseView; ledger: SessionLedger }
  | { op: "readiness_and_composure"; caseView: PublicCaseView; ledger: SessionLedger };

type BridgeResponse =
  | { ok: true; [key: string]: unknown }
  | { ok: false; error: string };

function createMemoryStorage(): SessionStorage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

function runStorageCasSequence(blueprint: CaseBlueprint, steps: StorageCasStep[]) {
  const storage = createMemoryStorage();
  const fullView = projectPublicCase(
    blueprint,
    blueprint.clues.map((c) => c.id),
  );
  const base = createStoredSession(fullView);
  const created = saveSessionWithResult(base, storage, { mode: "create" });
  if (!created.ok) throw new Error("failed to create base session");

  const initial = loadSession(base.sessionId, storage)!;
  const writerSnapshots: [typeof initial, typeof initial] = [initial, initial];
  const allClues = blueprint.clues.map((c) => c.id);
  const trace: Array<{
    op: StorageCasStep["op"];
    accepted: boolean;
    reason?: string;
    deleted: boolean;
    storedTurn: number;
    storedPuzzle: boolean;
    storedVerdictOutcome: string | null;
    revision: number;
  }> = [];

  for (const step of steps) {
    if (step.op === "delete") {
      clearSession(base.sessionId, storage);
      const after = loadSession(base.sessionId, storage);
      trace.push({
        op: "delete",
        accepted: after === null,
        deleted: after === null,
        storedTurn: after?.ledger.turn ?? -1,
        storedPuzzle: after?.ledger.puzzleSolved ?? false,
        storedVerdictOutcome: after?.ledger.verdict?.outcome ?? null,
        revision: after?.revision ?? 0,
      });
      continue;
    }

    if (step.op === "read") {
      const current = loadSession(base.sessionId, storage);
      if (current) writerSnapshots[step.writer] = current;
      trace.push({
        op: "read",
        accepted: Boolean(current),
        deleted: current === null,
        storedTurn: current?.ledger.turn ?? -1,
        storedPuzzle: current?.ledger.puzzleSolved ?? false,
        storedVerdictOutcome: current?.ledger.verdict?.outcome ?? null,
        revision: current?.revision ?? 0,
      });
      continue;
    }

    const snap = writerSnapshots[step.writer];
    let nextLedger: SessionLedger = { ...snap.ledger };
    if (step.op === "commit_turn") {
      nextLedger = { ...snap.ledger, turn: Math.min(blueprint.maxTurns, snap.ledger.turn + 1) };
    } else if (step.op === "commit_puzzle") {
      nextLedger = {
        ...snap.ledger,
        puzzleSolved: true,
        unlockedClueIds: allClues,
      };
    } else if (step.op === "commit_solved") {
      const solvedBase = { ...snap.ledger, unlockedClueIds: allClues };
      nextLedger = {
        ...solvedBase,
        verdict: gradeAccusation(blueprint, solvedBase, {
          suspectId: blueprint.hiddenTruth.culpritId,
          clueIds: blueprint.hiddenTruth.keyContradictions.map((c) => c.clueId),
          motive: blueprint.hiddenTruth.realMotive,
        }),
      };
    } else if (step.op === "commit_partial") {
      nextLedger = {
        ...snap.ledger,
        verdict: gradeAccusation(blueprint, snap.ledger, {
          suspectId: blueprint.hiddenTruth.culpritId,
          clueIds: [],
          motive: "Partial guess",
        }),
      };
    }

    const result = saveSessionWithResult(
      { ...snap, ledger: nextLedger, updatedAt: Date.now() },
      storage,
      { mode: "update", expectedRevision: snap.revision ?? 0 },
    );
    const after = loadSession(base.sessionId, storage);
    if (result.ok && after) {
      writerSnapshots[step.writer] = after;
    }
    trace.push({
      op: step.op,
      accepted: result.ok,
      ...(result.ok ? {} : { reason: result.reason }),
      deleted: after === null,
      storedTurn: after?.ledger.turn ?? -1,
      storedPuzzle: after?.ledger.puzzleSolved ?? false,
      storedVerdictOutcome: after?.ledger.verdict?.outcome ?? null,
      revision: after?.revision ?? 0,
    });
  }
  return trace;
}

function handle(request: BridgeRequest): BridgeResponse {
  switch (request.op) {
    case "fixture": {
      const blueprint = getFlagshipCase(request.caseId ?? "last-signal-deck-4");
      return {
        ok: true,
        blueprint,
        ledger: createInitialLedger(blueprint, "session_hypothesis_live"),
      };
    }
    case "guard":
      return {
        ok: true,
        result: applyContinuityGuard(
          request.blueprint,
          request.ledger,
          request.rawBeat,
          request.playerAction,
          request.presentedClueId,
          request.targetSuspectId,
        ),
      };
    case "project":
      return {
        ok: true,
        publicView: projectPublicCase(request.blueprint, request.unlockedClueIds),
      };
    case "grade":
      return {
        ok: true,
        verdict: gradeAccusation(request.blueprint, request.ledger, request.accusation),
      };
    case "seal":
      return { ok: true, token: sealBlueprint(request.blueprint, request.secret) };
    case "unseal":
      return { ok: true, blueprint: unsealBlueprint(request.token, request.secret) };
    case "storage_cas":
      return { ok: true, trace: runStorageCasSequence(request.blueprint, request.steps) };
    case "timeline":
      return { ok: true, events: buildPublicCaseTimeline(request.caseView, request.ledger) };
    case "readiness_and_composure": {
      const readiness = computeCaseReadiness(request.caseView, request.ledger, []);
      const histories = Object.fromEntries(
        request.caseView.suspects.map((suspect) => [
          suspect.id,
          computeSuspectComposureHistory(suspect, request.ledger),
        ]),
      );
      return { ok: true, readiness, histories };
    }
    default:
      return { ok: false, error: "UNKNOWN_OPERATION" };
  }
}

const rl = createInterface({ input: process.stdin, crlfDelay: Number.POSITIVE_INFINITY });

for await (const line of rl) {
  if (!line.trim()) continue;
  try {
    const request = JSON.parse(line) as BridgeRequest;
    const response = handle(request);
    process.stdout.write(`${JSON.stringify(response)}\n`);
  } catch (error) {
    const response: BridgeResponse = {
      ok: false,
      error: error instanceof Error ? error.name : "UNKNOWN_ERROR",
    };
    process.stdout.write(`${JSON.stringify(response)}\n`);
  }
}
