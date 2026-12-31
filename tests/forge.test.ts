import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as forge } from "../src/app/api/forge/route";
import { POST as accuse } from "../src/app/api/director/accuse/route";
import { POST as turn } from "../src/app/api/director/turn/route";
import { runMockForge } from "../src/lib/mock-director";
import { unsealBlueprint } from "../src/lib/sealed-token";
import { createInitialLedgerFromPublicCase } from "../src/lib/storage";
import {
  BlueprintIntegrityError,
  validateBlueprintIntegrity,
} from "../src/lib/validate-blueprint";
import { buildForgeMessages } from "../src/lib/stepfun-prompts";

function post(handler: (request: Request) => Promise<Response>, body: unknown): Promise<Response> {
  return handler(
    new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

describe("Episode Forge", () => {
  beforeEach(() => {
    vi.stubEnv("STEP_THEATER_ALLOW_MOCK", "1");
    vi.stubEnv("STEPFUN_API_KEY", "");
    vi.stubEnv("STEP_THEATER_SECRET", "forge-test-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects premises shorter than 10 or longer than 240 characters", async () => {
    const short = await post(forge, { premise: "too short" });
    const long = await post(forge, { premise: "x".repeat(241) });

    expect(short.status).toBe(400);
    expect(long.status).toBe(400);
  });

  it("normalizes any forged theme to custom_noir before integrity validation", () => {
    const blueprint = structuredClone(runMockForge("A stolen painting during a Vienna blackout."));

    expect(validateBlueprintIntegrity({ ...blueprint, theme: "maritime_noir" }).theme).toBe(
      "custom_noir",
    );
    expect(validateBlueprintIntegrity({ ...blueprint, theme: "orbital_noir" }).theme).toBe(
      "custom_noir",
    );
  });

  it("explicitly asks the forge director to emit the custom_noir theme", () => {
    const messages = buildForgeMessages("A missing astronaut aboard an orbital greenhouse.");

    expect(messages[0]?.content).toContain('"theme": "custom_noir"');
  });

  it("catches dangling culprits, puzzle rewards, and zero initial clues", () => {
    const badCulprit = structuredClone(runMockForge("A stolen painting during a Vienna blackout."));
    badCulprit.hiddenTruth.culpritId = "suspect_ghost";
    expect(() => validateBlueprintIntegrity(badCulprit)).toThrow(BlueprintIntegrityError);

    const badPuzzle = structuredClone(runMockForge("A stolen painting during a Vienna blackout."));
    badPuzzle.puzzle.unlocksClueId = "clue_ghost";
    expect(() => validateBlueprintIntegrity(badPuzzle)).toThrow(BlueprintIntegrityError);

    const noInitialClues = structuredClone(runMockForge("A stolen painting during a Vienna blackout."));
    noInitialClues.clues = noInitialClues.clues.map((clue) => ({ ...clue, startsUnlocked: false }));
    expect(() => validateBlueprintIntegrity(noInitialClues)).toThrow(BlueprintIntegrityError);
  });

  it("seals a valid mock blueprint and returns only a public case view", async () => {
    const response = await post(forge, { premise: "A poisoned espresso during a chess tiebreak in Prague." });
    const body = (await response.json()) as {
      ok: boolean;
      caseView: { id: string; premise: string };
      caseToken: string;
    };
    const serialized = JSON.stringify(body);

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.caseView.premise).toBe("A poisoned espresso during a chess tiebreak in Prague.");
    expect(body.caseToken).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(serialized).not.toContain("hiddenTruth");
    expect(serialized).not.toContain("secretTruth");
    expect(serialized).not.toContain("culpritId");
    expect(serialized).not.toContain("solution");
    expect(serialized).not.toContain("contradicts");
    expect(unsealBlueprint(body.caseToken, "forge-test-secret").hiddenTruth.culpritId).toBe("suspect_curator");
  });

  it("runs Forge → Turn → Accuse end to end without leaking secrets before verdict", async () => {
    const forgedResponse = await post(forge, { premise: "A missing astronaut aboard an orbital greenhouse." });
    const forged = (await forgedResponse.json()) as {
      caseView: Parameters<typeof createInitialLedgerFromPublicCase>[0];
      caseToken: string;
    };
    const ledger = createInitialLedgerFromPublicCase(forged.caseView, "session_forge", forged.caseToken);

    const turnResponse = await post(turn, {
      caseId: forged.caseView.id,
      caseToken: forged.caseToken,
      ledger,
      action: "Question the curator about the display room.",
      targetSuspectId: "suspect_curator",
    });
    const turnBody = await turnResponse.json();
    expect(turnResponse.status).toBe(200);
    expect(JSON.stringify(turnBody)).not.toContain("hiddenTruth");
    expect(JSON.stringify(turnBody)).not.toContain("secretTruth");
    expect(JSON.stringify(turnBody)).not.toContain("culpritId");

    const blueprint = unsealBlueprint(forged.caseToken, "forge-test-secret");
    const accuseResponse = await post(accuse, {
      caseId: forged.caseView.id,
      caseToken: forged.caseToken,
      ledger,
      suspectId: blueprint.hiddenTruth.culpritId,
      clueIds: ["custom_clue_timestamp"],
      motive: "To conceal the provenance sale.",
    });
    const accuseBody = (await accuseResponse.json()) as {
      verdict: { correctCulprit: boolean; hiddenTruth: { culpritId: string } };
    };
    expect(accuseResponse.status).toBe(200);
    expect(accuseBody.verdict.correctCulprit).toBe(true);
    expect(accuseBody.verdict.hiddenTruth.culpritId).toBe(blueprint.hiddenTruth.culpritId);
  });
});
