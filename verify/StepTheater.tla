----------------------------- MODULE StepTheater -----------------------------
EXTENDS Integers, FiniteSets

MaxTurns == 3
MaxRevisions == 6
ClueIds == {"c1", "c2", "c3", "c4"}
SuspectIds == {"s1", "s2", "s3"}
ContradictionIds == {"k1", "k2"}
DeltaSamples == {-1000, -35, -1, 0, 1, 15, 1000}
PuzzleReward == "c3"
WriterKinds == {"none", "turn", "accuse_partial"}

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
          clientVisibleSecrets, revision, sessionEpoch,
          accuseSubmittedCulprit, accuseValidCovered,
          writerKind, writerBaseRev, staleBlockedCount

vars == <<turn, unlockedClues, puzzleSolved, verifiedContradictions,
          composure, presentedClueId, outcome, verdictSealed,
          clientVisibleSecrets, revision, sessionEpoch,
          accuseSubmittedCulprit, accuseValidCovered,
          writerKind, writerBaseRev, staleBlockedCount>>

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
  /\ revision = 1
  /\ sessionEpoch = 0
  /\ accuseSubmittedCulprit = FALSE
  /\ accuseValidCovered = FALSE
  /\ writerKind = "none"
  /\ writerBaseRev = 0
  /\ staleBlockedCount = 0

AdversarialLlmUnlock ==
  \E clue \in ClueIds \ {"c1"} :
    /\ turn < MaxTurns
    /\ revision < MaxRevisions
    /\ ~verdictSealed
    /\ turn' = turn + 1
    /\ revision' = revision + 1
    /\ unlockedClues' =
         IF (clue # PuzzleReward \/ puzzleSolved) /\ clue \notin unlockedClues
         THEN unlockedClues \cup {clue}
         ELSE unlockedClues
    /\ UNCHANGED <<puzzleSolved, verifiedContradictions, composure,
                   presentedClueId, outcome, verdictSealed,
                   clientVisibleSecrets, sessionEpoch,
                   accuseSubmittedCulprit, accuseValidCovered,
                   writerKind, writerBaseRev, staleBlockedCount>>

AdversarialClientPresent ==
  \E clue \in ClueIds :
    /\ turn < MaxTurns
    /\ revision < MaxRevisions
    /\ ~verdictSealed
    /\ turn' = turn + 1
    /\ revision' = revision + 1
    /\ presentedClueId' = IF clue \in unlockedClues THEN clue ELSE ""
    /\ UNCHANGED <<unlockedClues, puzzleSolved, verifiedContradictions,
                   composure, outcome, verdictSealed, clientVisibleSecrets,
                   sessionEpoch, accuseSubmittedCulprit, accuseValidCovered,
                   writerKind, writerBaseRev, staleBlockedCount>>

AdversarialLlmContradiction ==
  \E contradictionId \in ContradictionIds :
    LET clue == ContradictionClue(contradictionId)
    IN /\ turn < MaxTurns
       /\ revision < MaxRevisions
       /\ ~verdictSealed
       /\ turn' = turn + 1
       /\ revision' = revision + 1
       /\ verifiedContradictions' =
            IF clue \in unlockedClues /\
               contradictionId \notin verifiedContradictions
            THEN verifiedContradictions \cup {contradictionId}
            ELSE verifiedContradictions
       /\ UNCHANGED <<unlockedClues, puzzleSolved, composure,
                      presentedClueId, outcome, verdictSealed,
                      clientVisibleSecrets, sessionEpoch,
                      accuseSubmittedCulprit, accuseValidCovered,
                      writerKind, writerBaseRev, staleBlockedCount>>

AdversarialLlmComposure ==
  \E suspectId \in SuspectIds, rawDelta \in DeltaSamples :
    /\ turn < MaxTurns
    /\ revision < MaxRevisions
    /\ ~verdictSealed
    /\ turn' = turn + 1
    /\ revision' = revision + 1
    /\ composure' =
         [composure EXCEPT
           ![suspectId] = Clamp(composure[suspectId] +
                                Clamp(rawDelta, -35, 15), 0, 100)]
    /\ UNCHANGED <<unlockedClues, puzzleSolved, verifiedContradictions,
                   presentedClueId, outcome, verdictSealed,
                   clientVisibleSecrets, sessionEpoch,
                   accuseSubmittedCulprit, accuseValidCovered,
                   writerKind, writerBaseRev, staleBlockedCount>>

\* Turn-neutral deterministic puzzle solve (allowed even when turn = MaxTurns).
SolvePuzzle ==
  /\ ~verdictSealed
  /\ ~puzzleSolved
  /\ revision < MaxRevisions
  /\ puzzleSolved' = TRUE
  /\ revision' = revision + 1
  /\ unlockedClues' = unlockedClues \cup {PuzzleReward}
  /\ UNCHANGED <<turn, verifiedContradictions, composure, presentedClueId,
                 outcome, verdictSealed, clientVisibleSecrets, sessionEpoch,
                 accuseSubmittedCulprit, accuseValidCovered,
                 writerKind, writerBaseRev, staleBlockedCount>>

\* Input-parameterized accusation matching production gradeAccusation:
\* outcome is computed deterministically from (accusedCulprit, submittedClues \cap unlockedClues)
\* and concrete inputs are recorded so InvAccuseExact verifies biconditional soundness.
Accuse ==
  \E accusedCulprit \in BOOLEAN, submittedClues \in SUBSET ClueIds :
    LET validSubmitted == submittedClues \cap unlockedClues
        covered == { k \in ContradictionIds : ContradictionClue(k) \in validSubmitted }
        hasCovered == covered # {}
        computedOutcome ==
          IF accusedCulprit /\ hasCovered THEN "solved"
          ELSE IF accusedCulprit \/ hasCovered THEN "partial"
          ELSE "cold_case"
    IN /\ ~verdictSealed
       /\ revision < MaxRevisions
       /\ outcome' = computedOutcome
       /\ verdictSealed' = TRUE
       /\ revision' = revision + 1
       /\ accuseSubmittedCulprit' = accusedCulprit
       /\ accuseValidCovered' = hasCovered
       /\ clientVisibleSecrets' = {"hiddenTruth"}
       /\ UNCHANGED <<turn, unlockedClues, puzzleSolved, verifiedContradictions,
                      composure, presentedClueId, sessionEpoch,
                      writerKind, writerBaseRev, staleBlockedCount>>

\* Models a second concurrent tab reading the current revision before an async API call.
StartConcurrentWriter ==
  \E kind \in {"turn", "accuse_partial"} :
    /\ writerKind = "none"
    /\ ~verdictSealed
    /\ writerKind' = kind
    /\ writerBaseRev' = revision
    /\ UNCHANGED <<turn, unlockedClues, puzzleSolved, verifiedContradictions,
                   composure, presentedClueId, outcome, verdictSealed,
                   clientVisibleSecrets, revision, sessionEpoch,
                   accuseSubmittedCulprit, accuseValidCovered, staleBlockedCount>>

\* Models the second tab's serialized Web-Locked expectedRevision CAS commit:
\* - If revision advanced or verdict was sealed in the meantime, CAS rejects as conflict.
\* - If revision still matches and unsealed, commit advances revision atomically.
CommitConcurrentWriterCAS ==
  /\ writerKind # "none"
  /\ IF writerBaseRev # revision \/ verdictSealed \/ revision >= MaxRevisions \/
        (writerKind = "turn" /\ turn >= MaxTurns)
     THEN /\ staleBlockedCount' = 1
          /\ writerKind' = "none"
          /\ writerBaseRev' = 0
          /\ UNCHANGED <<turn, unlockedClues, puzzleSolved, verifiedContradictions,
                         composure, presentedClueId, outcome, verdictSealed,
                         clientVisibleSecrets, revision, sessionEpoch,
                         accuseSubmittedCulprit, accuseValidCovered>>
     ELSE IF writerKind = "turn"
     THEN /\ turn' = turn + 1
          /\ revision' = revision + 1
          /\ writerKind' = "none"
          /\ writerBaseRev' = 0
          /\ UNCHANGED <<unlockedClues, puzzleSolved, verifiedContradictions,
                         composure, presentedClueId, outcome, verdictSealed,
                         clientVisibleSecrets, sessionEpoch,
                         accuseSubmittedCulprit, accuseValidCovered, staleBlockedCount>>
     ELSE /\ outcome' = "partial"
          /\ verdictSealed' = TRUE
          /\ revision' = revision + 1
          /\ accuseSubmittedCulprit' = TRUE
          /\ accuseValidCovered' = FALSE
          /\ clientVisibleSecrets' = {"hiddenTruth"}
          /\ writerKind' = "none"
          /\ writerBaseRev' = 0
          /\ UNCHANGED <<turn, unlockedClues, puzzleSolved, verifiedContradictions,
                         composure, presentedClueId, sessionEpoch, staleBlockedCount>>

\* Replay creates a brand-new sessionId (modeled by toggling sessionEpoch).
ReplayCase ==
  /\ verdictSealed
  /\ writerKind = "none"
  /\ sessionEpoch' = 1 - sessionEpoch
  /\ turn' = 0
  /\ unlockedClues' = {"c1"}
  /\ puzzleSolved' = FALSE
  /\ verifiedContradictions' = {}
  /\ composure' = InitComposure
  /\ presentedClueId' = ""
  /\ outcome' = "open"
  /\ verdictSealed' = FALSE
  /\ clientVisibleSecrets' = {}
  /\ revision' = 1
  /\ accuseSubmittedCulprit' = FALSE
  /\ accuseValidCovered' = FALSE
  /\ writerKind' = "none"
  /\ writerBaseRev' = 0
  /\ staleBlockedCount' = 0

Next ==
  \/ AdversarialLlmUnlock
  \/ AdversarialClientPresent
  \/ AdversarialLlmContradiction
  \/ AdversarialLlmComposure
  \/ SolvePuzzle
  \/ Accuse
  \/ StartConcurrentWriter
  \/ CommitConcurrentWriterCAS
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

\* Necessary-and-sufficient biconditional accusation soundness (closes R3-07).
InvAccuseExact ==
  verdictSealed =>
    /\ (outcome = "solved"    <=> (accuseSubmittedCulprit /\ accuseValidCovered))
    /\ (outcome = "partial"   <=> ((accuseSubmittedCulprit /\ ~accuseValidCovered) \/ (~accuseSubmittedCulprit /\ accuseValidCovered)))
    /\ (outcome = "cold_case" <=> (~accuseSubmittedCulprit /\ ~accuseValidCovered))

InvAll ==
  /\ InvSecretIsolation
  /\ InvPuzzleGate
  /\ InvComposureBounds
  /\ InvTurnBounds
  /\ InvContradictionRequiresUnlockedClue
  /\ InvPresentedClueUnlocked
  /\ InvVerdictTerminal
  /\ InvAccuseExact

\* True TLA+ action property (closes R3-06): within the same session (same sessionEpoch),
\* a sealed verdict is irreversible AND its outcome is immutable, turn never rolls back,
\* a solved puzzle never unsolves, and revision never decreases.
PropMonotonicStorage ==
  [][
    (sessionEpoch' = sessionEpoch) =>
      /\ (verdictSealed => (verdictSealed' /\ outcome' = outcome))
      /\ (turn' >= turn)
      /\ (puzzleSolved => puzzleSolved')
      /\ (revision' >= revision)
  ]_vars

=============================================================================
