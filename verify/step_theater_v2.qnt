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
  var staleWritesBlocked: int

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
    staleWritesBlocked' = 0,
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
      staleWritesBlocked' = staleWritesBlocked,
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
      staleWritesBlocked' = staleWritesBlocked,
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
      staleWritesBlocked' = staleWritesBlocked,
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
      staleWritesBlocked' = staleWritesBlocked,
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
    staleWritesBlocked' = staleWritesBlocked,
  }

  // Input-parameterized accusation matching production gradeAccusation:
  // outcome is computed deterministically from (accusedCulprit, submittedClues ∩ unlockedClues).
  action accuse = {
    nondet accusedCulprit = oneOf(Set(true, false))
    nondet submittedClues = oneOf(Set(Set(), Set(1), Set(2), Set(3), Set(4), Set(1, 3)))
    val validSubmitted = submittedClues.intersect(unlockedClues)
    val hasCovered = validSubmitted.contains(1) or validSubmitted.contains(PuzzleRewardClue)
    val computedOutcome =
      if (accusedCulprit and hasCovered) "solved"
      else if (accusedCulprit or hasCovered) "partial"
      else "cold_case"
    all {
      not(verdictSealed),
      turn' = turn,
      outcome' = computedOutcome,
      verdictSealed' = true,
      unlockedClues' = unlockedClues,
      puzzleSolved' = puzzleSolved,
      verifiedContradictions' = verifiedContradictions,
      composure' = composure,
      presentedClueId' = presentedClueId,
      clientVisibleSecrets' = Set("hiddenTruth"),
      staleWritesBlocked' = staleWritesBlocked,
    }
  }

  // Models an adversarial late/concurrent tab write arriving at saveSessionWithResult()
  // and getting blocked by the monotonic storage CAS guard.
  action concurrentStaleWriteCAS = {
    nondet staleTurn = oneOf(Set(0, 1, 2, 3, 4))
    nondet stalePuzzle = oneOf(Set(true, false))
    val isStale = verdictSealed or (staleTurn < turn) or (puzzleSolved and not(stalePuzzle))
    all {
      isStale,
      turn' = turn,
      unlockedClues' = unlockedClues,
      puzzleSolved' = puzzleSolved,
      verifiedContradictions' = verifiedContradictions,
      composure' = composure,
      presentedClueId' = presentedClueId,
      outcome' = outcome,
      verdictSealed' = verdictSealed,
      clientVisibleSecrets' = clientVisibleSecrets,
      staleWritesBlocked' = staleWritesBlocked + 1,
    }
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
    staleWritesBlocked' = staleWritesBlocked,
  }

  action step = any {
    adversarialLlmUnlock,
    adversarialClientPresent,
    adversarialLlmContradiction,
    adversarialLlmComposure,
    solvePuzzle,
    accuse,
    concurrentStaleWriteCAS,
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
  val invSolvedRequiresEvidence =
    (outcome == "solved") implies (unlockedClues.contains(1) or unlockedClues.contains(PuzzleRewardClue))

  val invAll = and(
    invPuzzleGate,
    invPresentedUnlocked,
    invContradictionRequiresUnlockedClue,
    invComposureBounds,
    invTurnBounds,
    invSecretIsolation,
    invVerdictTerminal,
    invSolvedRequiresEvidence
  )

  // Expected-failure reachability witnesses: each becomes false only after
  // the corresponding concrete state is genuinely reached.
  val witnessNoSolved = outcome != "solved"
  val witnessNoPartial = outcome != "partial"
  val witnessNoColdCase = outcome != "cold_case"
  val witnessNoPuzzleSolved = not(puzzleSolved)
  val witnessNoStaleBlocked = staleWritesBlocked == 0
}
