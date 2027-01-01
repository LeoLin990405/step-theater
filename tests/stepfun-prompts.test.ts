import { describe, expect, it } from "vitest";
import { getFlagshipCase } from "../src/cases";
import { createInitialLedger, type SessionLedger, type StageBeat } from "../src/lib/schema";
import {
  buildAccusationMessages,
  buildCompactTurnDigest,
  buildForgeMessages,
  buildTurnMessages,
} from "../src/lib/stepfun-prompts";

const blueprint = getFlagshipCase("last-signal-deck-4");

function beat(overrides: Partial<StageBeat> = {}): StageBeat {
  return {
    ...blueprint.openingScene,
    mood: "tension",
    speakerId: "narrator",
    speakerName: "Narrator",
    dialogue: "The room waits.",
    ...overrides,
  };
}

function section(content: string, start: string, end?: string): string {
  const afterStart = content.split(start)[1] ?? "";
  return end ? (afterStart.split(end)[0] ?? "") : afterStart;
}

function normalize(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function compact(value: string, maxLength: number): string {
  const normalized = normalize(value);
  return normalized.length <= maxLength
    ? normalized
    : `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

function historyWithLongTurns(count: number): SessionLedger["history"] {
  return Array.from({ length: count }, (_, turn) => ({
    turn,
    playerAction: `ACTION_${turn}_${"x".repeat(180)}`,
    presentedClueId: turn % 2 === 0 ? `clue_${turn}` : undefined,
    beat: beat({
      speakerId: turn % 2 === 0 ? "suspect_voss" : "suspect_lind",
      speakerName: turn % 2 === 0 ? "Henrik Voss" : "Dr. Clara Lind",
      dialogue: `DIALOGUE_${turn}_${"y".repeat(360)}`,
    }),
  }));
}

function legacyDigest(ledger: SessionLedger): string {
  return [...ledger.history]
    .sort((left, right) => left.turn - right.turn)
    .map((entry) =>
      [
        `Turn ${entry.turn}`,
        compact(entry.playerAction, 140),
        entry.presentedClueId ? compact(entry.presentedClueId, 120) : "—",
        compact(entry.beat.speakerName, 80),
        compact(entry.beat.dialogue, 240),
      ].join(" | "),
    )
    .join("\n");
}

describe("Step 5 prompt craft", () => {
  it("builds a chronological compact turn digest instead of serialized history", () => {
    const ledger: SessionLedger = {
      ...createInitialLedger(blueprint, "session_prompt_digest"),
      history: [
        {
          turn: 2,
          playerAction: "Press Voss on the lift",
          presentedClueId: "clue_burnt_relay",
          beat: beat({
            speakerId: "suspect_voss",
            speakerName: "Henrik Voss",
            dialogue: "The lift was silent.",
          }),
        },
        {
          turn: 0,
          playerAction: "Opening scene",
          beat: blueprint.openingScene,
        },
        {
          turn: 1,
          playerAction: "Ask  Lind\nabout optics",
          beat: beat({
            speakerId: "suspect_lind",
            speakerName: "Dr. Clara Lind",
            dialogue: "The laser was already calibrated.",
          }),
        },
      ],
    };

    expect(buildCompactTurnDigest(ledger)).toBe(
      [
        `Turn 0 | Opening scene | — | Narrator | ${blueprint.openingScene.dialogue}`,
        "Turn 1 | Ask Lind about optics | — | Dr. Clara Lind | The laser was already calibrated.",
        "Turn 2 | Press Voss on the lift | clue_burnt_relay | Henrik Voss | The lift was silent.",
      ].join("\n"),
    );
  });

  it("keeps seven-turn digests byte-for-byte compatible with the legacy format", () => {
    const ledger: SessionLedger = {
      ...createInitialLedger(blueprint, "session_prompt_seven_turn_boundary"),
      history: historyWithLongTurns(7).reverse(),
    };

    expect(buildCompactTurnDigest(ledger)).toBe(legacyDigest(ledger));
  });

  it("compresses fifteen turns into chronological anchors plus six full recent turns", () => {
    const history = historyWithLongTurns(15);
    const ledger: SessionLedger = {
      ...createInitialLedger(blueprint, "session_prompt_fifteen_turns"),
      history: [...history].reverse(),
    };
    const digest = buildCompactTurnDigest(ledger);
    const lines = digest.split("\n");
    const turns = lines.map((line) => Number(line.match(/^Turn (\d+)/)?.[1]));

    expect(turns).toEqual(Array.from({ length: 15 }, (_, turn) => turn));
    for (const [index, line] of lines.entries()) {
      const parts = line.split(" | ");
      if (index < 9) {
        expect(parts).toHaveLength(4);
        expect(parts[0]).toBe(`Turn ${index}`);
        expect(parts[3]?.length).toBeLessThanOrEqual(64);
        expect(line).not.toContain(`ACTION_${index}_`);
      } else {
        expect(parts).toHaveLength(5);
        expect(parts[1]).toBe(normalize(history[index]?.playerAction ?? ""));
        expect(parts[4]?.length).toBeLessThanOrEqual(150);
        expect(parts[4]).not.toBe(history[index]?.beat.dialogue);
      }
    }

    const legacy = legacyDigest(ledger);
    expect(digest.length).toBeLessThan(legacy.length * 0.55);
    expect(Math.ceil(digest.length / 4)).toBeLessThan(Math.ceil(legacy.length / 4) * 0.55);
  });

  it("caps recorded statements to the latest eight with 140-character quotes", () => {
    const ledger: SessionLedger = {
      ...createInitialLedger(blueprint, "session_prompt_statement_cap"),
      statements: Array.from({ length: 12 }, (_, turn) => ({
        turn,
        suspectId: "suspect_voss",
        speakerName: "Henrik Voss",
        quote: `QUOTE_${turn}_${"q".repeat(200)}`,
      })),
    };
    const content = buildTurnMessages(blueprint, ledger, { action: "Continue" })[1]?.content ?? "";
    const recorded = section(content, "Recorded statements:", "CLUE_SECTIONS");
    const statementTurns = [...recorded.matchAll(/^- Turn (\d+)/gm)].map((match) => Number(match[1]));
    const quoteLines = recorded.split("\n").filter((line) => line.startsWith("- Turn "));

    expect(statementTurns).toEqual([4, 5, 6, 7, 8, 9, 10, 11]);
    expect(recorded).not.toContain("Turn 3 |");
    for (const line of quoteLines) {
      expect(line.split(" | ")[2]?.length).toBeLessThanOrEqual(140);
    }
  });

  it("keeps Message 0 identical for initial and fifteen-turn ledgers", () => {
    const initialLedger = createInitialLedger(blueprint, "session_prompt_immutable_prefix");
    const laterLedger: SessionLedger = {
      ...initialLedger,
      turn: 15,
      history: historyWithLongTurns(15),
    };
    const initial = buildTurnMessages(blueprint, initialLedger, { action: "Begin" });
    const later = buildTurnMessages(blueprint, laterLedger, { action: "Continue" });

    expect(later[0]).toEqual(initial[0]);
    expect(later[0]?.content).toBe(initial[0]?.content);
  });

  it("separates unlocked, investigation-locked, and puzzle-gated clues", () => {
    const ledger = createInitialLedger(blueprint, "session_prompt_sections");
    const content = buildTurnMessages(blueprint, ledger, {
      action: "Question Voss about the engine room",
      targetSuspectId: "suspect_voss",
    })[1]?.content ?? "";

    const unlocked = section(content, "UNLOCKED_CLUES", "INVESTIGATION_LOCKED_CLUES");
    const locked = section(content, "INVESTIGATION_LOCKED_CLUES", "PUZZLE_GATED_CLUE");
    const puzzleGated = section(content, "PUZZLE_GATED_CLUE", "UNVERIFIED_CONTRADICTIONS");

    expect(unlocked).toContain("clue_burnt_relay");
    expect(unlocked).not.toContain("clue_micro_shear");
    expect(locked).toContain("clue_smoke_buzzer");
    expect(locked).not.toContain("clue_micro_shear");
    expect(puzzleGated).toContain("clue_micro_shear");
    expect(puzzleGated).toContain("puzzleSolved=false");
    expect(content).not.toContain('"history"');
    expect(content).not.toContain('"playerAction"');
  });

  it("includes the unlocked puzzle reward with its full summary after solving", () => {
    const reward = blueprint.clues.find((clue) => clue.id === blueprint.puzzle.unlocksClueId);
    expect(reward).toBeDefined();
    const ledger: SessionLedger = {
      ...createInitialLedger(blueprint, "session_prompt_solved_puzzle"),
      puzzleSolved: true,
      unlockedClueIds: [
        ...createInitialLedger(blueprint, "session_prompt_solved_puzzle").unlockedClueIds,
        blueprint.puzzle.unlocksClueId,
      ],
    };
    const content = buildTurnMessages(blueprint, ledger, { action: "Inspect the reward clue" })[1]?.content ?? "";
    const unlocked = section(content, "UNLOCKED_CLUES", "INVESTIGATION_LOCKED_CLUES");

    expect(unlocked).toContain(blueprint.puzzle.unlocksClueId);
    expect(unlocked).toContain(reward?.summary ?? "");
  });

  it("provides an unverified contradiction trigger table and distinct suspect voices", () => {
    const ledger: SessionLedger = {
      ...createInitialLedger(blueprint, "session_prompt_voices"),
      verifiedContradictionIds: ["c2_voss_shear"],
    };
    const messages = buildTurnMessages(blueprint, ledger, {
      action: "Present the burnt relay slip",
      presentedClueId: "clue_burnt_relay",
    });
    const content = messages[1]?.content ?? "";
    const system = messages[0]?.content ?? "";

    const contradictions = section(content, "UNVERIFIED_CONTRADICTIONS");
    const voices = section(system, "SUSPECT_VOICE_GUIDELINES");

    expect(contradictions).toContain("c1_voss_lift");
    expect(contradictions).toContain("Present clue_burnt_relay to suspect_voss");
    expect(contradictions).not.toContain("c2_voss_shear");
    for (const suspect of blueprint.suspects) {
      expect(voices).toContain(suspect.name);
    }
    const voiceLines = voices.split("\n").filter((line) => line.includes("Voice:"));
    expect(voiceLines).toHaveLength(3);
    expect(new Set(voiceLines).size).toBe(3);
  });

  it("keeps Message 0 byte-for-byte immutable while Message 1 carries all turn state", () => {
    const initialLedger = createInitialLedger(blueprint, "session_cache_prefix");
    const laterLedger: SessionLedger = {
      ...initialLedger,
      turn: 5,
      puzzleSolved: true,
      verifiedContradictionIds: ["c1_voss_lift"],
      suspectComposure: { ...initialLedger.suspectComposure, suspect_voss: 31 },
    };
    const initial = buildTurnMessages(blueprint, initialLedger, {
      action: "Question Voss about the engine room",
    });
    const later = buildTurnMessages(blueprint, laterLedger, {
      action: "Present the burnt relay slip",
      presentedClueId: "clue_burnt_relay",
    });

    expect(later[0]).toEqual(initial[0]);
    expect(later[0]?.content).toBe(initial[0]?.content);
    expect(later[0]?.content).toContain("Server-authoritative case:");
    expect(later[0]?.content).toContain("SUSPECT_VOICE_GUIDELINES");
    expect(later[0]?.content).not.toContain("CURRENT_STATE");
    expect(later[0]?.content).not.toContain("COMPACT_TURN_DIGEST");
    expect(later[1]?.content).toContain("CURRENT_STATE");
    expect(later[1]?.content).toContain("CLUE_SECTIONS");
    expect(later[1]?.content).toContain("UNVERIFIED_CONTRADICTIONS");
    expect(later[1]?.content).toContain("COMPACT_TURN_DIGEST");
    expect(later[1]?.content).toContain("PLAYER_ACTION");
    expect(later[1]?.content).toContain("Present the burnt relay slip");
  });

  it("teaches Step 5 to use crisp ensemble interjections without exposing secrets", () => {
    const content = buildTurnMessages(blueprint, createInitialLedger(blueprint, "session_interjection_prompt"), {
      action: "Question the room",
    })[0]?.content ?? "";

    expect(content).toContain("ENSEMBLE_INTERJECTION");
    expect(content).toContain("another suspect");
    expect(content).toContain("one sentence");
    expect(content).toContain("220 characters");
    expect(content).toContain("Never reveal hiddenTruth");
  });

  it("asks the Narrator for only an accusation epilogue explanation", () => {
    const ledger: SessionLedger = {
      ...createInitialLedger(blueprint, "session_accusation_prompt"),
      history: [
        {
          turn: 4,
          playerAction: "HISTORY_SENTINEL must stay out of the system prompt",
          beat: beat({ dialogue: "A recorded line that should not be serialized here." }),
        },
      ],
    };
    const accusation = {
      suspectId: blueprint.hiddenTruth.culpritId,
      clueIds: blueprint.hiddenTruth.keyContradictions.map((contradiction) => contradiction.clueId),
      motive: blueprint.hiddenTruth.realMotive,
    };
    const messages = buildAccusationMessages(blueprint, ledger, accusation);
    const system = messages[0]?.content ?? "";
    const user = messages[1]?.content ?? "";

    expect(messages).toHaveLength(2);
    expect(messages[0]?.role).toBe("system");
    expect(messages[1]?.role).toBe("user");
    expect(system).toContain("Narrator");
    expect(system).toContain('ONLY { "explanation": "..." }');
    expect(system).toContain("2-4 sentence");
    expect(system).toContain("under 700 characters");
    expect(system).toContain("Do NOT include score, outcome, or any other keys");
    expect(system).toContain("server-authoritative");
    expect(system).not.toMatch(/Score from 0 to 100|Use outcome solved/);
    expect(system).not.toContain('"history"');
    expect(system).not.toContain("HISTORY_SENTINEL");
    expect(system).not.toContain("Ledger:");
    expect(system.endsWith(`Case:\n${JSON.stringify(blueprint)}`)).toBe(true);
    expect(JSON.parse(user)).toEqual({
      accusation,
      unlockedClueIds: ledger.unlockedClueIds,
      verifiedContradictionIds: ledger.verifiedContradictionIds,
      puzzleSolved: ledger.puzzleSolved,
    });
    expect(user).not.toContain("HISTORY_SENTINEL");
  });

  it("makes choice, unlock, and contradiction constraints explicit", () => {
    const system = buildTurnMessages(blueprint, createInitialLedger(blueprint, "session_director_rules"), {
      action: "Inspect the public crime scene",
    })[0]?.content ?? "";

    expect(system).toContain(
      "CHOICES_RULE: Every choice's suggestedClueId MUST be null OR an ID currently listed in UNLOCKED_CLUES.",
    );
    expect(system).toContain(
      "NEVER put an ID from INVESTIGATION_LOCKED_CLUES or PUZZLE_GATED_CLUE in choices[].suggestedClueId.",
    );
    expect(system).toContain(
      "UNLOCK_RULE: When the player's action inspects a location or presses a suspect tied to an ID in INVESTIGATION_LOCKED_CLUES, unlock 1 relevant clue ID in unlockedClueIds",
    );
    expect(system).toContain(
      "never re-unlock already unlocked clues; never unlock PUZZLE_GATED_CLUE while puzzleSolved is false).",
    );
    expect(system).toContain(
      "CONTRADICTION_RULE: Emit contradictionVerified ONLY when PLAYER_ACTION explicitly includes presentedClueId matching that contradiction's clueId",
    );
    expect(system).toContain("targetSuspectId matching its suspectId");
    expect(system).toContain(
      "that clue is in UNLOCKED_CLUES, and that contradiction is in UNVERIFIED_CONTRADICTIONS.",
    );
    expect(system).toContain(
      "If PLAYER_ACTION omits presentedClueId, contradictionVerified MUST be null.",
    );
  });

  it("pins forged episodes to custom_noir and supports all three puzzle kinds", () => {
    const content = buildForgeMessages("A missing astronaut aboard an orbital greenhouse.")[0]?.content ?? "";

    expect(content).toContain('"theme": "custom_noir"');
    expect(content).toContain("code_lock");
    expect(content).toContain("switch_board");
    expect(content).toContain("redacted_doc");
    expect(content).toContain(
      "hintClueId MUST reference a clue with startsUnlocked: true; unlocksClueId MUST reference a clue with startsUnlocked: false; if puzzle.kind is code_lock or switch_board set redactedLines to null; if puzzle.kind is redacted_doc provide 3 to 5 redactedLines.",
    );
  });
});
