// Admin page data, read live from the database.
import { pool } from "@/lib/db";
import { ok, toInr } from "@/lib/http";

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
             CASE WHEN c.status = 'active' AND c.expires_at <= now() THEN 'expired' ELSE c.status END AS shown_status,
             q.savings_paise, q.current_cost_paise, t.reference AS request_reference
      FROM consents c
      JOIN sites s ON s.id = c.site_id
      LEFT JOIN quotes q ON q.consent_id = c.id
      LEFT JOIN transactions t ON t.quote_id = q.id AND t.status = 'requested'
      ORDER BY c.granted_at DESC LIMIT 50`)
  ).rows.map(({ savings_paise, current_cost_paise, ...c }) => ({
    ...c,
    // What the consent led to: a request, a quote nobody acted on, or nothing.
    quoteSavingsInr: savings_paise == null ? null : toInr(savings_paise),
    quoteSavingsPct: savings_paise == null ? null : Math.round((Number(savings_paise) / Number(current_cost_paise)) * 1000) / 10,
  }));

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
