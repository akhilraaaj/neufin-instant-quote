import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { ISSUER_ID, issueCredentials, getIssuerPublicKey } from "../src/lib/mock-ies/issuer";
import { verifyCredential, type ConsentState } from "../src/lib/verify";

const SUBJECT = "TPM-HT-100231";
const [passport, digest] = issueCredentials(SUBJECT);
const activeConsent: ConsentState = {
  status: "active",
  expiresAt: new Date(Date.now() + 30 * 86_400_000),
  scope: ["energy_passport", "meter_digest"],
};
const base = { trustedIssuerId: ISSUER_ID, issuerPublicKey: getIssuerPublicKey(), expectedSubject: SUBJECT, consent: activeConsent };

describe("verifyCredential", () => {
  it("accepts genuine credentials under active consent", () => {
    expect(verifyCredential(passport, base)).toEqual({ ok: true });
    expect(verifyCredential(digest, base)).toEqual({ ok: true });
  });

  it("rejects a tampered credential", () => {
    const tampered = structuredClone(digest);
    (tampered.credential.data.months as { kvah: number }[])[0].kvah = 1; // edit the data after signing
    expect(verifyCredential(tampered, base)).toEqual({ ok: false, reason: "Invalid issuer signature" });
  });

  it("rejects a credential signed by someone else", () => {
    const fake = generateKeyPairSync("ed25519");
    expect(verifyCredential(digest, { ...base, issuerPublicKey: fake.publicKey })).toMatchObject({ ok: false });
  });

  it("rejects revoked, denied and expired consent", () => {
    expect(verifyCredential(digest, { ...base, consent: { ...activeConsent, status: "revoked" } })).toMatchObject({ ok: false });
    expect(verifyCredential(digest, { ...base, consent: { ...activeConsent, status: "denied" } })).toMatchObject({ ok: false });
    expect(verifyCredential(digest, { ...base, consent: { ...activeConsent, expiresAt: new Date(Date.now() - 1000) } })).toEqual({
      ok: false,
      reason: "Consent has expired",
    });
  });

  it("rejects data outside the consent scope", () => {
    const narrow = { ...activeConsent, scope: ["energy_passport"] };
    expect(verifyCredential(digest, { ...base, consent: narrow })).toMatchObject({ ok: false });
  });

  it("rejects a credential for a different consumer", () => {
    expect(verifyCredential(digest, { ...base, expectedSubject: "TPM-HT-100458" })).toEqual({
      ok: false,
      reason: "Credential belongs to a different consumer",
    });
  });

  it("rejects an expired credential", () => {
    const later = new Date(Date.now() + 200 * 86_400_000); // digest is valid 90 days
    const longConsent = { ...activeConsent, expiresAt: new Date(Date.now() + 400 * 86_400_000) };
    expect(verifyCredential(digest, { ...base, consent: longConsent, now: later })).toEqual({
      ok: false,
      reason: "Credential has expired",
    });
  });
});
