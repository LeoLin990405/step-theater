#!/usr/bin/env python3
"""Closed-form SymPy checks for verdict scoring and composure clamping."""

from __future__ import annotations

import sympy as sp


def require(condition: bool | None, message: str) -> None:
    if condition is not True:
        raise AssertionError(f"SYMBOLIC_CHECK_FAILED: {message} (got {condition!r})")


def check_cell_feasibility(
    delta_label: str,
    next_label: str,
    current_sym: sp.Symbol,
    raw_sym: sp.Symbol,
    delta_expr: sp.Expr,
    witness: tuple[int, int] | None,
    infeasible_proof: bool | None,
) -> bool:
    """Verify either a concrete satisfying witness (FEASIBLE) or symbolic contradiction (INFEASIBLE)."""
    if witness is not None:
        c_val, r_val = witness
        assert 0 <= c_val <= 100, f"Witness current out of bounds for {delta_label}/{next_label}"
        if delta_label == "delta_low":
            assert r_val <= -35
            d_val = -35
        elif delta_label == "delta_mid":
            assert -35 < r_val < 15
            d_val = r_val
        else:
            assert r_val >= 15
            d_val = 15
        s_val = c_val + d_val
        if next_label == "next_low":
            assert s_val <= 0
        elif next_label == "next_mid":
            assert 0 < s_val < 100
        else:
            assert s_val >= 100
        assert int(delta_expr.subs({current_sym: c_val, raw_sym: r_val})) == d_val
        return True

    require(infeasible_proof, f"Cell {delta_label}/{next_label} must be proven infeasible")
    return False


def main() -> int:
    ratio = sp.symbols("ratio", real=True)
    unit_assumptions = sp.Q.nonnegative(ratio) & sp.Q.nonnegative(1 - ratio)
    positive_assumptions = sp.Q.positive(ratio)

    correct_score = 60 + 40 * ratio
    wrong_score = 35 * ratio
    partial_correct_score = sp.Integer(60)
    cold_case_score = sp.Integer(0)

    require(sp.ask(sp.Q.nonnegative(correct_score - 60), unit_assumptions), "correct score >= 60")
    require(sp.ask(sp.Q.nonpositive(correct_score - 100), unit_assumptions), "correct score <= 100")
    require(sp.ask(sp.Q.nonnegative(wrong_score), unit_assumptions), "wrong score >= 0")
    require(sp.ask(sp.Q.nonpositive(wrong_score - 35), unit_assumptions), "wrong score <= 35")
    require(
        sp.ask(sp.Q.positive(correct_score - partial_correct_score), positive_assumptions),
        "solved > partial-correct",
    )
    require(
        sp.ask(sp.Q.positive(correct_score - wrong_score), unit_assumptions),
        "solved > partial-wrong",
    )
    require(
        sp.ask(sp.Q.positive(wrong_score - cold_case_score), positive_assumptions),
        "partial-wrong > cold_case",
    )

    print("[SYMBOLIC_PROVED] verdict closed forms under 0 <= covered/culprit <= 1")
    print(f"[SYMBOLIC_PROVED] correct={sp.simplify(correct_score)}, wrong={sp.simplify(wrong_score)}")
    print("[SYMBOLIC_PROVED] solved - partial_correct = 40*r > 0 for r > 0")
    print("[SYMBOLIC_PROVED] solved - partial_wrong = 60 + 5*r > 0 for r >= 0")
    print("[SYMBOLIC_PROVED] partial_wrong - cold_case = 35*r > 0 for r > 0")

    current, raw = sp.symbols("current raw", real=True)
    base = sp.Q.nonnegative(current) & sp.Q.nonnegative(100 - current)

    # Exact 3x3 feasibility table over (delta_branch x clamp_branch) under 0 <= current <= 100:
    # - (delta_low, next_high): current - 35 >= 100 => current >= 135 (INFEASIBLE)
    # - (delta_high, next_low): current + 15 <= 0  => current <= -15 (INFEASIBLE)
    witness_table: dict[tuple[str, str], tuple[int, int] | None] = {
        ("delta_low", "next_low"): (0, -35),
        ("delta_low", "next_mid"): (50, -35),
        ("delta_low", "next_high"): None,
        ("delta_mid", "next_low"): (10, -20),
        ("delta_mid", "next_mid"): (50, 0),
        ("delta_mid", "next_high"): (95, 10),
        ("delta_high", "next_low"): None,
        ("delta_high", "next_mid"): (50, 15),
        ("delta_high", "next_high"): (90, 15),
    }

    delta_cases = [
        ("delta_low", sp.Integer(-35), sp.Q.nonpositive(raw + 35)),
        ("delta_mid", raw, sp.Q.positive(raw + 35) & sp.Q.negative(raw - 15)),
        ("delta_high", sp.Integer(15), sp.Q.nonnegative(raw - 15)),
    ]

    feasible = 0
    infeasible = 0
    infeasible_cells: list[str] = []

    for delta_label, delta, delta_assumptions in delta_cases:
        delta_bounds = sp.Q.nonnegative(delta + 35) & sp.Q.nonnegative(15 - delta)
        clamped_sum = current + delta
        next_cases = [
            (
                "next_low",
                sp.Integer(0),
                sp.Q.nonpositive(clamped_sum),
                sp.ask(sp.Q.positive(clamped_sum), base & delta_assumptions),
            ),
            (
                "next_mid",
                clamped_sum,
                sp.Q.positive(clamped_sum) & sp.Q.negative(clamped_sum - 100),
                None,
            ),
            (
                "next_high",
                sp.Integer(100),
                sp.Q.nonnegative(clamped_sum - 100),
                sp.ask(sp.Q.negative(clamped_sum - 100), base & delta_assumptions),
            ),
        ]
        for next_label, next_value, next_assumptions, unsat_proof in next_cases:
            witness = witness_table[(delta_label, next_label)]
            is_feasible = check_cell_feasibility(
                delta_label,
                next_label,
                current,
                raw,
                delta,
                witness,
                unsat_proof,
            )
            if not is_feasible:
                infeasible += 1
                infeasible_cells.append(f"{delta_label}/{next_label}")
                continue

            assumptions = base & delta_assumptions & delta_bounds & next_assumptions
            require(sp.ask(sp.Q.nonnegative(next_value), assumptions), "next composure >= 0")
            require(sp.ask(sp.Q.nonpositive(next_value - 100), assumptions), "next composure <= 100")
            require(
                sp.ask(sp.Q.nonnegative(next_value - current + 35), assumptions),
                "composure step >= -35",
            )
            require(
                sp.ask(sp.Q.nonpositive(next_value - current - 15), assumptions),
                "composure step <= 15",
            )
            feasible += 1

    require(feasible == 7 and infeasible == 2, f"Expected 7 feasible / 2 infeasible, got {feasible}/{infeasible}")
    require(
        infeasible_cells == ["delta_low/next_high", "delta_high/next_low"],
        f"Unexpected infeasible cells: {infeasible_cells}",
    )

    print(
        f"[SYMBOLIC_PROVED] composure clamp feasible branches = {feasible}, "
        f"infeasible branches = {infeasible} ({', '.join(infeasible_cells)}); "
        "all 7 feasible bounds and Lipschitz checks passed"
    )
    print("[SYMBOLIC_PROVED] assumptions: current in [0,100], raw is finite post-rounding delta")
    print("[SYMBOLIC_PROVED] delta in [-35,15], next in [0,100], step in [-35,15]")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
