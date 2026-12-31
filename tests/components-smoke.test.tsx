import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EngineBadge } from "../src/components/EngineBadge";
import { EpisodeForgeBar } from "../src/components/EpisodeForgeBar";
import { PlaybillPoster } from "../src/components/PlaybillPoster";
import { getFlagshipCase } from "../src/cases";
import {
  createStoredSession,
  findResumableSession,
  loadSession,
  saveSession,
  sessionKey,
  type SessionStorage,
} from "../src/lib/storage";
import { projectPublicCase } from "../src/lib/schema";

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

  it("renders three distinct bespoke SVG playbill treatments", () => {
    const maritime = renderToStaticMarkup(
      <PlaybillPoster theme="maritime_noir" title="The Last Signal on Deck 4" />,
    );
    const gallery = renderToStaticMarkup(
      <PlaybillPoster theme="gallery_noir" title="The Velvet Auction" />,
    );
    const custom = renderToStaticMarkup(
      <PlaybillPoster theme="custom_noir" title="A Custom Commission" />,
    );

    expect(maritime).toContain('data-poster-theme="maritime_noir"');
    expect(maritime).toContain("radar");
    expect(maritime).toContain("aspect-[16/10]");
    expect(maritime).toContain("max-h-[220px]");
    expect(gallery).toContain('data-poster-theme="gallery_noir"');
    expect(gallery).toContain("frame");
    expect(custom).toContain('data-poster-theme="custom_noir"');
    expect(custom).toContain("dossier");
    expect(new Set([maritime, gallery, custom]).size).toBe(3);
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
