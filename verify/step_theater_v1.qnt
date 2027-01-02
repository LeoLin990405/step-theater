// Phase 1/2/10 mutation witness for the Continuity Guard, secret-isolation, and
// pre-CAS concurrent-tab storage bugs: a client could present a locked clue and
// have it unlocked, the LLM could unlock the puzzle reward before puzzleSolved,
// a buggy pre-verdict response could expose hiddenTruth, and an unguarded late
// response from a second tab/mount could overwrite a sealed verdict.
module step_theater_v1 {
  pure val PuzzleRewardClue = 3

  var unlockedClues: Set[int]
  var unlockSource: int -> str
  var puzzleSolved: bool
  var presentedClueId: int
  var verdictSealed: bool
  var verdictErased: bool
  var clientVisibleSecrets: Set[str]

  action init = all {
    unlockedClues' = Set(1),
    unlockSource' = Map().put(1, "start").put(2, "locked").put(3, "locked"),
    puzzleSolved' = false,
    presentedClueId' = 0,
    verdictSealed' = false,
    verdictErased' = false,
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
      verdictErased' = verdictErased,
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
    verdictErased' = verdictErased,
    clientVisibleSecrets' = clientVisibleSecrets,
  }

  action buggyPreVerdictSecretLeak = all {
    not(verdictSealed),
    presentedClueId' = presentedClueId,
    unlockedClues' = unlockedClues,
    unlockSource' = unlockSource,
    puzzleSolved' = puzzleSolved,
    verdictSealed' = false,
    verdictErased' = verdictErased,
    clientVisibleSecrets' = Set("hiddenTruth"),
  }

  action sealVerdict = all {
    not(verdictSealed),
    presentedClueId' = presentedClueId,
    unlockedClues' = unlockedClues,
    unlockSource' = unlockSource,
    puzzleSolved' = puzzleSolved,
    verdictSealed' = true,
    verdictErased' = verdictErased,
    clientVisibleSecrets' = Set("hiddenTruth"),
  }

  // Models the Round-2 pre-CAS bug: a late response from an unmounted StageShell
  // or second tab overwrites a sealed verdict with a stale pre-verdict snapshot.
  action buggyStaleTabOverwritesVerdict = all {
    verdictSealed,
    presentedClueId' = presentedClueId,
    unlockedClues' = unlockedClues,
    unlockSource' = unlockSource,
    puzzleSolved' = puzzleSolved,
    verdictSealed' = false,
    verdictErased' = true,
    clientVisibleSecrets' = Set(),
  }

  action step = any {
    adversarialClientPresentsLocked,
    adversarialLlmUnlocksPuzzleReward,
    buggyPreVerdictSecretLeak,
    sealVerdict,
    buggyStaleTabOverwritesVerdict,
  }

  val invNoClientAutoUnlock =
    unlockSource.get(2) != "client_present" and unlockSource.get(3) != "client_present"

  val invPuzzleRewardGate = unlockedClues.contains(PuzzleRewardClue) implies puzzleSolved

  val invSecretIsolation = not(verdictSealed) implies clientVisibleSecrets.size() == 0

  val invVerdictIrreversible = not(verdictErased)

  val invAll = and(
    invNoClientAutoUnlock,
    invPuzzleRewardGate,
    invSecretIsolation,
    invVerdictIrreversible
  )
}
