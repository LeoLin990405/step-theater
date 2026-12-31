import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getRuntimeConfig } from "../src/lib/config";

describe("Wave 1 scaffold", () => {
  it("uses the documented Step 5 defaults and explicit mock opt-in", () => {
    expect(getRuntimeConfig({})).toEqual({
      apiKey: undefined,
      baseUrl: "https://api.stepfun.ai/v1",
      model: "step-5",
      secret: undefined,
      allowMock: false,
      mode: "live",
    });

    expect(
      getRuntimeConfig({
        STEPFUN_API_KEY: "test-key",
        STEPFUN_BASE_URL: "https://api.stepfun.com/v1/",
        STEPFUN_MODEL: "step-5-preview",
        STEP_THEATER_SECRET: "test-secret",
        STEP_THEATER_ALLOW_MOCK: "1",
      }),
    ).toEqual({
      apiKey: "test-key",
      baseUrl: "https://api.stepfun.com/v1",
      model: "step-5-preview",
      secret: "test-secret",
      allowMock: true,
      mode: "mock",
    });
  });

  it("pins every design token from docs/DESIGN.md", () => {
    const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
    const tokens: Record<string, string> = {
      "--stage-ink": "#12151C",
      "--stage-surface": "#1A1F29",
      "--stage-line": "#2B3242",
      "--dossier-paper": "#EAE4D7",
      "--dossier-ink": "#1B1E24",
      "--amber-spot": "#E5A93B",
      "--crimson-seal": "#C94038",
      "--stage-chalk": "#E6E2D8",
      "--muted-chalk": "#9BA3B0",
    };

    for (const [token, value] of Object.entries(tokens)) {
      expect(css).toContain(`${token}: ${value};`);
    }
  });

  it("loads the three specified font families through next/font/google", () => {
    const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
    expect(layout).toContain("Fraunces");
    expect(layout).toContain("IBM_Plex_Sans");
    expect(layout).toContain("IBM_Plex_Mono");
  });
});
