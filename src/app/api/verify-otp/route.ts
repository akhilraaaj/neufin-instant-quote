// Screen 1b: check the mock OTP, save the site, and check it is in scope (HT-I).
import { NEUFIN_PLAN } from "@/lib/config";
import { pool } from "@/lib/db";
import { ies } from "@/lib/ies-adapter";
import { fail, ok } from "@/lib/http";

export async function POST(req: Request) {
  const { consumerNo, email, otp } = await req.json();
  if (!ies.checkOtp(String(consumerNo), String(otp ?? ""))) return fail(401, "That code doesn't match. Try again.");

  const conn = ies.lookupConnection(String(consumerNo))!;
  const { rows } = await pool.query(
    `INSERT INTO sites (consumer_no, discom, company_name, tariff_category, contract_demand_kva, email)
     VALUES ($1, 'Tata Power Mumbai', $2, $3, $4, $5)
     ON CONFLICT (consumer_no, discom) DO UPDATE SET email = EXCLUDED.email
     RETURNING id`,
    [conn.consumerNo, conn.companyName, conn.tariffCategory, conn.contractDemandKva, String(email)],
  );

  const eligible = NEUFIN_PLAN.eligibleCategories.includes(conn.tariffCategory);
  return ok({
    siteId: rows[0].id,
    consumerNo: conn.consumerNo,
    companyName: conn.companyName,
    tariffCategory: conn.tariffCategory,
    contractDemandKva: conn.contractDemandKva,
    eligible,
    reason: eligible ? null : `${conn.tariffCategory} sites aren't covered yet. This version supports HT-I industrial sites.`,
  });
}
