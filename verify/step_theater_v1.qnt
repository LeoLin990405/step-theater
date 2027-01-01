// Phase 1/2 mutation witness for the two Continuity Guard bugs that existed
// before hardening: a client could present a locked clue and have it unlocked,
// and the LLM could unlock the puzzle reward before the puzzle was solved.
module step_theater_v1 {
  pure val PuzzleRewardClue = 3

  var unlockedClues: Set[int]
  var unlockSource: int -> str
  var puzzleSolved: bool
  var presentedClueId: int

  action init = all {
    unlockedClues' = Set(1),
    unlockSource' = Map().put(1, "start").put(2, "locked").put(3, "locked"),
    puzzleSolved' = false,
    presentedClueId' = 0,
  }

  action adversarialClientPresentsLocked = {
    nondet clue = oneOf(Set(2, 3))
    all {
      not(unlockedClues.contains(clue)),
      presentedClueId' = clue,
      unlockedClues' = unlockedClues.union(Set(clue)),
      unlockSource' = unlockSource.put(clue, "client_present"),
      puzzleSolved' = puzzleSolved,
    }
  }

  action adversarialLlmUnlocksPuzzleReward = all {
    not(puzzleSolved),
    not(unlockedClues.contains(PuzzleRewardClue)),
    presentedClueId' = presentedClueId,
    unlockedClues' = unlockedClues.union(Set(PuzzleRewardClue)),
    unlockSource' = unlockSource.put(PuzzleRewardClue, "llm"),
    puzzleSolved' = false,
  }

  action step = any {
    adversarialClientPresentsLocked,
    adversarialLlmUnlocksPuzzleReward,
  }

  val invNoClientAutoUnlock =
    unlockSource.get(2) != "client_present" and unlockSource.get(3) != "client_present"

  val invPuzzleRewardGate = unlockedClues.contains(PuzzleRewardClue) implies puzzleSolved

  val invAll = and(invNoClientAutoUnlock, invPuzzleRewardGate)
}
