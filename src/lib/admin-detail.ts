// One consent and everything that hangs off it: the site, the credentials the
// wallet presented, the quote made from them and the request (if any).
// Used by the admin detail panel for both a procurement request and a consent.
import { pool } from "@/lib/db";
import { formatQuote } from "@/lib/quote-format";

export async function loadConsentDetail(consentId: number) {
  const consent = (
    await pool.query(
      `SELECT c.*, CASE WHEN c.status = 'active' AND c.expires_at <= now() THEN 'expired' ELSE c.status END AS shown_status
       FROM consents c WHERE c.id = $1`,
      [consentId],
    )
  ).rows[0];
  if (!consent) return null;

  const [site, credentials, quote] = await Promise.all([
    pool.query(`SELECT * FROM sites WHERE id = $1`, [consent.site_id]).then((r) => r.rows[0]),
    pool
      .query(`SELECT type, verified_at, verify_error, presented_at FROM energy_credentials WHERE consent_id = $1 ORDER BY type`, [consentId])
      .then((r) => r.rows),
    pool.query(`SELECT * FROM quotes WHERE consent_id = $1`, [consentId]).then((r) => r.rows[0]),
  ]);
  const transaction = quote
    ? (await pool.query(`SELECT * FROM transactions WHERE quote_id = $1`, [quote.id])).rows[0]
    : undefined;

  return {
    site: {
      consumerNo: site.consumer_no,
      discom: site.discom,
      companyName: site.company_name,
      tariffCategory: site.tariff_category,
      contractDemandKva: site.contract_demand_kva,
      email: site.email,
    },
    consent: {
      id: consent.id,
      status: consent.shown_status as string,
      scope: consent.scope as string[],
      purpose: consent.purpose as string,
      grantedAt: consent.granted_at,
      expiresAt: consent.expires_at,
      revokedAt: consent.revoked_at,
    },
    credentials: credentials.map((c) => ({
      type: c.type as string,
      verifiedAt: c.verified_at,
      verifyError: c.verify_error as string | null,
      presentedAt: c.presented_at,
    })),
    quote: quote ? formatQuote(quote) : null,
    transaction: transaction
      ? {
          reference: transaction.reference,
          status: transaction.status,
          planId: transaction.plan_id,
          supplyStart: transaction.supply_start,
          supplyEnd: transaction.supply_end,
          expectedAnnualKvah: Number(transaction.expected_annual_kvah),
          createdAt: transaction.created_at,
        }
      : null,
  };
}

export type ConsentDetail = NonNullable<Awaited<ReturnType<typeof loadConsentDetail>>>;
