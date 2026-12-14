import { describe, expect, it } from "vitest";
import { checkRateLimit, isValidSolanaAddress } from "../security";

describe("TailScope API security & rate-limit helpers", () => {
  it("validates Solana Base58 addresses and rejects invalid inputs", () => {
    expect(
      isValidSolanaAddress("zxTpi4BtaWX3mgdAPoezkMD1hxx8CdeCfrqXMWvSCLX")
    ).toBe(true);
    expect(isValidSolanaAddress("11111111111111111111111111111111")).toBe(true);
    expect(isValidSolanaAddress("not-a-valid-address")).toBe(false);
    expect(isValidSolanaAddress("../etc/passwd")).toBe(false);
    expect(isValidSolanaAddress("0OIl_invalid_chars_12345678901234567890")).toBe(
      false
    );
  });

  it("enforces rate limits per window and resets cleanly after expiry", () => {
    const key = "test-ip-1";
    const t0 = 1_000_000;
    expect(checkRateLimit(key, 2, 1000, t0)).toEqual({
      allowed: true,
      remaining: 1,
    });
    expect(checkRateLimit(key, 2, 1000, t0 + 100)).toEqual({
      allowed: true,
      remaining: 0,
    });
    expect(checkRateLimit(key, 2, 1000, t0 + 200)).toEqual({
      allowed: false,
      remaining: 0,
    });
    expect(checkRateLimit(key, 2, 1000, t0 + 1100)).toEqual({
      allowed: true,
      remaining: 1,
    });
  });
});
