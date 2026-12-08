// The savings calculation. Pure function: same input -> same output, no database.
//
// Estimated savings = supply share x (Tata Power base variable tariff - Neufin delivered price) x annual kVAh
// Both rates in ₹/kVAh. Demand charges, ToD, FAC, rebates and taxes are excluded on BOTH sides.

export type MonthlyUsage = { month: string; kvah: number };

export type QuoteInput = {
  months: MonthlyUsage[];
  tataPowerRate: number; // ₹/kVAh
  neufinRate: number; // ₹/kVAh
  supplyShare: number; // 0..1
};

export type QuoteResult = {
  annualKvah: number;
  monthsProvided: number;
  annualised: boolean;
  currentCostInr: number;
  neufinCostInr: number;
  savingsInr: number;
  savingsPct: number;
  monthly: { month: string; kvah: number; currentInr: number; neufinInr: number }[];
};

export function calculateQuote(input: QuoteInput): QuoteResult {
  const { months, tataPowerRate, neufinRate, supplyShare } = input;
  if (months.length === 0) throw new Error("No consumption records");
  if (supplyShare < 0 || supplyShare > 1) throw new Error("Supply share must be between 0 and 1");

  // Blended rate per kVAh once Neufin supplies its share
  const blendedRate = supplyShare * neufinRate + (1 - supplyShare) * tataPowerRate;

  const monthly = months.map((m) => ({
    month: m.month,
    kvah: m.kvah,
    currentInr: m.kvah * tataPowerRate,
    neufinInr: m.kvah * blendedRate,
  }));

  // Missing months: scale the available months up to a full year
  const provided = months.reduce((sum, m) => sum + m.kvah, 0);
  const annualised = months.length < 12;
  const annualKvah = annualised ? (provided / months.length) * 12 : provided;

  const currentCostInr = annualKvah * tataPowerRate;
  const neufinCostInr = annualKvah * blendedRate;
  const savingsInr = currentCostInr - neufinCostInr; // = share x (TP - Neufin) x annual kVAh

  return {
    annualKvah: round(annualKvah, 2),
    monthsProvided: months.length,
    annualised,
    currentCostInr: round(currentCostInr, 2),
    neufinCostInr: round(neufinCostInr, 2),
    savingsInr: round(savingsInr, 2),
    savingsPct: round((savingsInr / currentCostInr) * 100, 1),
    monthly: monthly.map((m) => ({ ...m, currentInr: round(m.currentInr, 2), neufinInr: round(m.neufinInr, 2) })),
  };
}

function round(n: number, dp: number) {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}
