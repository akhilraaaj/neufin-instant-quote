// Admin detail: one procurement request, shown through the consent it came from.
import { loadConsentDetail } from "@/lib/admin-detail";
import { pool } from "@/lib/db";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  const row = (
    await pool.query(
      `SELECT q.consent_id FROM transactions t JOIN quotes q ON q.id = t.quote_id WHERE t.reference = $1`,
      [reference],
    )
  ).rows[0];
  if (!row) return fail(404, "Request not found");
  return ok(await loadConsentDetail(row.consent_id));
}
