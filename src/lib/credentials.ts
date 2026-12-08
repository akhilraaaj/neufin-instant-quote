// Credential format + signing helpers shared by the mock issuer and Neufin's verifier.
import { createPrivateKey, createPublicKey, sign, verify, type KeyObject } from "node:crypto";

export type CredentialType = "energy_passport" | "meter_digest";

export type Credential = {
  id: string;
  type: CredentialType;
  issuer: string; // who signed it
  subject: string; // consumer number the data belongs to
  issuedAt: string;
  expiresAt: string;
  data: Record<string, unknown>;
};

export type SignedCredential = { credential: Credential; signature: string };

// Same object -> same bytes, whatever the key order. Needed so signatures are reproducible.
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const keys = Object.keys(value as object).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson((value as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

// Build an Ed25519 key pair from a 32-byte hex seed (PKCS#8 DER prefix + seed).
export function keyPairFromSeed(seedHex: string): { privateKey: KeyObject; publicKey: KeyObject } {
  const seed = Buffer.from(seedHex, "hex");
  if (seed.length !== 32) throw new Error("Issuer seed must be 32 bytes (64 hex chars)");
  const der = Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), seed]);
  const privateKey = createPrivateKey({ key: der, format: "der", type: "pkcs8" });
  return { privateKey, publicKey: createPublicKey(privateKey) };
}

export function signCredential(credential: Credential, privateKey: KeyObject): SignedCredential {
  const signature = sign(null, Buffer.from(canonicalJson(credential)), privateKey).toString("base64");
  return { credential, signature };
}

export function signatureIsValid(signed: SignedCredential, publicKey: KeyObject): boolean {
  try {
    return verify(null, Buffer.from(canonicalJson(signed.credential)), publicKey, Buffer.from(signed.signature, "base64"));
  } catch {
    return false;
  }
}
