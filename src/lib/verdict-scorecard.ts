import type { AccusationResult, PublicCaseView } from "./schema";

const OUTCOME_LABELS: Record<AccusationResult["outcome"], string> = {
  solved: "Solved",
  partial: "Partial",
  cold_case: "Cold case",
};

export function formatVerdictScorecard(
  caseView: PublicCaseView,
  verdict: AccusationResult,
  turnCount: number,
): string {
  const relevantTotal = verdict.coveredContradictionIds.length + verdict.missedContradictionIds.length;
  return [
    "Step Theater — Case Scorecard",
    `Case: ${caseView.title}`,
    `Result: ${OUTCOME_LABELS[verdict.outcome]}`,
    `Score: ${verdict.score}/100`,
    `Turns: ${turnCount}`,
    `Contradictions pinned: ${verdict.coveredContradictionIds.length}/${relevantTotal}`,
  ].join("\n");
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapText(value: string, maxCharacters: number): string[] {
  const lines: string[] = [];
  for (const paragraph of value.replace(/\r\n/g, "\n").split("\n")) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length > maxCharacters && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

const MAX_SVG_TITLE_LINES = 3;

function fitTitleLines(lines: string[], maxCharacters: number): string[] {
  if (lines.length <= MAX_SVG_TITLE_LINES) return lines;
  const kept = lines.slice(0, MAX_SVG_TITLE_LINES);
  const last = kept[MAX_SVG_TITLE_LINES - 1] ?? "";
  kept[MAX_SVG_TITLE_LINES - 1] =
    last.length >= maxCharacters ? `${last.slice(0, Math.max(1, maxCharacters - 1)).trimEnd()}…` : `${last}…`;
  return kept;
}

export function renderVerdictPlaybillSvg(
  caseView: PublicCaseView,
  verdict: AccusationResult,
  turnCount: number,
): string {
  const wrappedLines = wrapText(caseView.title, 26);
  const titleLines = fitTitleLines(wrappedLines, 26);
  const titleFontSize = titleLines.length >= 3 ? 44 : 54;
  const titleSpacing = titleLines.length >= 3 ? 52 : 62;
  const titleStartY = titleLines.length >= 3 ? 440 : 455;
  const outcome = OUTCOME_LABELS[verdict.outcome];
  const relevantTotal = verdict.coveredContradictionIds.length + verdict.missedContradictionIds.length;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1500" viewBox="0 0 1200 1500" role="img" aria-label="${escapeXml(`${caseView.title} verdict playbill`)}">
  <rect width="1200" height="1500" fill="#12151C"/>
  <rect x="46" y="46" width="1108" height="1408" fill="none" stroke="#E5A93B" stroke-width="3"/>
  <rect x="70" y="70" width="1060" height="1360" fill="none" stroke="#EAE4D7" stroke-opacity=".18"/>
  <circle cx="600" cy="250" r="126" fill="none" stroke="#E5A93B" stroke-opacity=".28" stroke-width="2"/>
  <path d="M600 96V404M446 250H754" stroke="#E5A93B" stroke-opacity=".12" stroke-width="2"/>
  <text x="600" y="150" text-anchor="middle" fill="#E6E2D8" font-family="Georgia, 'Times New Roman', serif" font-size="34" letter-spacing="6">STEP THEATER</text>
  <text x="600" y="270" text-anchor="middle" fill="#E5A93B" font-family="Georgia, 'Times New Roman', serif" font-size="76">${escapeXml(outcome)}</text>
  <text x="600" y="330" text-anchor="middle" fill="#9BA3B0" font-family="'Courier New', monospace" font-size="24" letter-spacing="4">VERDICT PLAYBILL</text>
  ${titleLines
    .map(
      (line, index) =>
        `<text x="600" y="${titleStartY + index * titleSpacing}" text-anchor="middle" fill="#EAE4D7" font-family="Georgia, 'Times New Roman', serif" font-size="${titleFontSize}">${escapeXml(line)}</text>`,
    )
    .join("\n  ")}
  <path d="M250 650H950" stroke="#EAE4D7" stroke-opacity=".22" stroke-width="2"/>
  <text x="600" y="770" text-anchor="middle" fill="#E5A93B" font-family="Georgia, 'Times New Roman', serif" font-size="128">${verdict.score}</text>
  <text x="600" y="820" text-anchor="middle" fill="#9BA3B0" font-family="'Courier New', monospace" font-size="24" letter-spacing="4">CASE SCORE</text>
  <text x="600" y="970" text-anchor="middle" fill="#E6E2D8" font-family="'Courier New', monospace" font-size="30">TURNS ${turnCount}</text>
  <text x="600" y="1030" text-anchor="middle" fill="#E6E2D8" font-family="'Courier New', monospace" font-size="30">CONTRADICTIONS ${verdict.coveredContradictionIds.length}/${relevantTotal}</text>
  <path d="M420 1140H780" stroke="#C94038" stroke-width="6"/>
  <text x="600" y="1220" text-anchor="middle" fill="#9BA3B0" font-family="Georgia, 'Times New Roman', serif" font-size="28" font-style="italic">The curtain falls. The ledger remains.</text>
  <text x="600" y="1350" text-anchor="middle" fill="#9BA3B0" font-family="'Courier New', monospace" font-size="20" letter-spacing="3">ARCHIVAL KEEPSAKE · NO SPOILERS</text>
</svg>`;
}
