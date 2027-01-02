----------------------------- MODULE StepTheater -----------------------------
EXTENDS Integers, FiniteSets

MaxTurns == 3
ClueIds == {"c1", "c2", "c3", "c4"}
SuspectIds == {"s1", "s2", "s3"}
ContradictionIds == {"k1", "k2"}
DeltaSamples == {-1000, -35, -1, 0, 1, 15, 1000}
PuzzleReward == "c3"

InitComposure ==
  [s \in SuspectIds |->
    CASE s = "s1" -> 82
      [] s = "s2" -> 68
      [] OTHER -> 55]

Clamp(x, low, high) ==
  IF x < low THEN low ELSE IF x > high THEN high ELSE x

ContradictionClue(contradictionId) ==
  IF contradictionId = "k1" THEN "c1" ELSE PuzzleReward

VARIABLES turn, unlockedClues, puzzleSolved, verifiedContradictions,
          composure, presentedClueId, outcome, verdictSealed,
          clientVisibleSecrets, staleBlockedCount

vars == <<turn, unlockedClues, puzzleSolved, verifiedContradictions,
          composure, presentedClueId, outcome, verdictSealed,
          clientVisibleSecrets, staleBlockedCount>>

Init ==
  /\ turn = 0
  /\ unlockedClues = {"c1"}
  /\ puzzleSolved = FALSE
  /\ verifiedContradictions = {}
  /\ composure = InitComposure
  /\ presentedClueId = ""
  /\ outcome = "open"
  /\ verdictSealed = FALSE
  /\ clientVisibleSecrets = {}
  /\ staleBlockedCount = 0

AdversarialLlmUnlock ==
  \E clue \in ClueIds \ {"c1"} :
    /\ turn < MaxTurns
    /\ ~verdictSealed
    /\ turn' = turn + 1
    /\ unlockedClues' =
         IF (clue # PuzzleReward \/ puzzleSolved) /\ clue \notin unlockedClues
         THEN unlockedClues \cup {clue}
         ELSE unlockedClues
    /\ UNCHANGED <<puzzleSolved, verifiedContradictions, composure,
                   presentedClueId, outcome, verdictSealed,
                   clientVisibleSecrets, staleBlockedCount>>

AdversarialClientPresent ==
  \E clue \in ClueIds :
    /\ turn < MaxTurns
    /\ ~verdictSealed
    /\ turn' = turn + 1
    /\ presentedClueId' = IF clue \in unlockedClues THEN clue ELSE ""
    /\ UNCHANGED <<unlockedClues, puzzleSolved, verifiedContradictions,
                   composure, outcome, verdictSealed, clientVisibleSecrets,
                   staleBlockedCount>>

AdversarialLlmContradiction ==
  \E contradictionId \in ContradictionIds :
    LET clue == ContradictionClue(contradictionId)
    IN /\ turn < MaxTurns
       /\ ~verdictSealed
       /\ turn' = turn + 1
       /\ verifiedContradictions' =
            IF clue \in unlockedClues /\
               contradictionId \notin verifiedContradictions
            THEN verifiedContradictions \cup {contradictionId}
            ELSE verifiedContradictions
       /\ UNCHANGED <<unlockedClues, puzzleSolved, composure,
                      presentedClueId, outcome, verdictSealed,
                      clientVisibleSecrets, staleBlockedCount>>

AdversarialLlmComposure ==
  \E suspectId \in SuspectIds, rawDelta \in DeltaSamples :
    /\ turn < MaxTurns
    /\ ~verdictSealed
    /\ turn' = turn + 1
    /\ composure' =
         [composure EXCEPT
           ![suspectId] = Clamp(composure[suspectId] +
                                Clamp(rawDelta, -35, 15), 0, 100)]
    /\ UNCHANGED <<unlockedClues, puzzleSolved, verifiedContradictions,
                   presentedClueId, outcome, verdictSealed,
                   clientVisibleSecrets, staleBlockedCount>>

\* Turn-neutral deterministic puzzle solve (allowed even when turn = MaxTurns).
SolvePuzzle ==
  /\ ~verdictSealed
  /\ ~puzzleSolved
  /\ puzzleSolved' = TRUE
  /\ unlockedClues' = unlockedClues \cup {PuzzleReward}
  /\ UNCHANGED <<turn, verifiedContradictions, composure, presentedClueId,
                 outcome, verdictSealed, clientVisibleSecrets,
                 staleBlockedCount>>

\* Input-parameterized accusation matching production gradeAccusation:
\* outcome is computed deterministically from (accusedCulprit, submittedClues \cap unlockedClues)
\* rather than chosen directly by separate outcome actions.
Accuse ==
  \E accusedCulprit \in BOOLEAN, submittedClues \in SUBSET ClueIds :
    LET validSubmitted == submittedClues \cap unlockedClues
        covered == { k \in ContradictionIds : ContradictionClue(k) \in validSubmitted }
        computedOutcome ==
          IF accusedCulprit /\ covered # {} THEN "solved"
          ELSE IF accusedCulprit \/ covered # {} THEN "partial"
          ELSE "cold_case"
    IN /\ ~verdictSealed
       /\ outcome' = computedOutcome
       /\ verdictSealed' = TRUE
       /\ clientVisibleSecrets' = {"hiddenTruth"}
       /\ UNCHANGED <<turn, unlockedClues, puzzleSolved, verifiedContradictions,
                      composure, presentedClueId, staleBlockedCount>>

\* Models an adversarial late/concurrent tab write arriving at saveSessionWithResult()
\* with an arbitrary snapshot (staleTurn, stalePuzzle, staleVerdict = FALSE):
\* the monotonic CAS guard rejects every regression of verdict, turn, or puzzleSolved.
ConcurrentStaleWriteCAS ==
  \E staleTurn \in 0..MaxTurns, stalePuzzle \in BOOLEAN :
    LET isStale ==
          verdictSealed \/ (staleTurn < turn) \/ (puzzleSolved /\ ~stalePuzzle)
    IN /\ isStale
       /\ staleBlockedCount < 1
       /\ staleBlockedCount' = 1
       /\ UNCHANGED <<turn, unlockedClues, puzzleSolved, verifiedContradictions,
                      composure, presentedClueId, outcome, verdictSealed,
                      clientVisibleSecrets>>

ReplayCase ==
  /\ verdictSealed
  /\ turn' = 0
  /\ unlockedClues' = {"c1"}
  /\ puzzleSolved' = FALSE
  /\ verifiedContradictions' = {}
  /\ composure' = InitComposure
  /\ presentedClueId' = ""
  /\ outcome' = "open"
  /\ verdictSealed' = FALSE
  /\ clientVisibleSecrets' = {}
  /\ staleBlockedCount' = 0

Next ==
  \/ AdversarialLlmUnlock
  \/ AdversarialClientPresent
  \/ AdversarialLlmContradiction
  \/ AdversarialLlmComposure
  \/ SolvePuzzle
  \/ Accuse
  \/ ConcurrentStaleWriteCAS
  \/ ReplayCase

Spec == Init /\ [][Next]_vars

InvSecretIsolation == (~verdictSealed) => (clientVisibleSecrets = {})

InvPuzzleGate == PuzzleReward \in unlockedClues => puzzleSolved

InvComposureBounds ==
  \A suspectId \in SuspectIds : composure[suspectId] \in 0..100

InvTurnBounds == turn \in 0..MaxTurns

InvContradictionRequiresUnlockedClue ==
  \A contradictionId \in verifiedContradictions :
    ContradictionClue(contradictionId) \in unlockedClues

InvPresentedClueUnlocked ==
  presentedClueId = "" \/ presentedClueId \in unlockedClues

InvVerdictTerminal == verdictSealed => outcome # "open"

InvSolvedRequiresEvidence ==
  (outcome = "solved") => (\E k \in ContradictionIds : ContradictionClue(k) \in unlockedClues)

InvAll ==
  /\ InvSecretIsolation
  /\ InvPuzzleGate
  /\ InvComposureBounds
  /\ InvTurnBounds
  /\ InvContradictionRequiresUnlockedClue
  /\ InvPresentedClueUnlocked
  /\ InvVerdictTerminal
  /\ InvSolvedRequiresEvidence

=============================================================================
