import { buildPublicCaseTimeline } from "./case-timeline";
import type { PublicCaseView, SessionLedger } from "./schema";
import type { HypothesisLink } from "./storage";

export interface ClueCrossReference {
  clueId: string;
  alibiOverlapSuspectIds: string[];
  verifiedSuspectIds: string[];
  pinnedSuspectIds: string[];
}

/**
 * Builds deterministic, strictly spoiler-free forensic cross-references for each
 * unlocked clue using only public timeline overlaps, recorded verified
 * contradictions, and player-pinned Deduction Board threads.
 */
export function buildClueCrossReferences(
  caseView: PublicCaseView,
  ledger: SessionLedger,
  hypothesisLinks: readonly HypothesisLink[] = [],
): Record<string, ClueCrossReference> {
  const timeline = buildPublicCaseTimeline(caseView, ledger);
  const overlapByClue = new Map<string, Set<string>>();
  for (const event of timeline) {
    if (event.kind !== "clue" || !event.clueId) continue;
    let bucket = overlapByClue.get(event.clueId);
    if (!bucket) {
      bucket = new Set<string>();
      overlapByClue.set(event.clueId, bucket);
    }
    for (const suspectId of event.overlapsSuspectIds) {
      bucket.add(suspectId);
    }
  }

  const verifiedByClue = new Map<string, Set<string>>();
  for (const entry of ledger.history) {
    const verified = entry.beat.contradictionVerified;
    if (!verified) continue;
    let bucket = verifiedByClue.get(verified.clueId);
    if (!bucket) {
      bucket = new Set<string>();
      verifiedByClue.set(verified.clueId, bucket);
    }
    bucket.add(verified.suspectId);
  }

  const pinnedByClue = new Map<string, Set<string>>();
  for (const link of hypothesisLinks) {
    let bucket = pinnedByClue.get(link.clueId);
    if (!bucket) {
      bucket = new Set<string>();
      pinnedByClue.set(link.clueId, bucket);
    }
    bucket.add(link.suspectId);
  }

  const result: Record<string, ClueCrossReference> = {};
  for (const clue of caseView.clues) {
    result[clue.id] = {
      clueId: clue.id,
      alibiOverlapSuspectIds: [...(overlapByClue.get(clue.id) ?? [])],
      verifiedSuspectIds: [...(verifiedByClue.get(clue.id) ?? [])],
      pinnedSuspectIds: [...(pinnedByClue.get(clue.id) ?? [])],
    };
  }
  return result;
}
