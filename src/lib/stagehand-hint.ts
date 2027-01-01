import type { PublicCaseView, SessionLedger } from "./schema";

export interface StagehandHint {
  title: string;
  whisper: string;
}

export function isPuzzleAvailable(caseView: PublicCaseView, ledger: SessionLedger): boolean {
  if (ledger.puzzleSolved || ledger.verdict) return false;
  if (!ledger.unlockedClueIds.includes(caseView.puzzle.hintClueId)) return false;
  return ledger.turn >= 2 || ledger.history.some((entry) => entry.beat.puzzleTriggered);
}

export function getStagehandHint(caseView: PublicCaseView, ledger: SessionLedger): StagehandHint {
  if (ledger.verdict) {
    return {
      title: "The curtain has fallen",
      whisper: "The verdict is sealed. Replay the episode to try a different reading of the evidence.",
    };
  }

  if (ledger.verifiedContradictionIds.length >= 2) {
    return {
      title: "The board is blotted with crimson",
      whisper: "Two contradictions are proven. If the timeline holds together, make your final accusation.",
    };
  }

  if (ledger.turn === 0) {
    const suspect = caseView.suspects[0];
    const clue = caseView.clues[0];
    return {
      title: "Read the room",
      whisper:
        suspect && clue
          ? `Begin with ${suspect.name}'s public alibi, then compare it with “${clue.title}”.`
          : "Begin with a public alibi, then compare it with the earliest unlocked clue.",
    };
  }

  const hintClue = caseView.clues.find((clue) => clue.id === caseView.puzzle.hintClueId);
  if (hintClue && isPuzzleAvailable(caseView, ledger)) {
    return {
      title: "A mechanism waits",
      whisper: `The ${caseView.puzzle.title} is ready. Re-read “${hintClue.title}”; its answer is printed in the evidence, not guessed.`,
    };
  }

  const unexaminedSuspect = caseView.suspects.find(
    (suspect) => !ledger.statements.some((statement) => statement.suspectId === suspect.id),
  );
  if (unexaminedSuspect) {
    return {
      title: "An unexamined alibi",
      whisper: `${unexaminedSuspect.name} has not given a statement. Ask them to account for their timeline.`,
    };
  }

  const unpresentedClue = caseView.clues.find(
    (clue) => !ledger.history.some((entry) => entry.presentedClueId === clue.id),
  );
  if (unpresentedClue) {
    return {
      title: "A loose thread",
      whisper: `“${unpresentedClue.title}” has not been presented. Put it to a suspect and listen for a timeline that does not match.`,
    };
  }

  if (ledger.verifiedContradictionIds.length === 1) {
    return {
      title: "One thread is crimson",
      whisper: "You have one proven contradiction. Re-check the remaining statements and pin a second thread before accusing.",
    };
  }

  const suspect = [...caseView.suspects].sort(
    (left, right) =>
      (ledger.suspectComposure[left.id] ?? left.initialComposure) -
      (ledger.suspectComposure[right.id] ?? right.initialComposure),
  )[0];

  return {
    title: "Cross-examine the clock",
    whisper: suspect
      ? `${suspect.name} is holding the timeline together. Press them on the exact minute their alibi depends on.`
      : "Compare the statements against the clue that fixes an exact time.",
  };
}

export function shouldIlluminateWhisper(ledger: SessionLedger): boolean {
  if (ledger.verdict || ledger.puzzleSolved || ledger.turn < 3) return false;
  const recentTurns = ledger.history.filter(
    (entry) => entry.turn > ledger.turn - 3 && entry.turn <= ledger.turn,
  );
  const madeProgress = recentTurns.some(
    (entry) =>
      entry.beat.unlockedClueIds.length > 0 ||
      Boolean(entry.beat.contradictionVerified) ||
      Boolean(entry.beat.recordedStatement),
  );
  return !madeProgress;
}
