// Phase 1/2 mutation witness for the Continuity Guard & secret-isolation bugs
// that existed before hardening: a client could present a locked clue and have
// it unlocked, the LLM could unlock the puzzle reward before puzzleSolved, and
// a buggy pre-verdict response could expose hiddenTruth to the client.
module step_theater_v1 {
  pure val PuzzleRewardClue = 3

  var unlockedClues: Set[int]
  var unlockSource: int -> str
  var puzzleSolved: bool
  var presentedClueId: int
  var verdictSealed: bool
  var clientVisibleSecrets: Set[str]

  action init = all {
    unlockedClues' = Set(1),
    unlockSource' = Map().put(1, "start").put(2, "locked").put(3, "locked"),
    puzzleSolved' = false,
    presentedClueId' = 0,
    verdictSealed' = false,
    clientVisibleSecrets' = Set(),
  }

  action adversarialClientPresentsLocked = {
    nondet clue = oneOf(Set(2, 3))
    all {
      not(unlockedClues.contains(clue)),
      presentedClueId' = clue,
      unlockedClues' = unlockedClues.union(Set(clue)),
      unlockSource' = unlockSource.put(clue, "client_present"),
      puzzleSolved' = puzzleSolved,
      verdictSealed' = verdictSealed,
      clientVisibleSecrets' = clientVisibleSecrets,
    }
  }

  action adversarialLlmUnlocksPuzzleReward = all {
    not(puzzleSolved),
    not(unlockedClues.contains(PuzzleRewardClue)),
    presentedClueId' = presentedClueId,
    unlockedClues' = unlockedClues.union(Set(PuzzleRewardClue)),
    unlockSource' = unlockSource.put(PuzzleRewardClue, "llm"),
    puzzleSolved' = false,
    verdictSealed' = verdictSealed,
    clientVisibleSecrets' = clientVisibleSecrets,
  }

  action buggyPreVerdictSecretLeak = all {
    not(verdictSealed),
    presentedClueId' = presentedClueId,
    unlockedClues' = unlockedClues,
    unlockSource' = unlockSource,
    puzzleSolved' = puzzleSolved,
    verdictSealed' = false,
    clientVisibleSecrets' = Set("hiddenTruth"),
  }

  action step = any {
    adversarialClientPresentsLocked,
    adversarialLlmUnlocksPuzzleReward,
    buggyPreVerdictSecretLeak,
  }

  val invNoClientAutoUnlock =
    unlockSource.get(2) != "client_present" and unlockSource.get(3) != "client_present"

  val invPuzzleRewardGate = unlockedClues.contains(PuzzleRewardClue) implies puzzleSolved

  val invSecretIsolation = not(verdictSealed) implies clientVisibleSecrets.size() == 0

  val invAll = and(invNoClientAutoUnlock, invPuzzleRewardGate, invSecretIsolation)
}
