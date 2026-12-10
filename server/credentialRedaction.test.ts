import { describe, expect, it } from "vitest";
import { credentialFingerprint } from "./credentialRedaction";

describe("credentialFingerprint", () => {
  it("is stable for the same credential", () => {
    expect(credentialFingerprint("cpx_test_key")).toBe(credentialFingerprint("cpx_test_key"));
  });

  it("does not persist the original credential", () => {
    const key = "cpx_super_secret_value";
    const fingerprint = credentialFingerprint(key);
    expect(fingerprint).not.toContain(key);
    expect(fingerprint).toMatch(/^key_[a-f0-9]{24}$/);
  });
});
