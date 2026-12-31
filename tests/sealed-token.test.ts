import { describe, expect, it, vi } from "vitest";
import { getFlagshipCase } from "../src/cases";
import { InvalidCaseTokenError, sealBlueprint, unsealBlueprint } from "../src/lib/sealed-token";

const SECRET = "test-secret-for-sealed-blueprints";

describe("AES-256-GCM sealed case token", () => {
  it("round-trips the full server-authoritative blueprint", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const token = sealBlueprint(blueprint, SECRET);

    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(unsealBlueprint(token, SECRET)).toEqual(blueprint);
  });

  it("rejects tampered ciphertext with a typed error", () => {
    const token = sealBlueprint(getFlagshipCase("velvet-auction"), SECRET);
    const bytes = Buffer.from(token, "base64url");
    bytes[bytes.length - 1] ^= 0xff;
    const tampered = bytes.toString("base64url");

    expect(() => unsealBlueprint(tampered, SECRET)).toThrow(InvalidCaseTokenError);
  });

  it("rejects invalid base64, truncation, and the wrong secret", () => {
    const token = sealBlueprint(getFlagshipCase("velvet-auction"), SECRET);

    expect(() => unsealBlueprint("not!base64", SECRET)).toThrow(InvalidCaseTokenError);
    expect(() => unsealBlueprint(token.slice(0, 12), SECRET)).toThrow(InvalidCaseTokenError);
    expect(() => unsealBlueprint(token, "wrong-secret")).toThrow(InvalidCaseTokenError);
  });

  it("shares the ephemeral development secret across module bundle instances", async () => {
    vi.stubEnv("STEP_THEATER_SECRET", "");
    vi.resetModules();
    const firstBundle = await import("../src/lib/sealed-token");
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const token = firstBundle.sealBlueprint(blueprint);

    vi.resetModules();
    const secondBundle = await import("../src/lib/sealed-token");
    expect(secondBundle.unsealBlueprint(token)).toEqual(blueprint);
    vi.unstubAllEnvs();
  });
});
