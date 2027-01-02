import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const MANIFEST_PATH = join(ROOT, "verify", "vf-sources.sha256");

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
  "verify/vf.json",
  // Live TypeScript safety core locked to formal verification report freshness:
  "src/lib/continuity-guard.ts",
  "src/lib/schema.ts",
  "src/lib/sealed-token.ts",
  "src/lib/secret-leak-guard.ts",
  "src/lib/verdict.ts",
] as const;

const FORBIDDEN_PATTERNS = [
  { label: "sorry", regex: /\bsorry\b/ },
  { label: "axiom", regex: /\baxiom\b/ },
  { label: "-deadlock", regex: /-deadlock\b/ },
] as const;

export function computeVerifyManifest(rootDir = ROOT): string {
  const lines = TRACKED_VERIFY_FILES.map((relPath) => {
    const content = readFileSync(join(rootDir, relPath));
    const digest = createHash("sha256").update(content).digest("hex");
    return `${digest}  ${relPath}`;
  });
  return `${lines.join("\n")}\n`;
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

  const report = JSON.parse(
    readFileSync(join(rootDir, "verify", "verification_report.json"), "utf8"),
  ) as { verdict?: string; checks?: Array<{ passed?: boolean }> };
  if (report.verdict !== "pass") {
    errors.push(`verification_report.json verdict is '${report.verdict ?? "missing"}', expected 'pass'`);
  }
  if (!Array.isArray(report.checks) || report.checks.length < 11 || report.checks.some((c) => !c.passed)) {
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

  return { ok: errors.length === 0, errors };
}

if (process.argv[1]?.endsWith("check-verify-freshness.ts")) {
  if (process.argv.includes("--write")) {
    const manifest = computeVerifyManifest();
    writeFileSync(MANIFEST_PATH, manifest, "utf8");
    console.log(`Updated ${MANIFEST_PATH} (${TRACKED_VERIFY_FILES.length} files).`);
  } else {
    const result = checkVerifyFreshness();
    if (!result.ok) {
      for (const error of result.errors) console.error(`VERIFY_FRESHNESS_FAIL: ${error}`);
      process.exit(1);
    }
    console.log(`VERIFY_FRESHNESS_OK: ${TRACKED_VERIFY_FILES.length} formal source files match manifest, 0 forbidden tokens.`);
  }
}
