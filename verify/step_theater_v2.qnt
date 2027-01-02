// Hardened Step Theater Continuity Guard + Two-Writer Expected-Revision Storage CAS.
// Includes independent raw-input accusation soundness (invAccuseExact, closes R3-07 & R4-M2),
// step-level monotonic preservation (invStepMonotonicity, closes R3-06), and explicit
// stale-revision rejection enforcement (invStaleRevisionMustReject + witnessNoStaleRevBlocked, closes R4-M1).
module step_theater_v2 {
  pure val MaxTurns = 4
  pure val MaxRevisions = 8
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
  var revision: int
  var accuseSubmittedCulprit: bool
  var accuseSubmittedClues: Set[int]
  var accuseUnlockedAtVerdict: Set[int]
  var writerKind: str
  var writerBaseRev: int
  var staleWritesBlocked: int
  var staleRevBlockedCount: int
  // Step-transition history for monotonic preservation & stale-revision rejection invariants:
  var prevTurn: int
  var prevPuzzleSolved: bool
  var prevVerdictSealed: bool
  var prevOutcome: str
  var prevRevision: int
  var prevWriterKind: str
  var prevWriterBaseRev: int
  var lastWasReplay: bool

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
    revision' = 1,
    accuseSubmittedCulprit' = false,
    accuseSubmittedClues' = Set(),
    accuseUnlockedAtVerdict' = Set(),
    writerKind' = "none",
    writerBaseRev' = 0,
    staleWritesBlocked' = 0,
    staleRevBlockedCount' = 0,
    prevTurn' = 0,
    prevPuzzleSolved' = false,
    prevVerdictSealed' = false,
    prevOutcome' = "open",
    prevRevision' = 1,
    prevWriterKind' = "none",
    prevWriterBaseRev' = 0,
    lastWasReplay' = true,
  }

  action adversarialLlmUnlock = {
    nondet clue = oneOf(Set(2, 3, 4))
    val accepted = clue != PuzzleRewardClue or puzzleSolved
    all {
      turn < MaxTurns,
      revision < MaxRevisions,
      not(verdictSealed),
      turn' = turn + 1,
      revision' = revision + 1,
      unlockedClues' = if (accepted and not(unlockedClues.contains(clue)))
        unlockedClues.union(Set(clue)) else unlockedClues,
      puzzleSolved' = puzzleSolved,
      verifiedContradictions' = verifiedContradictions,
      composure' = composure,
      presentedClueId' = presentedClueId,
      outcome' = outcome,
      verdictSealed' = verdictSealed,
      clientVisibleSecrets' = clientVisibleSecrets,
      accuseSubmittedCulprit' = accuseSubmittedCulprit,
      accuseSubmittedClues' = accuseSubmittedClues,
      accuseUnlockedAtVerdict' = accuseUnlockedAtVerdict,
      writerKind' = writerKind,
      writerBaseRev' = writerBaseRev,
      staleWritesBlocked' = staleWritesBlocked,
      staleRevBlockedCount' = staleRevBlockedCount,
      prevTurn' = turn,
      prevPuzzleSolved' = puzzleSolved,
      prevVerdictSealed' = verdictSealed,
      prevOutcome' = outcome,
      prevRevision' = revision,
      prevWriterKind' = writerKind,
      prevWriterBaseRev' = writerBaseRev,
      lastWasReplay' = false,
    }
  }

  action adversarialClientPresent = {
    nondet clue = oneOf(Set(1, 2, 3, 4))
    all {
      turn < MaxTurns,
      revision < MaxRevisions,
      not(verdictSealed),
      turn' = turn + 1,
      revision' = revision + 1,
      presentedClueId' = if (unlockedClues.contains(clue)) clue else 0,
      unlockedClues' = unlockedClues,
      puzzleSolved' = puzzleSolved,
      verifiedContradictions' = verifiedContradictions,
      composure' = composure,
      outcome' = outcome,
      verdictSealed' = verdictSealed,
      clientVisibleSecrets' = clientVisibleSecrets,
      accuseSubmittedCulprit' = accuseSubmittedCulprit,
      accuseSubmittedClues' = accuseSubmittedClues,
      accuseUnlockedAtVerdict' = accuseUnlockedAtVerdict,
      writerKind' = writerKind,
      writerBaseRev' = writerBaseRev,
      staleWritesBlocked' = staleWritesBlocked,
      staleRevBlockedCount' = staleRevBlockedCount,
      prevTurn' = turn,
      prevPuzzleSolved' = puzzleSolved,
      prevVerdictSealed' = verdictSealed,
      prevOutcome' = outcome,
      prevRevision' = revision,
      prevWriterKind' = writerKind,
      prevWriterBaseRev' = writerBaseRev,
      lastWasReplay' = false,
    }
  }

  action adversarialLlmContradiction = {
    nondet contradictionId = oneOf(Set(1, 2))
    val clue = clueForContradiction(contradictionId)
    val accepted = unlockedClues.contains(clue) and not(verifiedContradictions.contains(contradictionId))
    all {
      turn < MaxTurns,
      revision < MaxRevisions,
      not(verdictSealed),
      turn' = turn + 1,
      revision' = revision + 1,
      verifiedContradictions' = if (accepted)
        verifiedContradictions.union(Set(contradictionId)) else verifiedContradictions,
      unlockedClues' = unlockedClues,
      puzzleSolved' = puzzleSolved,
      composure' = composure,
      presentedClueId' = presentedClueId,
      outcome' = outcome,
      verdictSealed' = verdictSealed,
      clientVisibleSecrets' = clientVisibleSecrets,
      accuseSubmittedCulprit' = accuseSubmittedCulprit,
      accuseSubmittedClues' = accuseSubmittedClues,
      accuseUnlockedAtVerdict' = accuseUnlockedAtVerdict,
      writerKind' = writerKind,
      writerBaseRev' = writerBaseRev,
      staleWritesBlocked' = staleWritesBlocked,
      staleRevBlockedCount' = staleRevBlockedCount,
      prevTurn' = turn,
      prevPuzzleSolved' = puzzleSolved,
      prevVerdictSealed' = verdictSealed,
      prevOutcome' = outcome,
      prevRevision' = revision,
      prevWriterKind' = writerKind,
      prevWriterBaseRev' = writerBaseRev,
      lastWasReplay' = false,
    }
  }

  action adversarialLlmComposure = {
    nondet suspectId = oneOf(Set(1, 2, 3))
    nondet rawDelta = oneOf(Set(-1000, -35, -1, 0, 1, 15, 1000))
    val delta = clamp(rawDelta, -35, 15)
    val nextComposure = clamp(composure.get(suspectId) + delta, 0, 100)
    all {
      turn < MaxTurns,
      revision < MaxRevisions,
      not(verdictSealed),
      turn' = turn + 1,
      revision' = revision + 1,
      composure' = composure.put(suspectId, nextComposure),
      unlockedClues' = unlockedClues,
      puzzleSolved' = puzzleSolved,
      verifiedContradictions' = verifiedContradictions,
      presentedClueId' = presentedClueId,
      outcome' = outcome,
      verdictSealed' = verdictSealed,
      clientVisibleSecrets' = clientVisibleSecrets,
      accuseSubmittedCulprit' = accuseSubmittedCulprit,
      accuseSubmittedClues' = accuseSubmittedClues,
      accuseUnlockedAtVerdict' = accuseUnlockedAtVerdict,
      writerKind' = writerKind,
      writerBaseRev' = writerBaseRev,
      staleWritesBlocked' = staleWritesBlocked,
      staleRevBlockedCount' = staleRevBlockedCount,
      prevTurn' = turn,
      prevPuzzleSolved' = puzzleSolved,
      prevVerdictSealed' = verdictSealed,
      prevOutcome' = outcome,
      prevRevision' = revision,
      prevWriterKind' = writerKind,
      prevWriterBaseRev' = writerBaseRev,
      lastWasReplay' = false,
    }
  }

  // Turn-neutral deterministic mechanism solve (allowed even at turn == MaxTurns).
  action solvePuzzle = all {
    not(verdictSealed),
    not(puzzleSolved),
    revision < MaxRevisions,
    turn' = turn,
    revision' = revision + 1,
    puzzleSolved' = true,
    unlockedClues' = unlockedClues.union(Set(PuzzleRewardClue)),
    verifiedContradictions' = verifiedContradictions,
    composure' = composure,
    presentedClueId' = presentedClueId,
    outcome' = outcome,
    verdictSealed' = verdictSealed,
    clientVisibleSecrets' = clientVisibleSecrets,
    accuseSubmittedCulprit' = accuseSubmittedCulprit,
    accuseSubmittedClues' = accuseSubmittedClues,
    accuseUnlockedAtVerdict' = accuseUnlockedAtVerdict,
    writerKind' = writerKind,
    writerBaseRev' = writerBaseRev,
    staleWritesBlocked' = staleWritesBlocked,
    staleRevBlockedCount' = staleRevBlockedCount,
    prevTurn' = turn,
    prevPuzzleSolved' = puzzleSolved,
    prevVerdictSealed' = verdictSealed,
    prevOutcome' = outcome,
    prevRevision' = revision,
    prevWriterKind' = writerKind,
    prevWriterBaseRev' = writerBaseRev,
    lastWasReplay' = false,
  }

  // Records RAW submittedClues and unlockedClues so invAccuseExact independently
  // recomputes coverage without sharing intermediate filtered sets (closes R4-M2).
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
      revision < MaxRevisions,
      turn' = turn,
      revision' = revision + 1,
      outcome' = computedOutcome,
      verdictSealed' = true,
      accuseSubmittedCulprit' = accusedCulprit,
      accuseSubmittedClues' = submittedClues,
      accuseUnlockedAtVerdict' = unlockedClues,
      unlockedClues' = unlockedClues,
      puzzleSolved' = puzzleSolved,
      verifiedContradictions' = verifiedContradictions,
      composure' = composure,
      presentedClueId' = presentedClueId,
      clientVisibleSecrets' = Set("hiddenTruth"),
      writerKind' = writerKind,
      writerBaseRev' = writerBaseRev,
      staleWritesBlocked' = staleWritesBlocked,
      staleRevBlockedCount' = staleRevBlockedCount,
      prevTurn' = turn,
      prevPuzzleSolved' = puzzleSolved,
      prevVerdictSealed' = verdictSealed,
      prevOutcome' = outcome,
      prevRevision' = revision,
      prevWriterKind' = writerKind,
      prevWriterBaseRev' = writerBaseRev,
      lastWasReplay' = false,
    }
  }

  // Second concurrent tab snapshots revision before an async request.
  action startConcurrentWriter = {
    nondet kind = oneOf(Set("turn", "accuse_partial"))
    all {
      writerKind == "none",
      not(verdictSealed),
      writerKind' = kind,
      writerBaseRev' = revision,
      turn' = turn,
      unlockedClues' = unlockedClues,
      puzzleSolved' = puzzleSolved,
      verifiedContradictions' = verifiedContradictions,
      composure' = composure,
      presentedClueId' = presentedClueId,
      outcome' = outcome,
      verdictSealed' = verdictSealed,
      clientVisibleSecrets' = clientVisibleSecrets,
      revision' = revision,
      accuseSubmittedCulprit' = accuseSubmittedCulprit,
      accuseSubmittedClues' = accuseSubmittedClues,
      accuseUnlockedAtVerdict' = accuseUnlockedAtVerdict,
      staleWritesBlocked' = staleWritesBlocked,
      staleRevBlockedCount' = staleRevBlockedCount,
      prevTurn' = turn,
      prevPuzzleSolved' = puzzleSolved,
      prevVerdictSealed' = verdictSealed,
      prevOutcome' = outcome,
      prevRevision' = revision,
      prevWriterKind' = writerKind,
      prevWriterBaseRev' = writerBaseRev,
      lastWasReplay' = false,
    }
  }

  // Second concurrent tab attempts atomic expectedRevision CAS commit.
  action commitConcurrentWriterCAS = {
    val staleRev = writerBaseRev != revision
    val conflicted =
      staleRev or verdictSealed or revision >= MaxRevisions or
      (writerKind == "turn" and turn >= MaxTurns)
    all {
      writerKind != "none",
      writerKind' = "none",
      writerBaseRev' = 0,
      turn' = if (not(conflicted) and writerKind == "turn") turn + 1 else turn,
      revision' = if (conflicted) revision else revision + 1,
      outcome' = if (not(conflicted) and writerKind == "accuse_partial") "partial" else outcome,
      verdictSealed' = if (not(conflicted) and writerKind == "accuse_partial") true else verdictSealed,
      accuseSubmittedCulprit' = if (not(conflicted) and writerKind == "accuse_partial") true else accuseSubmittedCulprit,
      accuseSubmittedClues' = if (not(conflicted) and writerKind == "accuse_partial") Set() else accuseSubmittedClues,
      accuseUnlockedAtVerdict' = if (not(conflicted) and writerKind == "accuse_partial") unlockedClues else accuseUnlockedAtVerdict,
      clientVisibleSecrets' = if (not(conflicted) and writerKind == "accuse_partial") Set("hiddenTruth") else clientVisibleSecrets,
      staleWritesBlocked' = if (conflicted) staleWritesBlocked + 1 else staleWritesBlocked,
      staleRevBlockedCount' = if (staleRev) staleRevBlockedCount + 1 else staleRevBlockedCount,
      unlockedClues' = unlockedClues,
      puzzleSolved' = puzzleSolved,
      verifiedContradictions' = verifiedContradictions,
      composure' = composure,
      presentedClueId' = presentedClueId,
      prevTurn' = turn,
      prevPuzzleSolved' = puzzleSolved,
      prevVerdictSealed' = verdictSealed,
      prevOutcome' = outcome,
      prevRevision' = revision,
      prevWriterKind' = writerKind,
      prevWriterBaseRev' = writerBaseRev,
      lastWasReplay' = false,
    }
  }

  action replayCase = all {
    verdictSealed,
    writerKind == "none",
    turn' = 0,
    unlockedClues' = Set(1),
    puzzleSolved' = false,
    verifiedContradictions' = Set(),
    composure' = Map().put(1, 82).put(2, 68).put(3, 55),
    presentedClueId' = 0,
    outcome' = "open",
    verdictSealed' = false,
    clientVisibleSecrets' = Set(),
    revision' = 1,
    accuseSubmittedCulprit' = false,
    accuseSubmittedClues' = Set(),
    accuseUnlockedAtVerdict' = Set(),
    writerKind' = "none",
    writerBaseRev' = 0,
    staleWritesBlocked' = staleWritesBlocked,
    staleRevBlockedCount' = staleRevBlockedCount,
    prevTurn' = turn,
    prevPuzzleSolved' = puzzleSolved,
    prevVerdictSealed' = verdictSealed,
    prevOutcome' = outcome,
    prevRevision' = revision,
    prevWriterKind' = writerKind,
    prevWriterBaseRev' = writerBaseRev,
    lastWasReplay' = true,
  }

  action step = any {
    adversarialLlmUnlock,
    adversarialClientPresent,
    adversarialLlmContradiction,
    adversarialLlmComposure,
    solvePuzzle,
    accuse,
    startConcurrentWriter,
    commitConcurrentWriterCAS,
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

  // Independent biconditional accusation soundness computed directly from raw
  // submittedClues intersected with unlockedClues at verdict time (closes R3-07 & R4-M2).
  val invAccuseExact = {
    val validAtVerdict = accuseSubmittedClues.intersect(accuseUnlockedAtVerdict)
    val independentCovered = validAtVerdict.contains(1) or validAtVerdict.contains(PuzzleRewardClue)
    verdictSealed implies and(
      (outcome == "solved") == (accuseSubmittedCulprit and independentCovered),
      (outcome == "partial") ==
        ((accuseSubmittedCulprit and not(independentCovered)) or
         (not(accuseSubmittedCulprit) and independentCovered)),
      (outcome == "cold_case") == (not(accuseSubmittedCulprit) and not(independentCovered))
    )
  }

  // Step-level monotonic preservation across concurrent writers (closes R3-06).
  val invStepMonotonicity =
    not(lastWasReplay) implies and(
      prevVerdictSealed implies (verdictSealed and outcome == prevOutcome),
      turn >= prevTurn,
      prevPuzzleSolved implies puzzleSolved,
      revision >= prevRevision
    )

  // Explicit stale-revision rejection enforcement (closes R4-M1).
  val invStaleRevisionMustReject =
    (not(lastWasReplay) and prevWriterKind != "none" and writerKind == "none" and prevWriterBaseRev != prevRevision) implies and(
      turn == prevTurn,
      revision == prevRevision,
      verdictSealed == prevVerdictSealed,
      outcome == prevOutcome,
      puzzleSolved == prevPuzzleSolved
    )

  val invAll = and(
    invPuzzleGate,
    invPresentedUnlocked,
    invContradictionRequiresUnlockedClue,
    invComposureBounds,
    invTurnBounds,
    invSecretIsolation,
    invVerdictTerminal,
    invAccuseExact,
    invStepMonotonicity,
    invStaleRevisionMustReject
  )

  // Expected-failure reachability witnesses: each becomes false only after
  // the corresponding concrete state is genuinely reached.
  val witnessNoSolved = outcome != "solved"
  val witnessNoPartial = outcome != "partial"
  val witnessNoColdCase = outcome != "cold_case"
  val witnessNoPuzzleSolved = not(puzzleSolved)
  val witnessNoStaleBlocked = staleWritesBlocked == 0
  val witnessNoStaleRevBlocked = staleRevBlockedCount == 0
}
