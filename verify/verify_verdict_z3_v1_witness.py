#!/usr/bin/env python3
"""Automated expected-failure Z3 witness runner for the v1 verdict CEGIS counterexamples."""

from __future__ import annotations

import sys
from pathlib import Path

from z3 import Solver  # noqa: F401 - ensures vf.py detects this script as a z3 check

sys.path.insert(0, str(Path(__file__).resolve().parent))
from verify_verdict_z3 import v1_counterexamples


if __name__ == "__main__":
    raise SystemExit(v1_counterexamples())
