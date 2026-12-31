import { afterEach, describe, expect, it, vi } from "vitest";
import { prefersReducedMotion } from "../src/lib/stage-audio";

describe("stage audio preferences", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("defaults to motion allowed when window is unavailable", () => {
    expect(prefersReducedMotion()).toBe(false);
  });

  it("reads the browser reduced-motion preference", () => {
    vi.stubGlobal("window", { matchMedia: vi.fn(() => ({ matches: true })) });
    expect(prefersReducedMotion()).toBe(true);
  });
});
