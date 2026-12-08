// Every rate and assumption the quote uses lives here, with its unit and source.

export const TATA_POWER_HT_I = {
  name: "Tata Power Mumbai HT-I Industry, FY 2026-27",
  energyChargePerKvah: 5.67, // ₹/kVAh
  wheelingChargePerKvah: 0.69, // ₹/kVAh
  baseVariablePerKvah: 6.36, // ₹/kVAh = energy + wheeling
  demandChargePerKvaMonth: 400, // ₹/kVA/month (excluded from the comparison)
  source: "MERC MYT Order, Case No. 210 of 2024 (TPC-D), Annexure 3, FY 2026-27",
};

export const NEUFIN_PLAN = {
  id: "smart-saver-illustrative",
  name: "Smart Saver (illustrative)",
  // Illustrative delivered price incl. assumed open-access costs. NOT a supplier-confirmed price.
  deliveredPricePerKvah: 5.1, // ₹/kVAh
  // Share of the site's annual consumption Neufin supplies. Savings are counted only on this share.
  supplyShare: 0.6,
  eligibleCategories: ["HT-I"],
  // Neufin's site: "Plans starting from just 10,000 units per month".
  // ASSUMPTION: one unit = one kWh. Eligibility uses kWh; the tariff and savings use kVAh (how Tata
  // Power bills HT). Compared against the average of the 12 verified monthly kWh readings.
  minMonthlyKwh: 10_000, // kWh / month
};

export const CONSENT = {
  purpose: "Indicative savings quote from Neufin",
  scope: ["energy_passport", "meter_digest"] as const,
  validDays: 30,
};

export const EXCLUSIONS = [
  "Demand charges (assumed unchanged in both cases)",
  "Time-of-day adjustments",
  "Fuel adjustment charge (FAC)",
  "Bulk-consumption rebates",
  "Electricity duty and taxes",
];
