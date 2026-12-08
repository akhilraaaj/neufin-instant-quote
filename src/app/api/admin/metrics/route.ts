// Admin page data, read live from the database.
import { pool } from "@/lib/db";
import { ok } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const totals = (
    await pool.query(`
      SELECT
        (SELECT count(*) FROM sites)                                   AS sites,
        (SELECT count(*) FROM consents WHERE status = 'active' AND expires_at > now()) AS consents_active,
        (SELECT count(*) FROM consents WHERE status = 'denied')        AS consents_denied,
        (SELECT count(*) FROM consents WHERE status = 'revoked')       AS consents_revoked,
        (SELECT count(*) FROM quotes)                                  AS quotes,
        (SELECT count(*) FROM transactions WHERE status = 'requested') AS transactions,
        (SELECT coalesce(sum(expected_annual_kvah), 0) FROM transactions WHERE status = 'requested') AS expected_kvah
    `)
  ).rows[0];

  const transactions = (
    await pool.query(`
      SELECT t.reference, t.supply_start, t.expected_annual_kvah, t.created_at, s.company_name, s.consumer_no
      FROM transactions t JOIN sites s ON s.id = t.site_id
      WHERE t.status = 'requested' ORDER BY t.created_at DESC LIMIT 50`)
  ).rows;

  const consents = (
    await pool.query(`
      SELECT c.id, c.status, c.expires_at, c.granted_at, s.company_name, s.consumer_no,
             CASE WHEN c.status = 'active' AND c.expires_at <= now() THEN 'expired' ELSE c.status END AS shown_status
      FROM consents c JOIN sites s ON s.id = c.site_id
      ORDER BY c.granted_at DESC LIMIT 50`)
  ).rows;

  const quotes = Number(totals.quotes);
  const tx = Number(totals.transactions);
  return ok({
    sites: Number(totals.sites),
    consents: {
      active: Number(totals.consents_active),
      denied: Number(totals.consents_denied),
      revoked: Number(totals.consents_revoked),
    },
    quotes,
    transactions: tx,
    conversionPct: quotes ? Math.round((tx / quotes) * 1000) / 10 : 0,
    expectedAnnualKvah: Number(totals.expected_kvah),
    recentTransactions: transactions,
    recentConsents: consents,
  });
}
