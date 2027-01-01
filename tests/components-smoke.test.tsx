import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import HomePage from "../src/app/page";
import { EngineBadge } from "../src/components/EngineBadge";
import { EpisodeForgeBar } from "../src/components/EpisodeForgeBar";
import { JudgeGuideModal } from "../src/components/JudgeGuideModal";
import { PlaybillPoster } from "../src/components/PlaybillPoster";
import { TheaterMarquee } from "../src/components/TheaterMarquee";
import { getFlagshipCase, listFlagshipSummaries } from "../src/cases";
import type { TurnTelemetry } from "../src/lib/director-telemetry";
import {
  createStoredSession,
  findResumableSession,
  loadSession,
  saveSession,
  sessionKey,
  type SessionStorage,
} from "../src/lib/storage";
import { projectPublicCase } from "../src/lib/schema";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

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

describe("Task 5 Marquee components", () => {
  it("persists typed sessions and recovers safely from corrupt JSON", () => {
    const storage = memoryStorage();
    const caseView = projectPublicCase(getFlagshipCase("last-signal-deck-4"));
    const session = createStoredSession(caseView);

    expect(saveSession(session, storage)).toBe(true);
    expect(loadSession(session.sessionId, storage)).toMatchObject({
      ...session,
      updatedAt: expect.any(Number),
    });
    expect(findResumableSession(caseView.id, storage)?.sessionId).toBe(session.sessionId);
    expect(JSON.stringify(session)).not.toContain("hiddenTruth");
    expect(JSON.stringify(session)).not.toContain("secretTruth");

    storage.setItem(sessionKey(session.sessionId), "{broken-json");
    expect(loadSession(session.sessionId, storage)).toBeNull();
    expect(storage.getItem(sessionKey(session.sessionId))).toBeNull();
  });

  it("persists director telemetry and defaults legacy sessions safely", () => {
    const storage = memoryStorage();
    const caseView = projectPublicCase(getFlagshipCase("last-signal-deck-4"));
    const session = createStoredSession(caseView);
    const telemetry: TurnTelemetry[] = [
      {
        turn: 1,
        engine: "mock",
        model: "step-5",
        repaired: false,
        latencyMs: 0,
        violations: [],
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      },
    ];
    session.directorTelemetry = telemetry;
    session.turnLog = [
      {
        turn: 1,
        latencyMs: 0,
        promptTokens: 0,
        cachedTokens: 0,
        cacheHitRate: 0,
        reasoningTokens: 0,
        repaired: false,
        violations: [],
      },
    ];

    expect(saveSession(session, storage)).toBe(true);
    expect(loadSession(session.sessionId, storage)?.directorTelemetry).toEqual(telemetry);
    expect(loadSession(session.sessionId, storage)?.turnLog).toEqual(session.turnLog);

    const {
      hypothesisLinks: _hypothesisLinks,
      directorTelemetry: _directorTelemetry,
      turnLog: _turnLog,
      ...legacy
    } = session;
    storage.setItem(sessionKey(session.sessionId), JSON.stringify(legacy));
    expect(loadSession(session.sessionId, storage)).toMatchObject({
      hypothesisLinks: [],
      directorTelemetry: [],
      turnLog: [],
    });
  });

  it("renders four distinct bespoke SVG playbill treatments with full-bleed wide framing", () => {
    const subtitle = "Vienna · 4-Minute Blackout";
    const maritime = renderToStaticMarkup(
      <PlaybillPoster theme="maritime_noir" title="The Last Signal on Deck 4" />,
    );
    const gallery = renderToStaticMarkup(
      <PlaybillPoster theme="gallery_noir" title="The Velvet Auction" subtitle={subtitle} />,
    );
    const custom = renderToStaticMarkup(
      <PlaybillPoster theme="custom_noir" title="A Custom Commission" />,
    );
    const train = renderToStaticMarkup(
      <PlaybillPoster theme="train_noir" title="Midnight on the Orient Sleeper" />,
    );

    expect(maritime).toContain('data-poster-theme="maritime_noir"');
    expect(maritime).toContain("radar");
    expect(maritime).toContain("aspect-[16/10]");
    expect(maritime).not.toContain("max-h-[220px]");
    expect(gallery).toContain('data-poster-theme="gallery_noir"');
    expect(gallery).toContain("frame");
    expect(gallery).not.toContain(subtitle);
    expect(gallery).not.toContain("Vienna · 21:08–21:12");
    expect(custom).toContain('data-poster-theme="custom_noir"');
    expect(custom).toContain("dossier");
    expect(train).toContain('data-poster-theme="train_noir"');
    expect(train).toContain("train");
    for (const markup of [maritime, gallery, custom, train]) {
      expect(markup).toContain('viewBox="0 0 600 375"');
      expect(markup).toContain('preserveAspectRatio="xMidYMid slice"');
      expect(markup).toContain("block h-full w-full");
    }
    expect(new Set([maritime, gallery, custom, train]).size).toBe(4);
  });

  it("uses a balanced three-column marquee at desktop widths", () => {
    const markup = renderToStaticMarkup(<HomePage />);

    expect(markup).toContain("lg:grid-cols-3");
    expect(markup).toContain('data-marquee-grid="three-column"');
  });

  it("keeps all three case CTAs above the quiet engineering proof strip", () => {
    const markup = renderToStaticMarkup(
      <TheaterMarquee
        cases={listFlagshipSummaries()}
        loading={false}
        onEnterCase={() => undefined}
      />,
    );
    const lastCta = markup.lastIndexOf("Enter Stage");
    const proofStrip = markup.indexOf('data-engineering-proof-strip="true"');

    expect((markup.match(/Enter Stage/g) ?? []).length).toBe(3);
    expect(lastCta).toBeGreaterThan(-1);
    expect(proofStrip).toBeGreaterThan(lastCta);
    expect(markup).toContain("2.8s P50 live Step 5 (Jan 2027)");
    expect(markup).toContain("64.1% KV cache");
    expect(markup).toContain("100% strict schema");
    expect(markup).toContain("5/5 forged playable");
    expect(markup).toContain("0/7 red-team leaks");
    expect(markup).toContain("6-engine verified");
  });

  it("places the engineering proof strip below the marquee and above the forge panel", () => {
    const markup = renderToStaticMarkup(<HomePage />);
    const marquee = markup.indexOf('data-marquee-grid="three-column"');
    const proofStrip = markup.indexOf('data-engineering-proof-strip="true"');
    const forge = markup.indexOf('id="forge-heading"');

    expect(marquee).toBeGreaterThan(-1);
    expect(proofStrip).toBeGreaterThan(marquee);
    expect(forge).toBeGreaterThan(proofStrip);
  });

  it("renders the forge prompt, premise sparks, and engine badge shell", () => {
    const forge = renderToStaticMarkup(<EpisodeForgeBar />);
    const badge = renderToStaticMarkup(<EngineBadge />);

    expect(forge).toContain("Stage your own mystery in one sentence");
    expect(forge).toContain("Orbital Greenhouse");
    expect(forge).toContain("Night Train");
    expect(forge).toContain("Museum Vault");
    expect(badge).toContain("Checking engine");
  });
});

describe("Task 18 judge quick guide", () => {
  it("renders the three-step loop and Inspector tip in an accessible dialog", () => {
    const markup = renderToStaticMarkup(<JudgeGuideModal open onClose={() => undefined} />);

    expect(markup).toContain('role="dialog"');
    expect(markup).toContain("How to play");
    expect(markup).toContain("Question &amp; pin evidence");
    expect(markup).toContain("Catch lies &amp; solve mechanisms");
    expect(markup).toContain("Open the red-string board");
    expect(markup).toContain("Inspector");
    expect(markup).toContain("Formal Proofs");
    expect(markup).toContain("Accuse");
  });

  it("renders nothing when closed and exposes a quiet landing-page entry", () => {
    expect(renderToStaticMarkup(<JudgeGuideModal open={false} onClose={() => undefined} />)).toBe("");

    const home = renderToStaticMarkup(<HomePage />);
    expect(home).toContain("How to play");
    expect(home).toContain('aria-haspopup="dialog"');
    expect(home).toContain("6-engine verified");
    expect(home).toContain('data-formal-verified-pill="true"');
  });
});
