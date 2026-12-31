import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { deflateRawSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { getFlagshipCase } from "../src/cases";
import {
  InvalidCaseTokenError,
  TOKEN_VERSION,
  sealBlueprint,
  unsealBlueprint,
} from "../src/lib/sealed-token";

const SECRET = "test-secret-for-sealed-blueprints";

function testKey(secret: string): Buffer {
  return createHash("sha256").update(secret, "utf8").digest();
}

function sealVersionOne(blueprint: ReturnType<typeof getFlagshipCase>, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", testKey(secret), iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(blueprint), "utf8"), cipher.final()]);
  return Buffer.concat([Buffer.from([1]), iv, cipher.getAuthTag(), ciphertext]).toString("base64url");
}

function sealCompressedBomb(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", testKey(secret), iv);
  const compressed = deflateRawSync(Buffer.alloc(65_537, "A"));
  const ciphertext = Buffer.concat([cipher.update(compressed), cipher.final()]);
  return Buffer.concat([Buffer.from([2]), iv, cipher.getAuthTag(), ciphertext]).toString("base64url");
}

describe("AES-256-GCM sealed case token", () => {
  it("round-trips the full server-authoritative blueprint", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const token = sealBlueprint(blueprint, SECRET);

    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(unsealBlueprint(token, SECRET)).toEqual(blueprint);
  });

  it("emits v2 tokens that are at least 40% smaller than v1", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const v1 = sealVersionOne(blueprint, SECRET);
    const v2 = sealBlueprint(blueprint, SECRET);

    expect(TOKEN_VERSION).toBe(2);
    expect(Buffer.from(v2, "base64url")[0]).toBe(2);
    expect(v2.length).toBeLessThanOrEqual(Math.floor(v1.length * 0.6));
    expect(unsealBlueprint(v2, SECRET)).toEqual(blueprint);
  });

  it("decodes legacy v1 tokens without decompression", () => {
    const blueprint = getFlagshipCase("velvet-auction");
    const v1 = sealVersionOne(blueprint, SECRET);

    expect(unsealBlueprint(v1, SECRET)).toEqual(blueprint);
  });

  it("rejects v2 payloads that inflate beyond 64 KB", () => {
    expect(() => unsealBlueprint(sealCompressedBomb(SECRET), SECRET)).toThrow(InvalidCaseTokenError);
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
