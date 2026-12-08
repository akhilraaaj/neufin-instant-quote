import { toInr } from "./http";

// Shape a saved quote row for the screen (paise -> rupees)
export function formatQuote(row: Record<string, any>) {
  const current = toInr(row.current_cost_paise);
  const savings = toInr(row.savings_paise);
  return {
    id: row.id,
    annualKvah: Number(row.annual_kvah),
    currentCostInr: current,
    neufinCostInr: toInr(row.neufin_cost_paise),
    savingsInr: savings,
    savingsPct: Math.round((savings / current) * 1000) / 10,
    monthly: row.monthly,
    assumptions: row.assumptions,
    createdAt: row.created_at,
  };
}
