import { describe, expect, it } from "vitest";
import { calculateQuote } from "../src/lib/quote";

const twelveMonths = Array.from({ length: 12 }, (_, i) => ({ month: `2026-${String(i + 1).padStart(2, "0")}`, kvah: 100_000 }));

describe("calculateQuote", () => {
  it("savings = share x (TP rate - Neufin rate) x annual kVAh", () => {
    const q = calculateQuote({ months: twelveMonths, tataPowerRate: 6.36, neufinRate: 5.1, supplyShare: 0.6 });
    expect(q.annualKvah).toBe(1_200_000);
    expect(q.currentCostInr).toBe(7_632_000); // 1.2M x 6.36
    expect(q.savingsInr).toBeCloseTo(0.6 * (6.36 - 5.1) * 1_200_000, 2); // 907,200
    expect(q.currentCostInr - q.neufinCostInr).toBeCloseTo(q.savingsInr, 2);
    expect(q.monthsProvided).toBe(12);
  });

  it("annual kVAh is the plain sum of the 12 months", () => {
    const varied = twelveMonths.map((m, i) => ({ ...m, kvah: 50_000 + i * 1_000 }));
    const q = calculateQuote({ months: varied, tataPowerRate: 6.36, neufinRate: 5.1, supplyShare: 0.6 });
    expect(q.annualKvah).toBe(varied.reduce((s, m) => s + m.kvah, 0));
  });

  it("refuses anything other than 12 months", () => {
    expect(() => calculateQuote({ months: twelveMonths.slice(0, 11), tataPowerRate: 6.36, neufinRate: 5.1, supplyShare: 0.6 })).toThrow(/12/);
    expect(() => calculateQuote({ months: [...twelveMonths, twelveMonths[0]], tataPowerRate: 6.36, neufinRate: 5.1, supplyShare: 0.6 })).toThrow(/12/);
  });

  it("zero share means zero savings", () => {
    const q = calculateQuote({ months: twelveMonths, tataPowerRate: 6.36, neufinRate: 5.1, supplyShare: 0 });
    expect(q.savingsInr).toBe(0);
  });

  it("rejects empty data and bad share", () => {
    expect(() => calculateQuote({ months: [], tataPowerRate: 6.36, neufinRate: 5.1, supplyShare: 0.6 })).toThrow();
    expect(() => calculateQuote({ months: twelveMonths, tataPowerRate: 6.36, neufinRate: 5.1, supplyShare: 1.5 })).toThrow();
  });
});
