import Std

namespace StepTheaterProofs

/-- Integer clamp matching the production bounds helper. -/
def clamp (x lo hi : Int) : Int :=
  if x < lo then lo else if x > hi then hi else x

theorem clamp_in_bounds {x lo hi : Int} (h : lo <= hi) :
    lo <= clamp x lo hi ∧ clamp x lo hi <= hi := by
  by_cases hx : x < lo
  · simp [clamp, hx]
    omega
  · by_cases hhi : x > hi
    · simp [clamp, hx, hhi]
      omega
    · simp [clamp, hx, hhi]
      omega

/-- One production composure step: round/clamp the delta, then clamp the result. -/
def composureStep (current raw : Int) : Int :=
  clamp (current + clamp raw (-35) 15) 0 100

theorem composure_step_bounded {current raw : Int}
    (_hc0 : 0 <= current) (_hc100 : current <= 100) :
    0 <= composureStep current raw ∧ composureStep current raw <= 100 := by
  exact clamp_in_bounds (by omega)

theorem composure_delta_lipschitz {current raw : Int}
    (hc0 : 0 <= current) (hc100 : current <= 100) :
    -35 <= composureStep current raw - current ∧
      composureStep current raw - current <= 15 := by
  unfold composureStep
  by_cases hrawlo : raw < -35
  · simp only [clamp, hrawlo, ↓reduceIte]
    by_cases hsum : current - 35 < 0
    · simp
      omega
    · by_cases hsumhi : current - 35 > 100
      · simp
        omega
      · simp
        omega
  · by_cases hrawhi : raw > 15
    · simp only [clamp, hrawlo, hrawhi, ↓reduceIte]
      by_cases hsum : current + 15 < 0
      · simp [hsum]
        omega
      · by_cases hsumhi : current + 15 > 100
        · simp [hsumhi]
          omega
        · simp [hsum, hsumhi]
          omega
    · simp only [clamp, hrawlo, hrawhi, ↓reduceIte]
      by_cases hsum : current + raw < 0
      · simp [hsum]
        omega
      · by_cases hsumhi : current + raw > 100
        · simp [hsumhi]
          omega
        · simp [hsum, hsumhi]
          omega

/-- v2 token payload: version + 12-byte IV + 16-byte tag + nonempty ciphertext. -/
theorem token_v2_min_len (ciphertextLen : Nat) (h : 0 < ciphertextLen) :
    30 <= 1 + 12 + 16 + ciphertextLen := by
  omega

/-- JavaScript-style rounding of a nonnegative rational, encoded with Nat division. -/
def roundRatio (num den : Nat) : Nat := (2 * num + den) / (2 * den)

theorem roundRatio_le_weight {num den weight : Nat}
    (hden : 0 < den) (hnum : num <= weight * den) :
    roundRatio num den <= weight := by
  unfold roundRatio
  have hdiv : (2 * num + den) / (2 * den) < weight + 1 := by
    apply (Nat.div_lt_iff_lt_mul (by omega : 0 < 2 * den)).2
    calc
      2 * num + den <= 2 * (weight * den) + den :=
        Nat.add_le_add_right (Nat.mul_le_mul_left 2 hnum) den
      _ < 2 * (weight * den) + 2 * den := by omega
      _ = (weight + 1) * (2 * den) := by
        simp [Nat.add_mul, Nat.mul_add, Nat.mul_assoc, Nat.mul_comm, Nat.mul_left_comm]
  omega

theorem roundRatio_pos {num den : Nat}
    (hden : 0 < den) (hnum : den <= num) :
    0 < roundRatio num den := by
  unfold roundRatio
  apply Nat.div_pos
  · omega
  · omega

theorem roundRatio_at_full (den : Nat) (hden : 0 < den) :
    roundRatio (40 * den) den = 40 := by
  unfold roundRatio
  have heq : 2 * (40 * den) + den = den * 81 := by omega
  rw [heq]
  have hdenom : 2 * den = den * 2 := by omega
  rw [hdenom, Nat.mul_div_mul_left 81 2 hden]

theorem roundRatio_zero (den : Nat) : roundRatio 0 den = 0 := by
  unfold roundRatio
  cases den with
  | zero => rfl
  | succ den => exact Nat.div_eq_of_lt (by omega)

/-- Closed-form v2 score before array construction. -/
def verdictScore (correct : Bool) (covered culprit : Nat) : Nat :=
  if correct then
    60 + roundRatio (40 * covered) culprit
  else if covered = 0 then
    0
  else
    roundRatio (35 * covered) culprit

def outcomeRank (correct : Bool) (covered : Nat) : Nat :=
  if correct then
    if covered = 0 then 1 else 2
  else
    if covered = 0 then 0 else 1

theorem verdict_score_bounded {correct : Bool} {covered culprit : Nat}
    (hden : 0 < culprit) (hcovered : covered <= culprit) :
    verdictScore correct covered culprit <= 100 := by
  cases correct with
  | false =>
      by_cases hz : covered = 0
      · simp [verdictScore, hz]
      · have hle : roundRatio (35 * covered) culprit <= 35 :=
          roundRatio_le_weight hden (by omega)
        simp [verdictScore, hz]
        omega
  | true =>
      have hle : roundRatio (40 * covered) culprit <= 40 :=
        roundRatio_le_weight hden (by omega)
      simp [verdictScore]
      omega

theorem verdict_solved_attainable_100 {culprit : Nat} (hden : 0 < culprit) :
    verdictScore true culprit culprit = 100 := by
  simp [verdictScore, roundRatio_at_full culprit hden]

theorem verdict_zero_on_empty_wrong (culprit : Nat) :
    verdictScore false 0 culprit = 0 := by
  rfl

theorem outcomeRank_two_iff {correct : Bool} {covered : Nat} :
    outcomeRank correct covered = 2 ↔ correct = true ∧ 0 < covered := by
  cases correct <;> cases covered <;> simp [outcomeRank] <;> omega

theorem outcomeRank_one_iff {correct : Bool} {covered : Nat} :
    outcomeRank correct covered = 1 ↔
      (correct = true ∧ covered = 0) ∨ (correct = false ∧ 0 < covered) := by
  cases correct <;> cases covered <;> simp [outcomeRank] <;> omega

theorem outcomeRank_zero_iff {correct : Bool} {covered : Nat} :
    outcomeRank correct covered = 0 ↔ correct = false ∧ covered = 0 := by
  cases correct <;> cases covered <;> simp [outcomeRank] <;> omega

theorem verdict_solved_gt_partial {ca cb : Bool} {ka da kb db : Nat}
    (hda : 0 < da) (hdb : 0 < db) (_hka : ka <= da) (hkb : kb <= db)
    (_hda6 : da <= 6) (_hdb6 : db <= 6)
    (ha : outcomeRank ca ka = 2) (hb : outcomeRank cb kb = 1) :
    verdictScore cb kb db < verdictScore ca ka da := by
  rcases outcomeRank_two_iff.mp ha with ⟨rfl, hka0⟩
  rcases outcomeRank_one_iff.mp hb with ⟨rfl, hkb0⟩ | ⟨rfl, hkb0⟩
  · have hpos : 0 < roundRatio (40 * ka) da :=
      roundRatio_pos hda (by omega)
    simp [verdictScore, hkb0, roundRatio_zero]
    omega
  · have hkb_ne : kb ≠ 0 := by omega
    have hpos : 0 < roundRatio (40 * ka) da :=
      roundRatio_pos hda (by omega)
    have hle : roundRatio (35 * kb) db <= 35 :=
      roundRatio_le_weight hdb (by omega)
    simp [verdictScore, hkb_ne]
    omega

theorem verdict_partial_gt_cold {ca cb : Bool} {ka da kb db : Nat}
    (hda : 0 < da) (_hdb : 0 < db) (_hka : ka <= da) (_hkb : kb <= db)
    (hda6 : da <= 6) (_hdc6 : db <= 6)
    (ha : outcomeRank ca ka = 1) (hb : outcomeRank cb kb = 0) :
    verdictScore cb kb db < verdictScore ca ka da := by
  rcases outcomeRank_one_iff.mp ha with ⟨rfl, hka0⟩ | ⟨rfl, hka0⟩
  · rcases outcomeRank_zero_iff.mp hb with ⟨rfl, hkb0⟩
    simp [verdictScore, hka0, hkb0]
    omega
  · have hka_ne : ka ≠ 0 := by omega
    have hpos : 0 < roundRatio (35 * ka) da :=
      roundRatio_pos hda (by omega)
    rcases outcomeRank_zero_iff.mp hb with ⟨rfl, hkb0⟩
    simp [verdictScore, hka_ne, hkb0]
    omega

theorem verdict_strict_tier_order {ca cb cc : Bool} {ka da kb db kc dc : Nat}
    (hda : 0 < da) (hdb : 0 < db) (hdc : 0 < dc)
    (hka : ka <= da) (hkb : kb <= db) (hkc : kc <= dc)
    (hda6 : da <= 6) (hdb6 : db <= 6) (hdc6 : dc <= 6)
    (ha : outcomeRank ca ka = 2) (hb : outcomeRank cb kb = 1)
    (hc : outcomeRank cc kc = 0) :
    verdictScore cb kb db < verdictScore ca ka da ∧
      verdictScore cc kc dc < verdictScore cb kb db := by
  constructor
  · exact verdict_solved_gt_partial hda hdb hka hkb hda6 hdb6 ha hb
  · exact verdict_partial_gt_cold hdb hdc hkb hkc hdb6 hdc6 hb hc

end StepTheaterProofs
