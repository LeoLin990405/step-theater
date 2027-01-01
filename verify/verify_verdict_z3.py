#!/usr/bin/env python3
"""Z3 falsifiers for the Step Theater verdict and composure formulas."""

from __future__ import annotations

import argparse
import sys

from z3 import And, Bool, If, Int, Not, Or, Real, RealVal, Solver, ToInt, sat, unsat


def new_solver() -> Solver:
    solver = Solver()
    solver.set("timeout", 10000)
    return solver


def dispatch(name: str, solver: Solver) -> str:
    result = solver.check()
    if result == unsat:
        print(f"[Z3 PROVED_UNSAT] {name}")
        return "unsat"
    if result == sat:
        print(f"[Z3 SAT_COUNTEREXAMPLE] {name}: {solver.model()}")
        return "sat"
    print(f"[Z3 SOLVER_UNKNOWN] {name}: {solver.reason_unknown()}")
    return "unknown"


def v1_counterexamples() -> int:
    witnesses: list[tuple[str, Solver, str]] = []

    total = Int("v1_total")
    culprit = Int("v1_culprit")
    covered = Int("v1_covered")
    correct = Bool("v1_correct")
    solver = new_solver()
    solver.add(total == 2, culprit == 1, covered == 1, correct)
    score = If(correct, 60, 15) + (40 * covered) / total
    solver.add(score != 100)
    witnesses.append(
        (
            "perfect culprit coverage diluted by a non-culprit contradiction",
            solver,
            "total=2 culprit=1 covered=1 correct=true score=80 expected=100",
        )
    )

    total = Int("v1_zero_total")
    covered = Int("v1_zero_covered")
    correct = Bool("v1_zero_correct")
    solver = new_solver()
    solver.add(total == 2, covered == 0, Not(correct))
    score = If(correct, 60, 15) + (40 * covered) / total
    solver.add(score != 0)
    witnesses.append(
        (
            "wrong culprit with zero supporting evidence receives points",
            solver,
            "correct=false covered=0 score=15 expected=0",
        )
    )

    submitted = Int("v1_submitted")
    distinct = Int("v1_distinct")
    unlocked = Int("v1_unlocked")
    solver = new_solver()
    solver.add(submitted == 2, distinct == 1, unlocked == 2, submitted != distinct)
    witnesses.append(
        (
            "duplicate submitted clue IDs are not deduplicated",
            solver,
            "submitted=2 distinct=1 supportingClueIds.length=2 expected=1",
        )
    )

    failed = False
    for name, solver, detail in witnesses:
        result = dispatch(name, solver)
        if result == "sat":
            print(f"[WITN] {detail}")
            failed = True
        elif result == "unknown":
            return 2
        else:
            print(f"[WITN MISSED] {name}", file=sys.stderr)
            return 3
    return 1 if failed else 0


def round_ratio(numerator: Int, denominator: Int):
    """JavaScript Math.round for a nonnegative rational, encoded in integers."""
    return (2 * numerator + denominator) / (2 * denominator)


def verdict_state(prefix: str):
    total = Int(f"{prefix}_total")
    culprit = Int(f"{prefix}_culprit")
    covered = Int(f"{prefix}_covered")
    correct = Bool(f"{prefix}_correct")
    effective = If(culprit == 0, total, culprit)
    score = If(
        correct,
        60 + round_ratio(40 * covered, effective),
        If(covered == 0, 0, round_ratio(35 * covered, effective)),
    )
    rank = If(And(correct, covered > 0), 2, If(Or(correct, covered > 0), 1, 0))
    constraints = [
        total >= 2,
        total <= 6,
        culprit >= 0,
        culprit <= total,
        covered >= 0,
        covered <= effective,
    ]
    return constraints, score, rank, correct, covered, effective


def v2_proofs() -> int:
    constraints, score, rank, correct, covered, effective = verdict_state("v2")

    solver = new_solver()
    solver.add(*constraints, Or(score < 0, score > 100))
    if dispatch("score bounds 0..100", solver) != "unsat":
        return 1

    solver = new_solver()
    solver.add(*constraints, correct, covered == effective, score != 100)
    if dispatch("full culprit coverage attains exactly 100", solver) != "unsat":
        return 1
    print("[Z3 WITNESS] 100 is attainable: total=2 culprit=2 covered=2 correct=true score=100")

    solver = new_solver()
    solver.add(*constraints, Not(correct), covered == 0, score != 0)
    if dispatch("wrong culprit with zero evidence scores 0", solver) != "unsat":
        return 1

    a_constraints, a_score, a_rank, _, _, _ = verdict_state("dominance_a")
    b_constraints, b_score, b_rank, _, _, _ = verdict_state("dominance_b")
    solver = new_solver()
    solver.add(*a_constraints, *b_constraints, a_rank == 2, b_rank == 1, a_score <= b_score)
    if dispatch("solved score strictly dominates partial score", solver) != "unsat":
        return 1

    solver = new_solver()
    solver.add(*a_constraints, *b_constraints, a_rank == 1, b_rank == 0, a_score <= b_score)
    if dispatch("partial score strictly dominates cold_case score", solver) != "unsat":
        return 1

    current = Int("composure_current")
    raw = Real("composure_raw")
    rounded = ToInt(raw + RealVal("0.5"))
    delta = If(rounded < -35, -35, If(rounded > 15, 15, rounded))
    next_composure = If(
        current + delta < 0,
        0,
        If(current + delta > 100, 100, current + delta),
    )
    composure_constraints = [current >= 0, current <= 100, raw >= -1000, raw <= 1000]

    solver = new_solver()
    solver.add(
        *composure_constraints,
        Or(delta < -35, delta > 15, next_composure < 0, next_composure > 100),
    )
    if dispatch("composure step and result clamping", solver) != "unsat":
        return 1

    solver = new_solver()
    solver.add(*composure_constraints, Or(next_composure - current > 35, next_composure - current < -35))
    if dispatch("composure step Lipschitz bound 35", solver) != "unsat":
        return 1

    print("[Z3 PROVED_UNSAT] all verdict and composure invariants")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=("v1", "v2"), default="v2")
    args = parser.parse_args()
    if args.mode == "v1":
        return v1_counterexamples()
    return v2_proofs()


if __name__ == "__main__":
    raise SystemExit(main())
