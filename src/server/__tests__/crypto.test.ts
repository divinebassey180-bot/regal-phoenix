import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "@/test-utils/test-runner";
import {
  decryptSecret,
  encryptSecret,
  generateSecureToken,
  sha256Hex,
} from "../security/crypto";

describe("Server security crypto utilities", () => {
  const originalKey = process.env.OAUTH_TOKEN_ENCRYPTION_KEY;

  beforeEach(() => {
    process.env.OAUTH_TOKEN_ENCRYPTION_KEY = crypto
      .randomBytes(32)
      .toString("base64");
  });

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.OAUTH_TOKEN_ENCRYPTION_KEY;
    } else {
      process.env.OAUTH_TOKEN_ENCRYPTION_KEY = originalKey;
    }
  });

  it("hashes tokens deterministically with SHA-256", () => {
    const token = generateSecureToken();
    expect(token.length).toBeGreaterThan(20);
    expect(sha256Hex(token)).toHaveLength(64);
    expect(sha256Hex(token)).toBe(sha256Hex(token));
  });

  it("encrypts and decrypts OAuth secrets via AES-256-GCM", () => {
    const secret = JSON.stringify({ refresh_token: "1//0g_example_token" });
    const encrypted = encryptSecret(secret);
    expect(encrypted).not.toContain("1//0g_example_token");
    expect(decryptSecret(encrypted)).toBe(secret);
  });

  it("rejects tampered ciphertext", () => {
    const encrypted = encryptSecret("sensitive-token");
    const [iv, tag, data] = encrypted.split(".");
    const tampered = [iv, tag, `${data.slice(0, -2)}AA`].join(".");
    expect(() => decryptSecret(tampered)).toThrow();
  });
});
