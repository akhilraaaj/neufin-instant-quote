import { describe, expect, it } from "vitest";
import { checkPlanEligibility } from "../src/lib/eligibility";
import { calculateQuote } from "../src/lib/quote";
import { UTILITY_RECORDS } from "../src/lib/mock-ies/fixtures";

const months = (kwh: number, kvah: number) =>
  Array.from({ length: 12 }, (_, i) => ({ month: `2026-${String(i + 1).padStart(2, "0")}`, kwh, kvah }));

describe("checkPlanEligibility", () => {
  it("uses kWh, not kVAh: above 10,000 kVAh but below 10,000 kWh fails", () => {
    const r = checkPlanEligibility({ tariffCategory: "HT-I", months: months(9_800, 10_200) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/9,800 kWh/);
  });

  it("passes at the kWh minimum, and pricing still uses kVAh", () => {
    const m = months(10_000, 10_400);
    expect(checkPlanEligibility({ tariffCategory: "HT-I", months: m })).toEqual({ ok: true, avgMonthlyKwh: 10_000 });
    const q = calculateQuote({ months: m, tataPowerRate: 6.36, neufinRate: 5.1, supplyShare: 0.6 });
    expect(q.annualKvah).toBe(10_400 * 12);
  });

  it("rejects tariff categories outside the plan, and data with no kWh", () => {
    expect(checkPlanEligibility({ tariffCategory: "HT-II", months: months(50_000, 51_000) }).ok).toBe(false);
    expect(checkPlanEligibility({ tariffCategory: "HT-I", months: [{}, {}] }).ok).toBe(false);
  });

  it("demo sites: every synthetic month carries kWh = kVAh x 0.97", () => {
    for (const site of UTILITY_RECORDS) {
      for (const m of site.months) expect(m.kwh).toBe(Math.round(m.kvah * 0.97));
    }
  });
});
