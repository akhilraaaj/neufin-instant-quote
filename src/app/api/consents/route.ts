// Screen 2: record the customer's decision. On Allow, the mock wallet presents the credentials.
import { CONSENT } from "@/lib/config";
import { pool } from "@/lib/db";
import { ies } from "@/lib/ies-adapter";
import { fail, ok } from "@/lib/http";

export async function POST(req: Request) {
  const { siteId, decision } = await req.json();
  if (!["allow", "deny"].includes(decision)) return fail(400, "Decision must be allow or deny");

  const site = (await pool.query(`SELECT * FROM sites WHERE id = $1`, [siteId])).rows[0];
  if (!site) return fail(404, "Site not found");

  const scope = [...CONSENT.scope];
  const expiresAt = new Date(Date.now() + CONSENT.validDays * 86_400_000);
  const status = decision === "allow" ? "active" : "denied";

  const consent = (
    await pool.query(
      `INSERT INTO consents (site_id, scope, purpose, status, expires_at) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [siteId, scope, CONSENT.purpose, status, expiresAt],
    )
  ).rows[0];

  if (status === "denied") return ok({ consentId: consent.id, status, presented: [] });

  // The customer's wallet presents only what's in scope
  const presented = ies.requestPresentation(site.consumer_no, scope);
  for (const p of presented) {
    await pool.query(
      `INSERT INTO energy_credentials (site_id, consent_id, type, payload, signature) VALUES ($1, $2, $3, $4, $5)`,
      [siteId, consent.id, p.credential.type, p.credential, p.signature],
    );
  }

  return ok({ consentId: consent.id, status, expiresAt, presented: presented.map((p) => p.credential.type) });
}
