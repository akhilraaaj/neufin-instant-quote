// Revoke a consent: later credential checks and new quotes for it are refused.
import { pool } from "@/lib/db";
import { fail, ok } from "@/lib/http";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = (
    await pool.query(
      `UPDATE consents SET status = 'revoked', revoked_at = now() WHERE id = $1 AND status = 'active' RETURNING id, status`,
      [id],
    )
  ).rows[0];
  if (!row) return fail(404, "No active consent with that id");
  return ok(row);
}
