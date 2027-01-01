import { createInterface } from "node:readline";
import { getFlagshipCase } from "../src/cases";
import { applyContinuityGuard } from "../src/lib/continuity-guard";
import {
  createInitialLedger,
  projectPublicCase,
  type CaseBlueprint,
  type SessionLedger,
  type StageBeat,
} from "../src/lib/schema";
import { gradeAccusation } from "../src/lib/verdict";
import { sealBlueprint, unsealBlueprint } from "../src/lib/sealed-token";
import type { AccusationInput } from "../src/lib/stepfun-prompts";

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
  | { op: "unseal"; token: string; secret?: string };

type BridgeResponse =
  | { ok: true; [key: string]: unknown }
  | { ok: false; error: string };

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
