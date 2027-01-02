----------------------------- MODULE StepTheater -----------------------------
EXTENDS Integers, FiniteSets

MaxTurns == 3
MaxRevisions == 6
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
          clientVisibleSecrets, revision, sessionEpoch,
          accuseSubmittedCulprit, accuseSubmittedClues, accuseUnlockedAtVerdict,
          writerKind, writerBaseRev, staleRevBlocked

vars == <<turn, unlockedClues, puzzleSolved, verifiedContradictions,
          composure, presentedClueId, outcome, verdictSealed,
          clientVisibleSecrets, revision, sessionEpoch,
          accuseSubmittedCulprit, accuseSubmittedClues, accuseUnlockedAtVerdict,
          writerKind, writerBaseRev, staleRevBlocked>>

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
  /\ accuseSubmittedClues = {}
  /\ accuseUnlockedAtVerdict = {}
  /\ writerKind = "none"
  /\ writerBaseRev = 0
  /\ staleRevBlocked = 0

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
                   accuseSubmittedCulprit, accuseSubmittedClues, accuseUnlockedAtVerdict,
                   writerKind, writerBaseRev, staleRevBlocked>>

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
                   sessionEpoch, accuseSubmittedCulprit, accuseSubmittedClues,
                   accuseUnlockedAtVerdict, writerKind, writerBaseRev, staleRevBlocked>>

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
                      accuseSubmittedCulprit, accuseSubmittedClues, accuseUnlockedAtVerdict,
                      writerKind, writerBaseRev, staleRevBlocked>>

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
                   accuseSubmittedCulprit, accuseSubmittedClues, accuseUnlockedAtVerdict,
                   writerKind, writerBaseRev, staleRevBlocked>>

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
                 accuseSubmittedCulprit, accuseSubmittedClues, accuseUnlockedAtVerdict,
                 writerKind, writerBaseRev, staleRevBlocked>>

\* Input-parameterized accusation matching production gradeAccusation:
\* records RAW submittedClues and unlockedClues so InvAccuseExact independently
\* recomputes coverage without sharing intermediate filtered values (closes R4-M2).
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
       /\ accuseSubmittedClues' = submittedClues
       /\ accuseUnlockedAtVerdict' = unlockedClues
       /\ clientVisibleSecrets' = {"hiddenTruth"}
       /\ UNCHANGED <<turn, unlockedClues, puzzleSolved, verifiedContradictions,
                      composure, presentedClueId, sessionEpoch,
                      writerKind, writerBaseRev, staleRevBlocked>>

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
                   accuseSubmittedCulprit, accuseSubmittedClues, accuseUnlockedAtVerdict,
                   staleRevBlocked>>

\* Models the second tab's atomic single-transaction expectedRevision CAS commit:
\* - If writerBaseRev # revision, verdictSealed, or bounds reached, transaction rejects without mutating storage.
CommitConcurrentWriterCAS ==
  /\ writerKind # "none"
  /\ IF writerBaseRev # revision \/ verdictSealed \/ revision >= MaxRevisions \/
        (writerKind = "turn" /\ turn >= MaxTurns)
     THEN /\ staleRevBlocked' = IF writerBaseRev # revision THEN 1 ELSE staleRevBlocked
          /\ writerKind' = "none"
          /\ writerBaseRev' = 0
          /\ UNCHANGED <<turn, unlockedClues, puzzleSolved, verifiedContradictions,
                         composure, presentedClueId, outcome, verdictSealed,
                         clientVisibleSecrets, revision, sessionEpoch,
                         accuseSubmittedCulprit, accuseSubmittedClues, accuseUnlockedAtVerdict>>
     ELSE IF writerKind = "turn"
     THEN /\ turn' = turn + 1
          /\ revision' = revision + 1
          /\ writerKind' = "none"
          /\ writerBaseRev' = 0
          /\ UNCHANGED <<unlockedClues, puzzleSolved, verifiedContradictions,
                         composure, presentedClueId, outcome, verdictSealed,
                         clientVisibleSecrets, sessionEpoch,
                         accuseSubmittedCulprit, accuseSubmittedClues, accuseUnlockedAtVerdict,
                         staleRevBlocked>>
     ELSE /\ outcome' = "partial"
          /\ verdictSealed' = TRUE
          /\ revision' = revision + 1
          /\ accuseSubmittedCulprit' = TRUE
          /\ accuseSubmittedClues' = {}
          /\ accuseUnlockedAtVerdict' = unlockedClues
          /\ clientVisibleSecrets' = {"hiddenTruth"}
          /\ writerKind' = "none"
          /\ writerBaseRev' = 0
          /\ UNCHANGED <<turn, unlockedClues, puzzleSolved, verifiedContradictions,
                         composure, presentedClueId, sessionEpoch, staleRevBlocked>>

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
  /\ accuseSubmittedClues' = {}
  /\ accuseUnlockedAtVerdict' = {}
  /\ writerKind' = "none"
  /\ writerBaseRev' = 0
  /\ staleRevBlocked' = 0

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

\* Necessary-and-sufficient biconditional accusation soundness computed independently
\* from raw submitted clues intersected with unlocked clues at verdict time (closes R3-07 & R4-M2).
InvAccuseExact ==
  verdictSealed =>
    LET independentCovered ==
          \E k \in ContradictionIds :
            ContradictionClue(k) \in (accuseSubmittedClues \cap accuseUnlockedAtVerdict)
    IN /\ (outcome = "solved"    <=> (accuseSubmittedCulprit /\ independentCovered))
       /\ (outcome = "partial"   <=> ((accuseSubmittedCulprit /\ ~independentCovered) \/ (~accuseSubmittedCulprit /\ independentCovered)))
       /\ (outcome = "cold_case" <=> (~accuseSubmittedCulprit /\ ~independentCovered))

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

\* True TLA+ action property (closes R4-M1): a concurrent writer whose baseRevision
\* does not match current storage revision MUST be rejected with zero state mutation.
PropStaleRevisionMustReject ==
  [][
    (writerKind # "none" /\ writerKind' = "none" /\ writerBaseRev # revision) =>
      /\ turn' = turn
      /\ revision' = revision
      /\ verdictSealed' = verdictSealed
      /\ outcome' = outcome
      /\ puzzleSolved' = puzzleSolved
  ]_vars

=============================================================================
