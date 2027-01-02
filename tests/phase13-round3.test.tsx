import { describe, expect, it } from "vitest";
import { getFlagshipCase } from "../src/cases";
import { ApiError, MAX_JSON_BODY_BYTES, readJson } from "../src/lib/api-utils";
import { projectPublicCase } from "../src/lib/schema";
import { gradeAccusation } from "../src/lib/verdict";
import { renderVerdictPlaybillSvg } from "../src/lib/verdict-scorecard";
import { TRACKED_VERIFY_FILES } from "../scripts/check-verify-freshness";

describe("Phase 13 (Round 3) — adversarial API body caps, SVG XML escaping & expanded safety-core lock", () => {
  it("rejects oversized JSON request payloads with 413 PAYLOAD_TOO_LARGE", async () => {
    const hugeBody = JSON.stringify({ pad: "x".repeat(MAX_JSON_BODY_BYTES + 1024) });
    const req = new Request("http://localhost/api/director/turn", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: hugeBody,
    });
    await expect(readJson(req)).rejects.toMatchObject({
      name: "ApiError",
      code: "PAYLOAD_TOO_LARGE",
      status: 413,
    } satisfies Partial<ApiError>);

    // Also rejects immediately on lying/oversized Content-Length header
    const headerReq = new Request("http://localhost/api/director/turn", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "content-length": String(MAX_JSON_BODY_BYTES + 1),
      },
      body: "{}",
    });
    await expect(readJson(headerReq)).rejects.toMatchObject({
      code: "PAYLOAD_TOO_LARGE",
      status: 413,
    });

    // Normal payloads pass cleanly
    const okReq = new Request("http://localhost/api/director/turn", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ hello: "noir" }),
    });
    await expect(readJson(okReq)).resolves.toEqual({ hello: "noir" });
  });

  it("XML-escapes hostile forged case titles in exported Verdict Playbill SVGs", () => {
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const publicView = {
      ...projectPublicCase(deck4),
      title: `Case <script>alert("xss")</script> & 'quotes'`,
    };
    const verdict = gradeAccusation(deck4, {
      sessionId: "svg_xss",
      caseId: deck4.id,
      turn: 1,
      unlockedClueIds: [],
      puzzleSolved: false,
      verifiedContradictionIds: [],
      suspectComposure: {},
      statements: [],
      history: [],
    }, {
      suspectId: deck4.suspects[0]!.id,
      clueIds: [],
      motive: "Test",
    });

    const svg = renderVerdictPlaybillSvg(publicView, verdict, 1);
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;script&gt;");
    expect(svg).toContain("&amp;");
    expect(svg).toContain("&quot;");
  });

  it("locks session-idb.ts, storage.ts, case-timeline.ts, vf-bridge.ts, case-readiness.ts, and composure-history.ts into the 22-file formal freshness manifest", () => {
    expect(TRACKED_VERIFY_FILES).toHaveLength(22);
    expect(TRACKED_VERIFY_FILES).toContain("src/lib/session-idb.ts");
    expect(TRACKED_VERIFY_FILES).toContain("src/lib/storage.ts");
    expect(TRACKED_VERIFY_FILES).toContain("src/lib/case-timeline.ts");
    expect(TRACKED_VERIFY_FILES).toContain("scripts/vf-bridge.ts");
    expect(TRACKED_VERIFY_FILES).toContain("src/lib/case-readiness.ts");
    expect(TRACKED_VERIFY_FILES).toContain("src/lib/composure-history.ts");
  });
});
