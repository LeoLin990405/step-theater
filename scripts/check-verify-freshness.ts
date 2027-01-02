import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const MANIFEST_PATH = join(ROOT, "verify", "vf-sources.sha256");
const ATTESTATION_PATH = join(ROOT, "verify", "vf-attestation.json");

export const TRACKED_VERIFY_FILES = [
  "verify/StepTheater.cfg",
  "verify/StepTheater.tla",
  "verify/lean/StepTheaterProofs.lean",
  "verify/spec.md",
  "verify/step_theater_v1.qnt",
  "verify/step_theater_v2.qnt",
  "verify/test_hypothesis_live.py",
  "verify/verify_scoring_sympy.py",
  "verify/verify_verdict_z3.py",
  "verify/verify_verdict_z3_v1_witness.py",
  "verify/vf.json",
  // Live TypeScript safety core & bridge locked to formal verification report freshness:
  "scripts/vf-bridge.ts",
  "src/lib/case-readiness.ts",
  "src/lib/case-timeline.ts",
  "src/lib/composure-history.ts",
  "src/lib/continuity-guard.ts",
  "src/lib/schema.ts",
  "src/lib/sealed-token.ts",
  "src/lib/secret-leak-guard.ts",
  "src/lib/session-idb.ts",
  "src/lib/storage.ts",
  "src/lib/verdict.ts",
] as const;

const FORBIDDEN_PATTERNS = [
  { label: "sorry", regex: /\bsorry\b/ },
  { label: "axiom", regex: /\baxiom\b/ },
  { label: "-deadlock", regex: /-deadlock\b/ },
] as const;

export interface VerifyAttestation {
  schemaVersion: 1;
  reportPath: "verify/verification_report.json";
  reportSha256: string;
  reportTimestamp: string;
  reportCheckCount: number;
  sourcesSha256: string;
  trackedFileCount: number;
}

function sha256Hex(content: Buffer | string): string {
  return createHash("sha256").update(content).digest("hex");
}

export function computeVerifyManifest(rootDir = ROOT): string {
  const lines = TRACKED_VERIFY_FILES.map((relPath) => {
    const content = readFileSync(join(rootDir, relPath));
    const digest = sha256Hex(content);
    return `${digest}  ${relPath}`;
  });
  return `${lines.join("\n")}\n`;
}

export function computeVerifyAttestation(rootDir = ROOT): VerifyAttestation {
  const reportRaw = readFileSync(join(rootDir, "verify", "verification_report.json"));
  const report = JSON.parse(reportRaw.toString("utf8")) as {
    timestamp?: string;
    checks?: unknown[];
  };
  const manifest = computeVerifyManifest(rootDir);
  return {
    schemaVersion: 1,
    reportPath: "verify/verification_report.json",
    reportSha256: sha256Hex(reportRaw),
    reportTimestamp: report.timestamp ?? "",
    reportCheckCount: Array.isArray(report.checks) ? report.checks.length : 0,
    sourcesSha256: sha256Hex(manifest),
    trackedFileCount: TRACKED_VERIFY_FILES.length,
  };
}

export function scanForbiddenTokens(rootDir = ROOT): string[] {
  const hits: string[] = [];
  for (const relPath of TRACKED_VERIFY_FILES) {
    if (!relPath.startsWith("verify/") || relPath.endsWith(".md")) continue;
    const text = readFileSync(join(rootDir, relPath), "utf8");
    const lines = text.split("\n");
    for (const [index, line] of lines.entries()) {
      for (const { label, regex } of FORBIDDEN_PATTERNS) {
        if (regex.test(line)) {
          hits.push(`${relPath}:${index + 1} contains forbidden token '${label}'`);
        }
      }
    }
  }
  return hits;
}

export function checkVerifyFreshness(rootDir = ROOT): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  errors.push(...scanForbiddenTokens(rootDir));

  let reportRaw: Buffer;
  let report: { verdict?: string; timestamp?: string; checks?: Array<{ passed?: boolean }> };
  try {
    reportRaw = readFileSync(join(rootDir, "verify", "verification_report.json"));
    report = JSON.parse(reportRaw.toString("utf8")) as {
      verdict?: string;
      timestamp?: string;
      checks?: Array<{ passed?: boolean }>;
    };
  } catch {
    errors.push("verify/verification_report.json is missing or unreadable");
    return { ok: false, errors };
  }

  if (report.verdict !== "pass") {
    errors.push(`verification_report.json verdict is '${report.verdict ?? "missing"}', expected 'pass'`);
  }
  if (!Array.isArray(report.checks) || report.checks.length < 18 || report.checks.some((c) => !c.passed)) {
    errors.push("verification_report.json has missing or failing checks");
  }

  let expectedManifest = "";
  try {
    expectedManifest = readFileSync(join(rootDir, "verify", "vf-sources.sha256"), "utf8");
  } catch {
    errors.push("verify/vf-sources.sha256 manifest is missing");
    return { ok: false, errors };
  }

  const actualManifest = computeVerifyManifest(rootDir);
  if (actualManifest !== expectedManifest) {
    errors.push(
      "verify/ sources changed without re-running `vf.py run .` and refreshing verify/vf-sources.sha256",
    );
  }

  let attestation: Partial<VerifyAttestation>;
  try {
    attestation = JSON.parse(
      readFileSync(join(rootDir, "verify", "vf-attestation.json"), "utf8"),
    ) as Partial<VerifyAttestation>;
  } catch {
    errors.push("verify/vf-attestation.json is missing or invalid JSON");
    return { ok: false, errors };
  }

  const actualReportSha = sha256Hex(reportRaw);
  const actualSourcesSha = sha256Hex(actualManifest);
  if (attestation.reportSha256 !== actualReportSha) {
    errors.push(
      "verify/verification_report.json hash does not match verify/vf-attestation.json (report was modified or swapped)",
    );
  }
  if (attestation.sourcesSha256 !== actualSourcesSha) {
    errors.push(
      "verify/vf-sources.sha256 hash does not match verify/vf-attestation.json",
    );
  }
  if (attestation.reportTimestamp !== report.timestamp) {
    errors.push("verify/vf-attestation.json reportTimestamp does not match verification_report.json");
  }
  if (attestation.reportCheckCount !== (report.checks?.length ?? 0)) {
    errors.push("verify/vf-attestation.json reportCheckCount does not match verification_report.json");
  }
  if (attestation.trackedFileCount !== TRACKED_VERIFY_FILES.length) {
    errors.push("verify/vf-attestation.json trackedFileCount does not match TRACKED_VERIFY_FILES");
  }

  return { ok: errors.length === 0, errors };
}

if (process.argv[1]?.endsWith("check-verify-freshness.ts")) {
  if (process.argv.includes("--write")) {
    const manifest = computeVerifyManifest();
    writeFileSync(MANIFEST_PATH, manifest, "utf8");
    const attestation = computeVerifyAttestation();
    writeFileSync(ATTESTATION_PATH, `${JSON.stringify(attestation, null, 2)}\n`, "utf8");
    console.log(
      `Updated ${MANIFEST_PATH} & ${ATTESTATION_PATH} (${TRACKED_VERIFY_FILES.length} files, report sha256 ${attestation.reportSha256.slice(0, 12)}...).`,
    );
  } else {
    const result = checkVerifyFreshness();
    if (!result.ok) {
      for (const error of result.errors) console.error(`VERIFY_FRESHNESS_FAIL: ${error}`);
      process.exit(1);
    }
    console.log(
      `VERIFY_FRESHNESS_OK: ${TRACKED_VERIFY_FILES.length} formal source files + verification_report.json bound by attestation, 0 forbidden tokens.`,
    );
  }
}
