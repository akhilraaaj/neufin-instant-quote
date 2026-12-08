// Screen 3: verify every presented credential, store the usage, then calculate and SAVE the quote.
// The quote exists before the savings screen shows it.
import { EXCLUSIONS, NEUFIN_PLAN, TATA_POWER_HT_I } from "@/lib/config";
import type { SignedCredential } from "@/lib/credentials";
import { pool } from "@/lib/db";
import { fail, ok, toPaise } from "@/lib/http";
import { ies } from "@/lib/ies-adapter";
import { calculateQuote } from "@/lib/quote";
import { formatQuote } from "@/lib/quote-format";
import { verifyCredential } from "@/lib/verify";

export async function POST(req: Request) {
  const { consentId } = await req.json();

  const consent = (
    await pool.query(
      `SELECT c.*, s.consumer_no FROM consents c JOIN sites s ON s.id = c.site_id WHERE c.id = $1`,
      [consentId],
    )
  ).rows[0];
  if (!consent) return fail(404, "Consent not found");
  if (consent.status !== "active") return fail(403, `Consent is ${consent.status}`);

  // Already quoted under this consent? Return the same quote (no duplicate quotes on refresh).
  const existing = (await pool.query(`SELECT * FROM quotes WHERE consent_id = $1`, [consentId])).rows[0];

  const consentState = { status: consent.status, expiresAt: new Date(consent.expires_at), scope: consent.scope };
  const creds = (await pool.query(`SELECT * FROM energy_credentials WHERE consent_id = $1`, [consentId])).rows;
  if (creds.length === 0) return fail(403, "No credentials were shared");

  // 1. Verify each credential: consent, scope, issuer signature, expiry, subject
  const checks = [];
  for (const row of creds) {
    const signed: SignedCredential = { credential: row.payload, signature: row.signature };
    const result = verifyCredential(signed, {
      trustedIssuerId: ies.trustedIssuer.id,
      issuerPublicKey: ies.trustedIssuer.publicKey,
      expectedSubject: consent.consumer_no,
      consent: consentState,
    });
    await pool.query(`UPDATE energy_credentials SET verified_at = $2, verify_error = $3 WHERE id = $1`, [
      row.id,
      result.ok ? new Date() : null,
      result.ok ? null : result.reason,
    ]);
    checks.push({ type: row.type, ok: result.ok, reason: result.ok ? null : result.reason });
  }
  const failed = checks.find((c) => !c.ok);
  if (failed) {
    const status = failed.reason?.startsWith("Consent") ? 403 : 422;
    return fail(status, failed.reason!, { checks });
  }
  if (existing) return ok({ checks, quote: formatQuote(existing) });

  const passport = creds.find((c) => c.type === "energy_passport")!.payload;
  const digest = creds.find((c) => c.type === "meter_digest")!.payload;
  const months: { month: string; kvah: number; billedDemandKva: number }[] = digest.data.months;

  if (months.length !== 12) {
    return fail(422, `The Meter Digest has ${months.length} billing cycles. A quote needs all 12.`, { checks });
  }

  // 2. Store the verified usage
  for (const m of months) {
    await pool.query(
      `INSERT INTO consumption_records (site_id, billing_month, kvah, billed_demand_kva, bill_amount_inr)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (site_id, billing_month) DO UPDATE SET kvah = EXCLUDED.kvah, billed_demand_kva = EXCLUDED.billed_demand_kva`,
      [
        consent.site_id,
        m.month,
        m.kvah,
        m.billedDemandKva,
        // mock billing extension, display only: base variable + demand charge
        Math.round(m.kvah * TATA_POWER_HT_I.baseVariablePerKvah + m.billedDemandKva * TATA_POWER_HT_I.demandChargePerKvaMonth),
      ],
    );
  }

  // 3. Plan eligibility from VERIFIED data
  if (!NEUFIN_PLAN.eligibleCategories.includes(passport.data.tariffCategory)) {
    return fail(422, "This site's tariff category isn't covered by the plan", { checks });
  }
  const avgMonthly = months.reduce((s, m) => s + m.kvah, 0) / months.length;
  if (avgMonthly < NEUFIN_PLAN.minMonthlyUnits) {
    return fail(
      422,
      `Average use is ${Math.round(avgMonthly).toLocaleString("en-IN")} kVAh a month. This plan starts at ${NEUFIN_PLAN.minMonthlyUnits.toLocaleString("en-IN")} units (kVAh) a month.`,
      { checks },
    );
  }

  // 4. Calculate and save the quote
  const q = calculateQuote({
    months,
    tataPowerRate: TATA_POWER_HT_I.baseVariablePerKvah,
    neufinRate: NEUFIN_PLAN.deliveredPricePerKvah,
    supplyShare: NEUFIN_PLAN.supplyShare,
  });
  const assumptions = {
    planId: NEUFIN_PLAN.id,
    planName: NEUFIN_PLAN.name,
    tataPowerRate: TATA_POWER_HT_I.baseVariablePerKvah,
    tataPowerSource: TATA_POWER_HT_I.source,
    neufinRate: NEUFIN_PLAN.deliveredPricePerKvah,
    supplyShare: NEUFIN_PLAN.supplyShare,
    monthsProvided: q.monthsProvided,
    exclusions: EXCLUSIONS,
    companyName: passport.data.companyName,
    consumerNo: consent.consumer_no,
  };
  const saved = (
    await pool.query(
      `INSERT INTO quotes (site_id, consent_id, plan_id, annual_kvah, current_cost_paise, neufin_cost_paise, savings_paise, monthly, assumptions)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [
        consent.site_id,
        consentId,
        NEUFIN_PLAN.id,
        q.annualKvah,
        toPaise(q.currentCostInr),
        toPaise(q.neufinCostInr),
        toPaise(q.savingsInr),
        JSON.stringify(q.monthly),
        assumptions,
      ],
    )
  ).rows[0];

  return ok({ checks, quote: formatQuote(saved) });
}
