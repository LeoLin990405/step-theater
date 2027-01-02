import verificationReport from "../../verify/verification_report.json";

export type FormalProofEngineId = "z3" | "sympy" | "lean4" | "tla" | "quint" | "hypothesis";

export interface FormalProofEngine {
  id: FormalProofEngineId;
  name: string;
  verdict: string;
  qualifier?: string;
  evidence: string;
  status: "pass" | "fail";
}

export interface FormalProofBoundary {
  title: string;
  detail: string;
}

interface VerificationCheck {
  tool: string;
  target: string;
  passed: boolean;
  expected_fail: boolean;
  exit_code: number;
  stdout_tail: string;
}

interface VerificationReport {
  verdict: string;
  timestamp: string;
  checks: VerificationCheck[];
}

export interface FormalProofSummary {
  report: {
    verdict: string;
    timestamp: string;
    totalChecks: number;
    failedChecks: number;
    overallPass: boolean;
  };
  engineCount: number;
  engines: FormalProofEngine[];
  witnesses: { passed: number; total: number; label: string };
  tlcDistinctStates: number;
  cegisCounterexamples: Array<{
    id: string;
    title: string;
    counterexample: string;
    fix: string;
  }>;
  assumptions: string[];
  unverifiedBoundaries: FormalProofBoundary[];
}

const report = verificationReport as unknown as VerificationReport;

function findCheck(tool: string, target?: string): VerificationCheck | undefined {
  return report.checks.find(
    (check) => check.tool === tool && (target === undefined || check.target === target),
  );
}

function statusOf(check: VerificationCheck | undefined): "pass" | "fail" {
  return check?.passed ? "pass" : "fail";
}

const z3 = findCheck("z3", "verify_verdict_z3.py");
const sympy = findCheck("sympy", "verify_scoring_sympy.py");
const lean = findCheck("lean4", "lean");
const tlc = findCheck("tlc", "StepTheater.tla");
const quint = findCheck("quint:invAll", "step_theater_v2.qnt");
const hypothesis = findCheck("hypothesis", "test_hypothesis_live.py");
const witnessChecks = report.checks.filter((check) => check.expected_fail);
const passedWitnesses = witnessChecks.filter((check) => check.passed).length;
const tlcStateMatch =
  tlc?.stdout_tail.match(/states generated,\s*([\d,]+)\s+distinct states found/) ??
  [...(tlc?.stdout_tail.matchAll(/([\d,]+)\s+distinct states found/g) ?? [])].at(-1);
const tlcDistinctStates = tlcStateMatch ? Number(tlcStateMatch[1].replace(/,/g, "")) : 0;
const failedChecks = report.checks.filter((check) => !check.passed).length;

export const FORMAL_PROOF_SUMMARY: FormalProofSummary = {
  report: {
    verdict: report.verdict,
    timestamp: report.timestamp,
    totalChecks: report.checks.length,
    failedChecks,
    overallPass: report.verdict === "pass" && failedChecks === 0,
  },
  engineCount: 6,
  engines: [
    {
      id: "z3",
      name: "Z3 SMT",
      verdict: "PROVED_UNSAT",
      evidence:
        "Score bounds 0..100, exact 100-attainability, zero-evidence wrong-culprit scoring, strict tier ordering, and composure clamping.",
      status: statusOf(z3),
    },
    {
      id: "sympy",
      name: "SymPy",
      verdict: "SYMBOLIC_PROVED",
      evidence:
        "Closed-form verdict monotonicity and bounds plus exact 7 feasible / 2 infeasible composure-clamp branch proofs with witnesses.",
      status: statusOf(sympy),
    },
    {
      id: "lean4",
      name: "Lean 4",
      verdict: "PROVED_LEAN",
      qualifier: "0 sorry",
      evidence:
        "Kernel-checked theorems cover clamp bounds, composure steps, numeric verdict scoring, tier order, and the v2 token length bound (TypeScript clue-list deduplication is verified separately via Hypothesis and Vitest).",
      status: statusOf(lean),
    },
    {
      id: "tla",
      name: "TLA+ TLC",
      verdict: "MODEL_CHECKED_EXHAUSTIVE",
      evidence: `${tlcDistinctStates.toLocaleString("en-US")} distinct states explored with two-writer expectedRevision CAS, PropMonotonicStorage, PropStaleRevisionMustReject, raw-input InvAccuseExact, turn-neutral puzzle solving, and deadlock checking enabled.`,
      status: statusOf(tlc),
    },
    {
      id: "quint",
      name: "Quint",
      verdict: "FUZZED_ZERO_VIOLATIONS",
      evidence:
        "500 randomized samples × 25 steps over the two-writer expectedRevision CAS state machine with raw-input invAccuseExact, invStepMonotonicity, invStaleRevisionMustReject, non-tautological secret isolation, and 6 reachability witnesses.",
      status: statusOf(quint),
    },
    {
      id: "hypothesis",
      name: "Live Hypothesis",
      verdict: "FUZZED_ZERO_VIOLATIONS",
      evidence:
        "9 live-code property suites call the production TypeScript Continuity Guard, secret-leak guard, projection, verdict, token, monotonic storage CAS, cross-midnight timeline, readiness, and composure modules through the stdio bridge.",
      status: statusOf(hypothesis),
    },
  ],
  witnesses: {
    passed: passedWitnesses,
    total: witnessChecks.length,
    label: `${passedWitnesses}/${witnessChecks.length} [WITN]`,
  },
  tlcDistinctStates,
  cegisCounterexamples: [
    {
      id: "cegis-verdict-denominator",
      title: "Non-culprit contradiction diluted a perfect accusation",
      counterexample:
        "One culprit contradiction plus one witness contradiction capped a perfect accusation at 80/100 and reported a false miss.",
      fix:
        "Match coverage only against culprit-owned contradictions, with the documented fallback when none exist.",
    },
    {
      id: "cegis-zero-evidence-and-duplicates",
      title: "Wrong accusation with no evidence scored points; clue IDs were not deduplicated",
      counterexample:
        "A completely wrong accusation with zero clues received 15 points, and repeated clue IDs could appear in supportingClueIds.",
      fix:
        "Zero-evidence wrong accusations now score 0, and supportingClueIds is deduplicated before grading.",
    },
  ],
  assumptions: [
    "Inputs have passed the Zod case, ledger, stage-beat, and API request schemas.",
    "The ledger is server-authoritative during a turn; model output and browser-proposed state are adversarial.",
    "Scoring and composure arithmetic operates only on bounded finite numbers after validation.",
    "Node AES-256-GCM, SHA-256, base64url, and zlib provide their documented correctness and authentication properties.",
    "The finite Quint/TLA+ domains represent the current three-suspect schema and must be extended if that schema grows.",
  ],
  unverifiedBoundaries: [
    {
      title: "LLM narrative quality",
      detail:
        "The proofs verify deterministic state guards, not whether dialogue is compelling, factually consistent, or dramatically effective.",
    },
    {
      title: "Model-to-code equivalence",
      detail:
        "Z3, SymPy, Lean, Quint, and TLA+ mirror the documented formulas. TDD-Red and live Hypothesis reduce drift but cannot prove every future refactor equivalent.",
    },
    {
      title: "Cryptographic primitives",
      detail:
        "Token evidence covers application validation and encoded-length bounds, not the mathematical security of AES-GCM, SHA-256, or the platform RNG.",
    },
    {
      title: "Browser/runtime behavior",
      detail:
        "Web Audio quirks, localStorage corruption, hostile DevTools modification, storage quotas, and cross-browser behavior remain outside the models.",
    },
    {
      title: "Concurrency and deployment",
      detail:
        "The models are sequential; multi-tab races, serverless cold starts, secret rotation, network failures, and API availability are not formally verified.",
    },
    {
      title: "Finite-state scope",
      detail:
        "TLC is exhaustive only for the configured finite constants. Quint and Hypothesis are sampled evidence, not universal proofs.",
    },
  ],
};
