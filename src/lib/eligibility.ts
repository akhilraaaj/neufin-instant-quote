// Plan eligibility from VERIFIED credential data. Pure function: no database.
//
// Two measurements, two purposes:
// - kWh (real energy) decides eligibility, because Neufin publishes its minimum in "units" (read as kWh).
// - kVAh (apparent energy) prices the quote, because Tata Power bills HT-I per kVAh. See quote.ts.
import { NEUFIN_PLAN } from "./config";

export type EligibilityInput = {
  tariffCategory: string;
  months: { kwh?: number }[];
};

export type Eligibility = { ok: true; avgMonthlyKwh: number } | { ok: false; reason: string };

export function checkPlanEligibility({ tariffCategory, months }: EligibilityInput, plan = NEUFIN_PLAN): Eligibility {
  if (!plan.eligibleCategories.includes(tariffCategory)) {
    return { ok: false, reason: "This site's tariff category isn't covered by the plan" };
  }
  if (months.length === 0 || months.some((m) => typeof m.kwh !== "number")) {
    return { ok: false, reason: "The Meter Digest has no kWh readings, so plan eligibility can't be checked" };
  }
  const avgMonthlyKwh = months.reduce((sum, m) => sum + (m.kwh as number), 0) / months.length;
  if (avgMonthlyKwh < plan.minMonthlyKwh) {
    return {
      ok: false,
      reason: `Average use is ${Math.round(avgMonthlyKwh).toLocaleString("en-IN")} kWh a month. This plan starts at ${plan.minMonthlyKwh.toLocaleString("en-IN")} units (kWh) a month.`,
    };
  }
  return { ok: true, avgMonthlyKwh };
}
