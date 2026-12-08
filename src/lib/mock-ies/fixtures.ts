// MOCK DATA: stands in for Tata Power Mumbai's own records inside IES.
// All five sites and every number below are synthetic.

export type UtilityRecord = {
  consumerNo: string;
  companyName: string;
  premise: string;
  tariffCategory: "HT-I" | "HT-II";
  contractDemandKva: number;
  meterId: string;
  registeredMobile: string;
  months: { month: string; kwh: number; kvah: number; billedDemandKva: number }[];
};

const MONTHS = [
  "2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05",
  "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11",
];
// SYNTHETIC-DATA ASSUMPTION: an average power factor of 0.97, used only to derive each month's kWh
// (real energy) from its kVAh (apparent energy). HT meters record both; this is not a universal figure.
const ASSUMED_POWER_FACTOR = 0.97;

// Gentle seasonal shape so the monthly chart isn't flat
const SEASON = [0.94, 0.96, 0.97, 1.03, 1.08, 1.1, 1.0, 0.95, 0.96, 1.0, 1.02, 0.99];

function history(avgKvah: number, contractKva: number) {
  return MONTHS.map((month, i) => {
    const kvah = Math.round(avgKvah * SEASON[i]);
    return {
      month,
      kwh: Math.round(kvah * ASSUMED_POWER_FACTOR),
      kvah,
      billedDemandKva: Math.round(contractKva * (0.78 + 0.1 * SEASON[i] - 0.09)),
    };
  });
}

export const UTILITY_RECORDS: UtilityRecord[] = [
  {
    consumerNo: "TPM-HT-100231",
    companyName: "Shree Textile Mills Pvt Ltd",
    premise: "Plot 14, MIDC Andheri East, Mumbai",
    tariffCategory: "HT-I",
    contractDemandKva: 1200,
    meterId: "MTR-TPM-88231",
    registeredMobile: "+91 98XXX XX231",
    months: history(420_000, 1200),
  },
  {
    consumerNo: "TPM-HT-100458",
    companyName: "Konkan Auto Components Ltd",
    premise: "Unit 3, Chembur Industrial Estate, Mumbai",
    tariffCategory: "HT-I",
    contractDemandKva: 2500,
    meterId: "MTR-TPM-88458",
    registeredMobile: "+91 97XXX XX458",
    months: history(950_000, 2500),
  },
  {
    consumerNo: "TPM-HT-100772",
    companyName: "Vardhan Packaging Works",
    premise: "Gala 9, Vikhroli West, Mumbai",
    tariffCategory: "HT-I",
    contractDemandKva: 150,
    meterId: "MTR-TPM-88772",
    registeredMobile: "+91 99XXX XX772",
    months: history(8_500, 150), // below the plan's 10,000 units/month
  },
  {
    consumerNo: "TPM-HT-200115",
    companyName: "Harbour View Hotel",
    premise: "Marine Lines, Mumbai",
    tariffCategory: "HT-II", // commercial: outside MVP scope
    contractDemandKva: 900,
    meterId: "MTR-TPM-90115",
    registeredMobile: "+91 98XXX XX115",
    months: history(300_000, 900),
  },
  {
    consumerNo: "TPM-HT-100903",
    companyName: "Marine Foods Processing Pvt Ltd",
    premise: "Sewri Industrial Area, Mumbai",
    tariffCategory: "HT-I",
    contractDemandKva: 800,
    meterId: "MTR-TPM-88903",
    registeredMobile: "+91 96XXX XX903",
    months: history(260_000, 800),
  },
];

export const MOCK_OTP = "123456";
