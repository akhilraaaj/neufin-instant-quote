// Neufin's checks on every presented credential. Pure function: no database, easy to test.
import type { KeyObject } from "node:crypto";
import { signatureIsValid, type SignedCredential } from "./credentials";

export type ConsentState = {
  status: "active" | "denied" | "revoked";
  expiresAt: Date;
  scope: string[];
};

export type VerifyResult = { ok: true } | { ok: false; reason: string };

export function verifyCredential(
  signed: SignedCredential,
  opts: {
    trustedIssuerId: string;
    issuerPublicKey: KeyObject;
    expectedSubject: string;
    consent: ConsentState;
    now?: Date;
  },
): VerifyResult {
  const now = opts.now ?? new Date();
  const c = signed.credential;

  // 1. Consent must be active and unexpired
  if (opts.consent.status !== "active") return { ok: false, reason: `Consent is ${opts.consent.status}` };
  if (opts.consent.expiresAt <= now) return { ok: false, reason: "Consent has expired" };
  // 2. Data must be inside what the customer agreed to share
  if (!opts.consent.scope.includes(c.type)) return { ok: false, reason: `${c.type} is outside the consent scope` };
  // 3. Signed by the trusted issuer, and not altered since
  if (c.issuer !== opts.trustedIssuerId) return { ok: false, reason: "Unknown issuer" };
  if (!signatureIsValid(signed, opts.issuerPublicKey)) return { ok: false, reason: "Invalid issuer signature" };
  // 4. Credential itself still valid
  if (new Date(c.expiresAt) <= now) return { ok: false, reason: "Credential has expired" };
  // 5. Data belongs to this site
  if (c.subject !== opts.expectedSubject) return { ok: false, reason: "Credential belongs to a different consumer" };

  return { ok: true };
}
