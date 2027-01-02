import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FLAGSHIP_CASES, getFlagshipCase } from "../src/cases";
import { DirectorInspectorDrawer } from "../src/components/DirectorInspectorDrawer";
import { EpisodeForgeBar } from "../src/components/EpisodeForgeBar";
import { VerdictPlaybill } from "../src/components/VerdictPlaybill";
import { ForgeRequestSchema } from "../src/lib/api-schemas";
import { buildClimaxTimeline, formatJudgeSessionMarkdown } from "../src/lib/case-export";
import { runMockForge } from "../src/lib/mock-director";
import { createInitialLedger, projectPublicCase } from "../src/lib/schema";
import { buildForgeMessages } from "../src/lib/stepfun-prompts";
import { validateBlueprintIntegrity } from "../src/lib/validate-blueprint";
import { gradeAccusation } from "../src/lib/verdict";
import { TRACKED_VERIFY_FILES, checkVerifyFreshness } from "../scripts/check-verify-freshness";

describe("Phase 9 — Forge studio controls, climax recap, judge export & safety-core hash lock", () => {
  it("validates Forge studio turn budgets & puzzle preferences and produces valid blueprints for all 3 puzzle kinds", () => {
    expect(
      ForgeRequestSchema.safeParse({
        premise: "A poisoned espresso during a chess tiebreak in Prague.",
        maxTurns: 10,
        preferredPuzzleKind: "redacted_doc",
      }).success,
    ).toBe(true);
    expect(
      ForgeRequestSchema.safeParse({
        premise: "A poisoned espresso during a chess tiebreak in Prague.",
        maxTurns: 12,
      }).success,
    ).toBe(false);

    for (const kind of ["code_lock", "switch_board", "redacted_doc"] as const) {
      const forged = runMockForge("A poisoned espresso during a chess tiebreak in Prague.", {
        maxTurns: 20,
        preferredPuzzleKind: kind,
      });
      const validated = validateBlueprintIntegrity(forged);
      expect(validated.maxTurns).toBe(20);
      expect(validated.puzzle.kind).toBe(kind);
    }

    const messages = buildForgeMessages("A stolen violin bow in Vienna.", {
      maxTurns: 10,
      preferredPuzzleKind: "switch_board",
    });
    expect(messages[0]?.content).toContain("maxTurns set to 10");
    expect(messages[0]?.content).toContain('puzzle.kind = "switch_board"');

    const forgeMarkup = renderToStaticMarkup(<EpisodeForgeBar />);
    expect(forgeMarkup).toContain("10t");
    expect(forgeMarkup).toContain("15t");
    expect(forgeMarkup).toContain("20t");
    expect(forgeMarkup).toContain("UV Redacted");
    expect(forgeMarkup).toContain("1924 Harlem Vault");
  });

  it("exports strictly spoiler-free judge dossiers pre-verdict and reveals truth + climax recap only post-verdict", () => {
    for (const blueprint of FLAGSHIP_CASES) {
      const ledger = createInitialLedger(blueprint, `session_export_${blueprint.id}`);
      const publicView = projectPublicCase(blueprint, ledger.unlockedClueIds);

      const preVerdictMd = formatJudgeSessionMarkdown(publicView, ledger, []);
      expect(preVerdictMd).toContain("Judge Session Dossier");
      expect(preVerdictMd).toContain("Verdict not yet sealed");
      expect(preVerdictMd).not.toContain(blueprint.hiddenTruth.realMotive);
      expect(preVerdictMd).not.toContain(blueprint.hiddenTruth.methodSummary);
      expect(preVerdictMd).not.toContain(blueprint.puzzle.solution);
      for (const suspect of blueprint.suspects) {
        expect(preVerdictMd).not.toContain(suspect.secretTruth);
      }
    }

    const deck4 = getFlagshipCase("last-signal-deck-4");
    const ledger = createInitialLedger(deck4, "session_export_post");
    ledger.puzzleSolved = true;
    ledger.unlockedClueIds = deck4.clues.map((c) => c.id);
    const verdict = gradeAccusation(deck4, ledger, {
      suspectId: deck4.hiddenTruth.culpritId,
      clueIds: deck4.hiddenTruth.keyContradictions.map((c) => c.clueId),
      motive: deck4.hiddenTruth.realMotive,
    });
    ledger.verdict = verdict;
    const publicView = projectPublicCase(deck4, ledger.unlockedClueIds);

    const milestones = buildClimaxTimeline(publicView, ledger);
    expect(milestones.map((m) => m.kind)).toEqual(["opening", "puzzle", "verdict"]);

    const postVerdictMd = formatJudgeSessionMarkdown(publicView, ledger, []);
    expect(postVerdictMd).toContain("Sealed Verdict & Hidden Truth (Post-Verdict)");
    expect(postVerdictMd).toContain(deck4.hiddenTruth.realMotive);

    const playbillMarkup = renderToStaticMarkup(
      <VerdictPlaybill
        verdict={verdict}
        caseView={publicView}
        ledger={ledger}
        turnCount={6}
        onReplay={vi.fn()}
        onHome={vi.fn()}
      />,
    );
    expect(playbillMarkup).toContain('data-climax-recap="true"');
    expect(playbillMarkup).toContain("Investigation arc");

    const inspectorMarkup = renderToStaticMarkup(
      <DirectorInspectorDrawer
        open
        telemetry={[]}
        currentBeat={publicView.openingScene}
        verdict={undefined}
        caseView={publicView}
        ledger={{ ...ledger, verdict: undefined }}
        onClose={vi.fn()}
      />,
    );
    expect(inspectorMarkup).toContain("Export .md");
  });

  it("locks both formal specs AND the live TypeScript safety core into the verification freshness manifest", () => {
    expect(TRACKED_VERIFY_FILES).toContain("src/lib/verdict.ts");
    expect(TRACKED_VERIFY_FILES).toContain("src/lib/continuity-guard.ts");
    expect(TRACKED_VERIFY_FILES).toContain("src/lib/secret-leak-guard.ts");
    expect(TRACKED_VERIFY_FILES).toContain("src/lib/sealed-token.ts");
    expect(TRACKED_VERIFY_FILES).toContain("src/lib/schema.ts");
    expect(checkVerifyFreshness()).toEqual({ ok: true, errors: [] });
  });
});
