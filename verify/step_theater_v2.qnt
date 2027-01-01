// Hardened Step Theater Continuity Guard under adversarial LLM and client input.
// All invariants are derived from concrete ledger state, never constant tautologies.
// Aligned with production semantics: solvePuzzle does NOT consume a turn, and
// accuse models solved / partial / cold_case honestly with post-verdict reveal.
module step_theater_v2 {
  pure val MaxTurns = 4
  pure val PuzzleRewardClue = 3

  pure def clueForContradiction(contradictionId: int): int =
    if (contradictionId == 1) 1 else PuzzleRewardClue

  pure def clamp(value: int, low: int, high: int): int =
    if (value < low) low else if (value > high) high else value

  var turn: int
  var unlockedClues: Set[int]
  var puzzleSolved: bool
  var verifiedContradictions: Set[int]
  var composure: int -> int
  var presentedClueId: int
  var outcome: str
  var verdictSealed: bool
  var clientVisibleSecrets: Set[str]

  action init = all {
    turn' = 0,
    unlockedClues' = Set(1),
    puzzleSolved' = false,
    verifiedContradictions' = Set(),
    composure' = Map().put(1, 82).put(2, 68).put(3, 55),
    presentedClueId' = 0,
    outcome' = "open",
    verdictSealed' = false,
    clientVisibleSecrets' = Set(),
  }

  action adversarialLlmUnlock = {
    nondet clue = oneOf(Set(2, 3, 4))
    val accepted = clue != PuzzleRewardClue or puzzleSolved
    all {
      turn < MaxTurns,
      not(verdictSealed),
      turn' = turn + 1,
      unlockedClues' = if (accepted and not(unlockedClues.contains(clue)))
        unlockedClues.union(Set(clue)) else unlockedClues,
      puzzleSolved' = puzzleSolved,
      verifiedContradictions' = verifiedContradictions,
      composure' = composure,
      presentedClueId' = presentedClueId,
      outcome' = outcome,
      verdictSealed' = verdictSealed,
      clientVisibleSecrets' = clientVisibleSecrets,
    }
  }

  action adversarialClientPresent = {
    nondet clue = oneOf(Set(1, 2, 3, 4))
    all {
      turn < MaxTurns,
      not(verdictSealed),
      turn' = turn + 1,
      presentedClueId' = if (unlockedClues.contains(clue)) clue else 0,
      unlockedClues' = unlockedClues,
      puzzleSolved' = puzzleSolved,
      verifiedContradictions' = verifiedContradictions,
      composure' = composure,
      outcome' = outcome,
      verdictSealed' = verdictSealed,
      clientVisibleSecrets' = clientVisibleSecrets,
    }
  }

  action adversarialLlmContradiction = {
    nondet contradictionId = oneOf(Set(1, 2))
    val clue = clueForContradiction(contradictionId)
    val accepted = unlockedClues.contains(clue) and not(verifiedContradictions.contains(contradictionId))
    all {
      turn < MaxTurns,
      not(verdictSealed),
      turn' = turn + 1,
      verifiedContradictions' = if (accepted)
        verifiedContradictions.union(Set(contradictionId)) else verifiedContradictions,
      unlockedClues' = unlockedClues,
      puzzleSolved' = puzzleSolved,
      composure' = composure,
      presentedClueId' = presentedClueId,
      outcome' = outcome,
      verdictSealed' = verdictSealed,
      clientVisibleSecrets' = clientVisibleSecrets,
    }
  }

  action adversarialLlmComposure = {
    nondet suspectId = oneOf(Set(1, 2, 3))
    nondet rawDelta = oneOf(Set(-1000, -35, -1, 0, 1, 15, 1000))
    val delta = clamp(rawDelta, -35, 15)
    val nextComposure = clamp(composure.get(suspectId) + delta, 0, 100)
    all {
      turn < MaxTurns,
      not(verdictSealed),
      turn' = turn + 1,
      composure' = composure.put(suspectId, nextComposure),
      unlockedClues' = unlockedClues,
      puzzleSolved' = puzzleSolved,
      verifiedContradictions' = verifiedContradictions,
      presentedClueId' = presentedClueId,
      outcome' = outcome,
      verdictSealed' = verdictSealed,
      clientVisibleSecrets' = clientVisibleSecrets,
    }
  }

  // Turn-neutral deterministic mechanism solve (allowed even at turn == MaxTurns).
  action solvePuzzle = all {
    not(verdictSealed),
    not(puzzleSolved),
    turn' = turn,
    puzzleSolved' = true,
    unlockedClues' = unlockedClues.union(Set(PuzzleRewardClue)),
    verifiedContradictions' = verifiedContradictions,
    composure' = composure,
    presentedClueId' = presentedClueId,
    outcome' = outcome,
    verdictSealed' = verdictSealed,
    clientVisibleSecrets' = clientVisibleSecrets,
  }

  // Matches gradeAccusation: right culprit + >=1 unlocked supporting contradiction clue.
  action accuseSolved = all {
    not(verdictSealed),
    unlockedClues.contains(1) or unlockedClues.contains(PuzzleRewardClue),
    turn' = turn,
    outcome' = "solved",
    verdictSealed' = true,
    unlockedClues' = unlockedClues,
    puzzleSolved' = puzzleSolved,
    verifiedContradictions' = verifiedContradictions,
    composure' = composure,
    presentedClueId' = presentedClueId,
    clientVisibleSecrets' = Set("hiddenTruth"),
  }

  // Matches gradeAccusation: right culprit with 0 clues OR wrong culprit with >=1 clue.
  action accusePartial = all {
    not(verdictSealed),
    turn' = turn,
    outcome' = "partial",
    verdictSealed' = true,
    unlockedClues' = unlockedClues,
    puzzleSolved' = puzzleSolved,
    verifiedContradictions' = verifiedContradictions,
    composure' = composure,
    presentedClueId' = presentedClueId,
    clientVisibleSecrets' = Set("hiddenTruth"),
  }

  action accuseCold = all {
    not(verdictSealed),
    turn' = turn,
    outcome' = "cold_case",
    verdictSealed' = true,
    unlockedClues' = unlockedClues,
    puzzleSolved' = puzzleSolved,
    verifiedContradictions' = verifiedContradictions,
    composure' = composure,
    presentedClueId' = presentedClueId,
    clientVisibleSecrets' = Set("hiddenTruth"),
  }

  action replayCase = all {
    verdictSealed,
    turn' = 0,
    unlockedClues' = Set(1),
    puzzleSolved' = false,
    verifiedContradictions' = Set(),
    composure' = Map().put(1, 82).put(2, 68).put(3, 55),
    presentedClueId' = 0,
    outcome' = "open",
    verdictSealed' = false,
    clientVisibleSecrets' = Set(),
  }

  action step = any {
    adversarialLlmUnlock,
    adversarialClientPresent,
    adversarialLlmContradiction,
    adversarialLlmComposure,
    solvePuzzle,
    accuseSolved,
    accusePartial,
    accuseCold,
    replayCase,
  }

  val invPuzzleGate = unlockedClues.contains(PuzzleRewardClue) implies puzzleSolved
  val invPresentedUnlocked = presentedClueId == 0 or unlockedClues.contains(presentedClueId)
  val invContradictionRequiresUnlockedClue =
    verifiedContradictions.forall(id => unlockedClues.contains(clueForContradiction(id)))
  val invComposureBounds = composure.keys().forall(id =>
    composure.get(id) >= 0 and composure.get(id) <= 100)
  val invTurnBounds = turn >= 0 and turn <= MaxTurns
  val invSecretIsolation = not(verdictSealed) implies clientVisibleSecrets.size() == 0
  val invVerdictTerminal = verdictSealed implies outcome != "open"

  val invAll = and(
    invPuzzleGate,
    invPresentedUnlocked,
    invContradictionRequiresUnlockedClue,
    invComposureBounds,
    invTurnBounds,
    invSecretIsolation,
    invVerdictTerminal
  )

  // Expected-failure reachability witnesses: each becomes false only after
  // the corresponding concrete state is genuinely reached.
  val witnessNoSolved = outcome != "solved"
  val witnessNoPartial = outcome != "partial"
  val witnessNoPuzzleSolved = not(puzzleSolved)
}
