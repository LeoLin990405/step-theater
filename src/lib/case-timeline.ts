import type { PublicCaseView, SessionLedger } from "./schema";

export type TimelineSourceKind = "clue" | "alibi" | "statement";

export interface TimelineEvent {
  id: string;
  timeLabel: string;
  minuteOfDay: number;
  endMinuteOfDay?: number;
  kind: TimelineSourceKind;
  title: string;
  detail: string;
  clueId?: string;
  suspectId?: string;
  overlapsSuspectIds: string[];
}

const TIME_PATTERN = /\b([01]?\d|2[0-3]):([0-5]\d)\b/g;
const RANGE_PATTERN = /\b([01]?\d|2[0-3]):([0-5]\d)\s*(?:to|–|-|until)\s*([01]?\d|2[0-3]):([0-5]\d)\b/gi;

function toMinute(hours: string, minutes: string): number {
  return Number(hours) * 60 + Number(minutes);
}

function formatMinute(total: number): string {
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function extractTimeWindows(text: string): Array<{ start: number; end?: number; label: string }> {
  const windows: Array<{ start: number; end?: number; label: string }> = [];
  const coveredStarts = new Set<number>();

  for (const match of text.matchAll(RANGE_PATTERN)) {
    const start = toMinute(match[1]!, match[2]!);
    const end = toMinute(match[3]!, match[4]!);
    if (end >= start) {
      windows.push({ start, end, label: `${formatMinute(start)}–${formatMinute(end)}` });
      coveredStarts.add(start);
      coveredStarts.add(end);
    }
  }

  for (const match of text.matchAll(TIME_PATTERN)) {
    const start = toMinute(match[1]!, match[2]!);
    if (coveredStarts.has(start)) continue;
    coveredStarts.add(start);
    windows.push({ start, label: formatMinute(start) });
  }

  return windows;
}

/**
 * Deterministically extracts a public chronological event timeline from unlocked clues,
 * suspect public alibis, and recorded statements. Never reads or exposes hiddenTruth.
 */
export function buildPublicCaseTimeline(
  caseView: PublicCaseView,
  ledger: SessionLedger,
): TimelineEvent[] {
  const unlocked = new Set(ledger.unlockedClueIds);
  const events: TimelineEvent[] = [];
  const alibiWindows: Array<{ suspectId: string; start: number; end: number }> = [];

  for (const suspect of caseView.suspects) {
    const windows = extractTimeWindows(suspect.publicAlibi);
    for (const [index, window] of windows.entries()) {
      const end = window.end ?? window.start;
      alibiWindows.push({ suspectId: suspect.id, start: window.start, end });
      events.push({
        id: `alibi:${suspect.id}:${index}:${window.start}`,
        timeLabel: window.label,
        minuteOfDay: window.start,
        ...(window.end !== undefined ? { endMinuteOfDay: window.end } : {}),
        kind: "alibi",
        title: `${suspect.name} · Public alibi`,
        detail: suspect.publicAlibi,
        suspectId: suspect.id,
        overlapsSuspectIds: [],
      });
    }
  }

  for (const clue of caseView.clues) {
    if (!unlocked.has(clue.id)) continue;
    const windows = extractTimeWindows(`${clue.title} ${clue.summary}`);
    for (const [index, window] of windows.entries()) {
      const overlaps = [
        ...new Set(
          alibiWindows
            .filter((alibi) => window.start >= alibi.start && window.start <= alibi.end)
            .map((alibi) => alibi.suspectId),
        ),
      ];
      events.push({
        id: `clue:${clue.id}:${index}:${window.start}`,
        timeLabel: window.label,
        minuteOfDay: window.start,
        ...(window.end !== undefined ? { endMinuteOfDay: window.end } : {}),
        kind: "clue",
        title: clue.title,
        detail: clue.summary,
        clueId: clue.id,
        overlapsSuspectIds: overlaps,
      });
    }
  }

  for (const [statementIndex, statement] of ledger.statements.entries()) {
    const windows = extractTimeWindows(statement.quote);
    for (const [index, window] of windows.entries()) {
      events.push({
        id: `statement:${statement.turn}:${statementIndex}:${index}:${window.start}`,
        timeLabel: window.label,
        minuteOfDay: window.start,
        ...(window.end !== undefined ? { endMinuteOfDay: window.end } : {}),
        kind: "statement",
        title: `Turn ${String(statement.turn).padStart(2, "0")} · ${statement.speakerName}`,
        detail: statement.quote,
        suspectId: statement.suspectId,
        overlapsSuspectIds: [],
      });
    }
  }

  const kindOrder: Record<TimelineSourceKind, number> = { clue: 0, alibi: 1, statement: 2 };
  events.sort(
    (left, right) =>
      left.minuteOfDay - right.minuteOfDay ||
      kindOrder[left.kind] - kindOrder[right.kind] ||
      left.id.localeCompare(right.id),
  );
  return events;
}
