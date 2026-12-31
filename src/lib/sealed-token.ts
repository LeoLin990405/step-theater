import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { getRuntimeConfig } from "./config";
import { CaseBlueprintSchema, type CaseBlueprint } from "./schema";

export const TOKEN_VERSION = 2;
const LEGACY_TOKEN_VERSION = 1;
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const MAX_INFLATED_BYTES = 65_536;
const MIN_TOKEN_LENGTH = 1 + IV_LENGTH + AUTH_TAG_LENGTH + 1;
const EPHEMERAL_SECRET_KEY = Symbol.for("step-theater.ephemeral-development-secret");

type GlobalSecretStore = typeof globalThis & {
  [EPHEMERAL_SECRET_KEY]?: Buffer;
};

function getEphemeralDevelopmentSecret(): Buffer {
  const store = globalThis as GlobalSecretStore;
  store[EPHEMERAL_SECRET_KEY] ??= randomBytes(32);
  return store[EPHEMERAL_SECRET_KEY];
}

export class InvalidCaseTokenError extends Error {
  readonly code = "INVALID_CASE_TOKEN";

  constructor(message = "Invalid or tampered case token") {
    super(message);
    this.name = "InvalidCaseTokenError";
  }
}

function deriveKey(secret?: string): Buffer {
  const configuredSecret = secret?.trim() || getRuntimeConfig().secret;
  if (!configuredSecret) {
    return getEphemeralDevelopmentSecret();
  }
  if (/^[0-9a-f]{64}$/i.test(configuredSecret)) {
    return Buffer.from(configuredSecret, "hex");
  }
  return createHash("sha256").update(configuredSecret, "utf8").digest();
}

export function sealBlueprint(blueprint: CaseBlueprint, secret?: string): string {
  const validated = CaseBlueprintSchema.parse(blueprint);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(secret), iv);
  const compressed = deflateRawSync(Buffer.from(JSON.stringify(validated), "utf8"));
  const ciphertext = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return Buffer.concat([Buffer.from([TOKEN_VERSION]), iv, authTag, ciphertext]).toString("base64url");
}

export function unsealBlueprint(token: string, secret?: string): CaseBlueprint {
  try {
    if (!token || token.length > 20_000 || !/^[A-Za-z0-9_-]+$/.test(token)) {
      throw new InvalidCaseTokenError();
    }

    const payload = Buffer.from(token, "base64url");
    const version = payload[0];
    if (
      payload.length < MIN_TOKEN_LENGTH ||
      (version !== TOKEN_VERSION && version !== LEGACY_TOKEN_VERSION)
    ) {
      throw new InvalidCaseTokenError();
    }

    const iv = payload.subarray(1, 1 + IV_LENGTH);
    const authTag = payload.subarray(1 + IV_LENGTH, 1 + IV_LENGTH + AUTH_TAG_LENGTH);
    const ciphertext = payload.subarray(1 + IV_LENGTH + AUTH_TAG_LENGTH);
    const decipher = createDecipheriv("aes-256-gcm", deriveKey(secret), iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const plaintext =
      version === TOKEN_VERSION
        ? inflateRawSync(decrypted, { maxOutputLength: MAX_INFLATED_BYTES }).toString("utf8")
        : decrypted.toString("utf8");
    const parsed: unknown = JSON.parse(plaintext);
    return CaseBlueprintSchema.parse(parsed);
  } catch (error) {
    if (error instanceof InvalidCaseTokenError) {
      throw error;
    }
    throw new InvalidCaseTokenError();
  }
}
