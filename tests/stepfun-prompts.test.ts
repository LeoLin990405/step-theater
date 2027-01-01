import { describe, expect, it } from "vitest";
import { getFlagshipCase } from "../src/cases";
import { createInitialLedger, type SessionLedger, type StageBeat } from "../src/lib/schema";
import {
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

  it("pins forged episodes to custom_noir and supports all three puzzle kinds", () => {
    const content = buildForgeMessages("A missing astronaut aboard an orbital greenhouse.")[0]?.content ?? "";

    expect(content).toContain('"theme": "custom_noir"');
    expect(content).toContain("code_lock");
    expect(content).toContain("switch_board");
    expect(content).toContain("redacted_doc");
  });
});
