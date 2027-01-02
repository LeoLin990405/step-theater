import type { PublicCaseView, SessionLedger } from "./schema";
import type { HypothesisLink } from "./storage";

export type CaseReadinessTier = "thin" | "building" | "ready";

export interface CaseReadiness {
  tier: CaseReadinessTier;
  label: string;
  scorePercent: number;
  unlockedClueCount: number;
  puzzleSolved: boolean;
  verifiedContradictionCount: number;
  statementCount: number;
  hypothesisCount: number;
  advisories: string[];
}

/**
 * Computes a strictly spoiler-free pre-accusation readiness assessment from
 * client-visible case and ledger state only. Never reads or infers hiddenTruth.
 */
export function computeCaseReadiness(
  caseView: PublicCaseView,
  ledger: SessionLedger,
  hypothesisLinks: readonly HypothesisLink[] = [],
): CaseReadiness {
  const publicClueIds = new Set(caseView.clues.map((clue) => clue.id));
  const initialUnlockedCount = caseView.clues.filter((clue) => clue.startsUnlocked).length;
  const unlockedClueCount = new Set(
    ledger.unlockedClueIds.filter((clueId) => publicClueIds.has(clueId)),
  ).size;
  const newlyDiscoveredClues = Math.max(0, unlockedClueCount - initialUnlockedCount);
  const verifiedContradictionCount = new Set(ledger.verifiedContradictionIds).size;
  const statementCount = ledger.statements.length;
  const hypothesisCount = hypothesisLinks.length;

  const cluePoints = Math.min(30, newlyDiscoveredClues * 15);
  const puzzlePoints = ledger.puzzleSolved ? 25 : 0;
  const contradictionPoints = Math.min(35, verifiedContradictionCount * 20);
  const deductionPoints = Math.min(10, statementCount * 3 + hypothesisCount * 2);
  const scorePercent = Math.max(
    0,
    Math.min(100, cluePoints + puzzlePoints + contradictionPoints + deductionPoints),
  );

  const tier: CaseReadinessTier =
    verifiedContradictionCount >= 1 && (ledger.puzzleSolved || scorePercent >= 55)
      ? "ready"
      : scorePercent >= 25 || newlyDiscoveredClues >= 1 || ledger.puzzleSolved
        ? "building"
        : "thin";

  const label =
    tier === "ready"
      ? "Courtroom ready"
      : tier === "building"
        ? "Building case"
        : "Thin dossier";

  const advisories: string[] = [];
  if (!ledger.puzzleSolved) {
    advisories.push(
      `Mechanism "${caseView.puzzle.title}" is still locked — cracking it reveals sealed evidence.`,
    );
  }
  if (verifiedContradictionCount === 0) {
    advisories.push(
      "No contradictions verified on record yet — confront a suspect with matching evidence first.",
    );
  }
  if (statementCount === 0) {
    advisories.push(
      "No suspect statements pinned yet — question the cast to lock alibis into the ledger.",
    );
  }
  if (advisories.length === 0) {
    advisories.push(
      "Strong public dossier — select the culprit and attach every corroborating clue slip.",
    );
  }

  return {
    tier,
    label,
    scorePercent,
    unlockedClueCount,
    puzzleSolved: ledger.puzzleSolved,
    verifiedContradictionCount,
    statementCount,
    hypothesisCount,
    advisories,
  };
}
