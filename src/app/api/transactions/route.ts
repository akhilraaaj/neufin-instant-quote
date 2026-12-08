// Screen 4 -> 5: "Proceed with this plan" creates ONE energy transaction (a procurement request).
// Retries are safe: same Idempotency-Key or same quote -> same transaction back.
import { randomBytes } from "node:crypto";
import { pool } from "@/lib/db";
import { fail, ok } from "@/lib/http";

function format(row: Record<string, any>) {
  return {
    reference: row.reference,
    quoteId: row.quote_id,
    planId: row.plan_id,
    supplyStart: row.supply_start,
    supplyEnd: row.supply_end,
    expectedAnnualKvah: Number(row.expected_annual_kvah),
    status: row.status,
    createdAt: row.created_at,
  };
}

export async function POST(req: Request) {
  const idemKey = req.headers.get("Idempotency-Key");
  if (!idemKey) return fail(400, "Missing Idempotency-Key header");
  const { quoteId, supplyStart } = await req.json();
  if (!/^\d{4}-\d{2}$/.test(String(supplyStart ?? ""))) return fail(400, "Choose a supply start month");

  // 1. Same click retried? Return what we already saved.
  const byKey = (await pool.query(`SELECT * FROM transactions WHERE idempotency_key = $1`, [idemKey])).rows[0];
  if (byKey) return ok({ transaction: format(byKey), duplicate: true });

  // 2. Same quote already turned into a request? Return that one.
  const byQuote = (await pool.query(`SELECT * FROM transactions WHERE quote_id = $1`, [quoteId])).rows[0];
  if (byQuote) return ok({ transaction: format(byQuote), duplicate: true });

  const quote = (await pool.query(`SELECT * FROM quotes WHERE id = $1`, [quoteId])).rows[0];
  if (!quote) return fail(404, "Quote not found");

  const start = `${supplyStart}-01`;
  const reference = `NF-${new Date().getFullYear()}-${randomBytes(3).toString("hex").toUpperCase()}`;

  try {
    const row = (
      await pool.query(
        `INSERT INTO transactions (reference, quote_id, site_id, plan_id, supply_start, supply_end, expected_annual_kvah, idempotency_key)
         VALUES ($1, $2, $3, $4, $5::date, ($5::date + INTERVAL '1 year' - INTERVAL '1 day')::date, $6, $7)
         RETURNING *`,
        [reference, quote.id, quote.site_id, quote.plan_id, start, quote.annual_kvah, idemKey],
      )
    ).rows[0];
    return ok({ transaction: format(row), duplicate: false }, 201);
  } catch (err: any) {
    if (err.code !== "23505") throw err; // 23505 = unique violation
    // Two requests raced past the checks above: the database kept exactly one.
    const winner = (
      await pool.query(`SELECT * FROM transactions WHERE idempotency_key = $1 OR quote_id = $2`, [idemKey, quote.id])
    ).rows[0];
    if (winner) return ok({ transaction: format(winner), duplicate: true });
    // Different quote, same site + supply period: blocked by one_active_request_per_site_period
    const active = (
      await pool.query(`SELECT * FROM transactions WHERE site_id = $1 AND supply_start = $2 AND status = 'requested'`, [
        quote.site_id,
        start,
      ])
    ).rows[0];
    return fail(409, "This site already has an active request for that supply period", {
      transaction: active ? format(active) : null,
    });
  }
}
