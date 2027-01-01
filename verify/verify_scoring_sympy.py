#!/usr/bin/env python3
"""Closed-form SymPy checks for verdict scoring and composure clamping."""

from __future__ import annotations

import sympy as sp


def require(condition: bool | None, message: str) -> None:
    if condition is not True:
        raise AssertionError(f"SYMBOLIC_CHECK_FAILED: {message} (got {condition!r})")


def symbolic_ask(proposition, assumptions) -> bool | None:
    try:
        return sp.ask(proposition, assumptions)
    except ValueError as error:
        if "Inconsistent assumptions" in str(error):
            return True
        raise


def main() -> int:
    ratio = sp.symbols("ratio", real=True)
    unit_assumptions = sp.Q.nonnegative(ratio) & sp.Q.nonnegative(1 - ratio)
    positive_assumptions = sp.Q.positive(ratio)

    correct_score = 60 + 40 * ratio
    wrong_score = 35 * ratio
    partial_correct_score = sp.Integer(60)
    cold_case_score = sp.Integer(0)

    require(symbolic_ask(sp.Q.nonnegative(correct_score - 60), unit_assumptions), "correct score >= 60")
    require(symbolic_ask(sp.Q.nonpositive(correct_score - 100), unit_assumptions), "correct score <= 100")
    require(symbolic_ask(sp.Q.nonnegative(wrong_score), unit_assumptions), "wrong score >= 0")
    require(symbolic_ask(sp.Q.nonpositive(wrong_score - 35), unit_assumptions), "wrong score <= 35")
    require(
        symbolic_ask(sp.Q.positive(correct_score - partial_correct_score), positive_assumptions),
        "solved > partial-correct",
    )
    require(
        symbolic_ask(sp.Q.positive(correct_score - wrong_score), unit_assumptions),
        "solved > partial-wrong",
    )
    require(
        symbolic_ask(sp.Q.positive(wrong_score - cold_case_score), positive_assumptions),
        "partial-wrong > cold_case",
    )

    print("[SYMBOLIC_PROVED] verdict closed forms under 0 <= covered/culprit <= 1")
    print(f"[SYMBOLIC_PROVED] correct={sp.simplify(correct_score)}, wrong={sp.simplify(wrong_score)}")
    print("[SYMBOLIC_PROVED] solved - partial_correct = 40*r > 0 for r > 0")
    print("[SYMBOLIC_PROVED] solved - partial_wrong = 60 + 5*r > 0 for r >= 0")
    print("[SYMBOLIC_PROVED] partial_wrong - cold_case = 35*r > 0 for r > 0")

    current, raw = sp.symbols("current raw", real=True)
    base = sp.Q.nonnegative(current) & sp.Q.nonnegative(100 - current)
    delta_cases = [
        (sp.Integer(-35), sp.Q.nonpositive(raw + 35)),
        (raw, sp.Q.positive(raw + 35) & sp.Q.negative(raw - 15)),
        (sp.Integer(15), sp.Q.nonnegative(raw - 15)),
    ]
    checked = 0
    skipped = 0
    for delta, delta_assumptions in delta_cases:
        delta_bounds = sp.Q.nonnegative(delta + 35) & sp.Q.nonnegative(15 - delta)
        clamped_sum = current + delta
        next_cases = [
            (sp.Integer(0), sp.Q.nonpositive(clamped_sum)),
            (clamped_sum, sp.Q.positive(clamped_sum) & sp.Q.negative(clamped_sum - 100)),
            (sp.Integer(100), sp.Q.nonnegative(clamped_sum - 100)),
        ]
        for next_value, next_assumptions in next_cases:
            assumptions = base & delta_assumptions & delta_bounds & next_assumptions
            try:
                sp.ask(sp.Q.nonnegative(0), assumptions)
            except ValueError as error:
                if "Inconsistent assumptions" not in str(error):
                    raise
                skipped += 1
                continue
            require(symbolic_ask(sp.Q.nonnegative(next_value), assumptions), "next composure >= 0")
            require(symbolic_ask(sp.Q.nonpositive(next_value - 100), assumptions), "next composure <= 100")
            require(
                symbolic_ask(sp.Q.nonnegative(next_value - current + 35), assumptions),
                "composure step >= -35",
            )
            require(
                symbolic_ask(sp.Q.nonpositive(next_value - current - 15), assumptions),
                "composure step <= 15",
            )
            checked += 1

    print(
        f"[SYMBOLIC_PROVED] composure clamp feasible branches = {checked}, "
        f"vacuous branches = {skipped}; all bounds and Lipschitz checks passed"
    )
    print("[SYMBOLIC_PROVED] assumptions: current in [0,100], raw is finite post-rounding delta")
    print("[SYMBOLIC_PROVED] delta in [-35,15], next in [0,100], step in [-35,15]")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
