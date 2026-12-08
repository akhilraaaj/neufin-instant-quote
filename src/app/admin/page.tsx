"use client";
// Neufin-only page. Every number is read live from the database via /api/admin/metrics.
import { useEffect, useState } from "react";
import { units } from "@/lib/format";

type Metrics = {
  sites: number;
  consents: { active: number; denied: number; revoked: number };
  quotes: number;
  transactions: number;
  conversionPct: number;
  expectedAnnualKvah: number;
  recentTransactions: { reference: string; company_name: string; consumer_no: string; supply_start: string; expected_annual_kvah: string; created_at: string }[];
  recentConsents: { id: number; company_name: string; consumer_no: string; shown_status: string; granted_at: string; expires_at: string }[];
};

export default function Admin() {
  const [m, setM] = useState<Metrics | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => setM(await (await fetch("/api/admin/metrics", { cache: "no-store" })).json());
  useEffect(() => { load(); }, []);

  async function revoke(id: number) {
    const res = await fetch(`/api/admin/consents/${id}/revoke`, { method: "POST" });
    setMsg(res.ok ? `Consent ${id} revoked. New credential checks and quotes for it will be refused.` : "Couldn't revoke that consent.");
    load();
  }

  if (!m) return <div className="card">Loading…</div>;
  return (
    <div className="wide" style={{ margin: "0 auto" }}>
      <div className="card">
        <p className="step">Neufin team only</p>
        <h1>Energy transactions</h1>
        <div className="metrics">
          <div className="metric"><div className="label">Sites looked up</div><div className="value">{m.sites}</div></div>
          <div className="metric"><div className="label">Quotes</div><div className="value">{m.quotes}</div></div>
          <div className="metric highlight"><div className="label">Energy transactions</div><div className="value">{m.transactions}</div></div>
          <div className="metric"><div className="label">Quote → request</div><div className="value">{m.conversionPct}%</div></div>
          <div className="metric"><div className="label">Expected annual kVAh</div><div className="value" style={{ fontSize: 18 }}>{units(m.expectedAnnualKvah)}</div></div>
        </div>
        <div className="note">
          Energy transaction = one customer-confirmed request to proceed with a Neufin plan, for one site and one supply period.
          Consents: {m.consents.active} active, {m.consents.denied} denied, {m.consents.revoked} revoked.
        </div>
        <div className="actions"><button onClick={load}>Refresh</button></div>
      </div>

      <div className="card">
        <h2>Procurement requests</h2>
        <table>
          <thead><tr><th>Reference</th><th>Site</th><th>Supply start</th><th>Expected kVAh/yr</th><th>Created</th></tr></thead>
          <tbody>
            {m.recentTransactions.map((t) => (
              <tr key={t.reference}>
                <td>{t.reference}</td><td>{t.company_name}</td><td>{String(t.supply_start).slice(0, 10)}</td>
                <td>{units(Number(t.expected_annual_kvah))}</td><td>{new Date(t.created_at).toLocaleString("en-IN")}</td>
              </tr>
            ))}
            {m.recentTransactions.length === 0 && <tr><td colSpan={5}>No requests yet.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2>Consents</h2>
        {msg && <div className="note">{msg}</div>}
        <table>
          <thead><tr><th>ID</th><th>Site</th><th>Status</th><th>Expires</th><th></th></tr></thead>
          <tbody>
            {m.recentConsents.map((c) => (
              <tr key={c.id}>
                <td>{c.id}</td><td>{c.company_name}</td><td>{c.shown_status}</td>
                <td>{new Date(c.expires_at).toLocaleDateString("en-IN")}</td>
                <td>{c.shown_status === "active" && <button onClick={() => revoke(c.id)}>Revoke</button>}</td>
              </tr>
            ))}
            {m.recentConsents.length === 0 && <tr><td colSpan={5}>No consents yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
