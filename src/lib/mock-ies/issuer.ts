// MOCK Tata Power credential issuer + registry. In production this is the utility's IES service;
// here it signs synthetic data with an Ed25519 key that only this module holds.
import { randomUUID } from "node:crypto";
import { keyPairFromSeed, signCredential, type SignedCredential } from "../credentials";
import { UTILITY_RECORDS, type UtilityRecord } from "./fixtures";

export const ISSUER_ID = "did:mock:tata-power-mumbai";

// The key comes only from the environment: no seed is committed. Loaded on first use so a
// missing value fails with a clear message at request time, not during `next build`.
let keys: ReturnType<typeof keyPairFromSeed> | undefined;
function issuerKeys() {
  if (!keys) {
    const seed = process.env.MOCK_IES_ISSUER_SEED?.trim();
    if (!seed || !/^[0-9a-f]{64}$/i.test(seed)) {
      throw new Error("MOCK_IES_ISSUER_SEED must be set to 32 bytes of hex. Generate one with: openssl rand -hex 32");
    }
    keys = keyPairFromSeed(seed);
  }
  return keys;
}

/** Public key Neufin uses to check the issuer's signatures (published, not secret). */
export const getIssuerPublicKey = () => issuerKeys().publicKey;

export function registryLookup(consumerNo: string): UtilityRecord | undefined {
  return UTILITY_RECORDS.find((r) => r.consumerNo === consumerNo.trim().toUpperCase());
}

/** The utility issues both credentials to the consumer's wallet. */
export function issueCredentials(consumerNo: string, now = new Date()): SignedCredential[] {
  const rec = registryLookup(consumerNo);
  if (!rec) return [];
  const inDays = (d: number) => new Date(now.getTime() + d * 86_400_000).toISOString();

  const passport = signCredential(
    {
      id: randomUUID(),
      type: "energy_passport",
      issuer: ISSUER_ID,
      subject: rec.consumerNo,
      issuedAt: now.toISOString(),
      expiresAt: inDays(365),
      data: {
        companyName: rec.companyName,
        premise: rec.premise,
        tariffCategory: rec.tariffCategory,
        contractDemandKva: rec.contractDemandKva,
        meterId: rec.meterId,
      },
    },
    issuerKeys().privateKey,
  );

  const digest = signCredential(
    {
      id: randomUUID(),
      type: "meter_digest",
      issuer: ISSUER_ID,
      subject: rec.consumerNo,
      issuedAt: now.toISOString(),
      expiresAt: inDays(90),
      // Mock assumption: 12 billing cycles of kWh and kVAh. Billed demand is a mock billing extension.
      data: { meterId: rec.meterId, units: ["kWh", "kVAh"], months: rec.months },
    },
    issuerKeys().privateKey,
  );

  return [passport, digest];
}
