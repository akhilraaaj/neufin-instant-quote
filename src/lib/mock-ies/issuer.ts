// MOCK Tata Power credential issuer + registry. In production this is the utility's IES service;
// here it signs synthetic data with an Ed25519 key that only this module holds.
import { randomUUID } from "node:crypto";
import { keyPairFromSeed, signCredential, type SignedCredential } from "../credentials";
import { UTILITY_RECORDS, type UtilityRecord } from "./fixtures";

export const ISSUER_ID = "did:mock:tata-power-mumbai";

const DEFAULT_SEED = "4e657566696e2d6d6f636b2d6965732d6973737565722d736565642d32303236";
const { privateKey, publicKey } = keyPairFromSeed(process.env.MOCK_IES_ISSUER_SEED ?? DEFAULT_SEED);

/** Public key Neufin uses to check the issuer's signatures (published, not secret). */
export const issuerPublicKey = publicKey;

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
    privateKey,
  );

  const digest = signCredential(
    {
      id: randomUUID(),
      type: "meter_digest",
      issuer: ISSUER_ID,
      subject: rec.consumerNo,
      issuedAt: now.toISOString(),
      expiresAt: inDays(90),
      // Mock assumption: 12 billing cycles of kVAh. Billed demand is a mock billing extension.
      data: { meterId: rec.meterId, unit: "kVAh", months: rec.months },
    },
    privateKey,
  );

  return [passport, digest];
}
