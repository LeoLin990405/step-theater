import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  DeductionBoard,
  confrontWithLink,
  getVerifiedContradictionLinks,
  toggleHypothesisLink,
} from "../src/components/DeductionBoard";
import { StageShell } from "../src/components/StageShell";
import { getFlagshipCase } from "../src/cases";
import {
  createInitialLedger,
  projectPublicCase,
  type StageBeat,
} from "../src/lib/schema";
import {
  createReplaySession,
  createStoredSession,
  loadSession,
  saveSession,
  sessionKey,
  type HypothesisLink,
  type SessionStorage,
} from "../src/lib/storage";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const blueprint = getFlagshipCase("last-signal-deck-4");
const caseView = projectPublicCase(blueprint, ["clue_burnt_relay", "clue_otdr_spike"]);
const baseLedger = createInitialLedger(blueprint, "session_board_test");
const contradictionBeat: StageBeat = {
  ...caseView.openingScene,
  speakerId: "suspect_voss",
  speakerName: "Henrik Voss",
  dialogue: "I never left the engine room after half past one.",
  contradictionVerified: {
    contradictionId: "c1_voss_lift",
    suspectId: "suspect_voss",
    clueId: "clue_burnt_relay",
    explanation: "The relay slip places Voss on Deck 4 at 02:11.",
  },
};
const ledger = {
  ...baseLedger,
  turn: 1,
  verifiedContradictionIds: ["c1_voss_lift"],
  history: [
    ...baseLedger.history,
    { turn: 1, playerAction: "Present the relay slip", beat: contradictionBeat },
  ],
};

function memoryStorage(): SessionStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
    key: (index) => [...values.keys()][index] ?? null,
    get length() {
      return values.size;
    },
  };
}

describe("Task 10 deduction board", () => {
  it("renders verified contradictions as solid crimson braided links", () => {
    const markup = renderToStaticMarkup(
      <DeductionBoard
        open
        caseView={caseView}
        ledger={ledger}
        hypothesisLinks={[{ suspectId: "suspect_voss", clueId: "clue_otdr_spike" }]}
        onToggleLink={() => undefined}
        onConfront={() => undefined}
        onClose={() => undefined}
      />,
    );

    expect(markup).toContain('data-deduction-board="true"');
    expect(markup).toContain('data-link-type="verified"');
    expect(markup).toContain('data-suspect-id="suspect_voss"');
    expect(markup).toContain('data-clue-id="clue_burnt_relay"');
    expect(markup).toContain('stroke="#C94038"');
    expect(markup).toContain("Henrik Voss");
    expect(markup).toContain("Burnt Lift Relay Slip");
  });

  it("renders player hypotheses as dashed amber links and exposes confrontation", () => {
    const markup = renderToStaticMarkup(
      <DeductionBoard
        open
        caseView={caseView}
        ledger={ledger}
        hypothesisLinks={[{ suspectId: "suspect_voss", clueId: "clue_otdr_spike" }]}
        onToggleLink={() => undefined}
        onConfront={() => undefined}
        onClose={() => undefined}
      />,
    );

    expect(markup).toContain('data-link-type="hypothesis"');
    expect(markup).toContain('data-suspect-id="suspect_voss"');
    expect(markup).toContain('data-clue-id="clue_otdr_spike"');
    expect(markup).toContain('stroke="#E5A93B"');
    expect(markup).toContain('stroke-dasharray="8 8"');
    expect(markup).toContain("Confront on stage");
  });

  it("toggles hypothesis links without duplicates and confronts with exact IDs", () => {
    const link: HypothesisLink = { suspectId: "suspect_voss", clueId: "clue_otdr_spike" };
    const added = toggleHypothesisLink([], link.suspectId, link.clueId);
    const onConfront = vi.fn();

    expect(added).toEqual([link]);
    expect(toggleHypothesisLink(added, link.suspectId, link.clueId)).toEqual([]);
    confrontWithLink(link, onConfront);
    expect(onConfront).toHaveBeenCalledOnce();
    expect(onConfront).toHaveBeenCalledWith("suspect_voss", "clue_otdr_spike");
  });

  it("derives verified links only from recorded contradiction beats", () => {
    expect(getVerifiedContradictionLinks(caseView, ledger)).toEqual([
      {
        contradictionId: "c1_voss_lift",
        suspectId: "suspect_voss",
        clueId: "clue_burnt_relay",
        explanation: "The relay slip places Voss on Deck 4 at 02:11.",
      },
    ]);
    expect(getVerifiedContradictionLinks(caseView, baseLedger)).toEqual([]);
  });

  it("renders a stacked mobile board alongside the full desktop SVG canvas", () => {
    const markup = renderToStaticMarkup(
      <DeductionBoard
        open
        caseView={caseView}
        ledger={ledger}
        hypothesisLinks={[{ suspectId: "suspect_voss", clueId: "clue_otdr_spike" }]}
        onToggleLink={() => undefined}
        onConfront={() => undefined}
        onClose={() => undefined}
      />,
    );

    const mobile = markup.split('data-deduction-mobile="true"')[1]?.split('data-deduction-desktop="true"')[0] ?? "";
    const desktop = markup.split('data-deduction-desktop="true"')[1] ?? "";

    expect(mobile).toContain("Verified contradictions");
    expect(mobile).toContain("The relay slip places Voss on Deck 4 at 02:11.");
    expect(mobile).toContain("Amber hypotheses");
    expect(mobile).toContain("Confront on stage");
    expect(mobile).toContain('data-mobile-suspect="suspect_voss"');
    expect(mobile).toContain('data-mobile-clue="clue_burnt_relay"');
    expect(mobile).not.toContain("min-w-[1080px]");
    expect(desktop).toContain("min-w-[1080px]");
    expect(desktop).toContain('data-link-type="verified"');
    expect(markup).toContain("md:hidden");
    expect(markup).toContain("hidden md:block");
  });

  it("opens the board from the stage header", () => {
    const session = createStoredSession(caseView);
    const markup = renderToStaticMarkup(<StageShell session={session} />);

    expect(markup).toContain(">Board<");
  });
});

describe("Task 10 hypothesis persistence", () => {
  it("loads legacy sessions without hypothesisLinks with a safe empty default", () => {
    const storage = memoryStorage();
    const session = createStoredSession(caseView);
    const { hypothesisLinks: _hypothesisLinks, ...legacy } = session;
    storage.setItem(sessionKey(session.sessionId), JSON.stringify(legacy));

    expect(loadSession(session.sessionId, storage)?.hypothesisLinks).toEqual([]);
  });

  it("persists independent hypothesis links per session", () => {
    const storage = memoryStorage();
    const first = createStoredSession(caseView);
    const second = createStoredSession(caseView);
    first.hypothesisLinks = [{ suspectId: "suspect_voss", clueId: "clue_burnt_relay" }];
    second.hypothesisLinks = [{ suspectId: "suspect_lind", clueId: "clue_otdr_spike" }];

    expect(saveSession(first, storage)).toBe(true);
    expect(saveSession(second, storage)).toBe(true);
    expect(loadSession(first.sessionId, storage)?.hypothesisLinks).toEqual(first.hypothesisLinks);
    expect(loadSession(second.sessionId, storage)?.hypothesisLinks).toEqual(second.hypothesisLinks);
  });

  it("clears hypothesis links on replay", () => {
    const session = createStoredSession(caseView);
    session.hypothesisLinks = [{ suspectId: "suspect_voss", clueId: "clue_burnt_relay" }];
    const replay = createReplaySession(session.caseView);

    expect(replay.sessionId).not.toBe(session.sessionId);
    expect(replay.hypothesisLinks).toEqual([]);
  });
});
