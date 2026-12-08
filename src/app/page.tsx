"use client";
// The customer journey: 5 screens, one component, one piece of state per screen.
import { useState } from "react";
import { inr, monthLabel, units } from "@/lib/format";

type Site = { siteId: number; consumerNo: string; companyName: string; tariffCategory: string; contractDemandKva: number; eligible: boolean; reason: string | null };
type Check = { type: string; ok: boolean; reason: string | null };
type Quote = {
  id: number; annualKvah: number; currentCostInr: number; neufinCostInr: number; savingsInr: number; savingsPct: number;
  monthly: { month: string; kvah: number; currentInr: number; neufinInr: number }[];
  assumptions: { planName: string; tataPowerRate: number; tataPowerSource: string; neufinRate: number; supplyShare: number; monthsProvided: number; annualised: boolean; exclusions: string[] };
};
type Txn = { reference: string; supplyStart: string; supplyEnd: string; expectedAnnualKvah: number; planId: string };

const DEMO_SITES = [
  ["TPM-HT-100231", "eligible"],
  ["TPM-HT-100458", "eligible, large"],
  ["TPM-HT-100903", "one month missing"],
  ["TPM-HT-100772", "too small for plan"],
  ["TPM-HT-200115", "HT-II hotel, out of scope"],
];
const CRED_NAMES: Record<string, string> = { energy_passport: "Energy Passport", meter_digest: "Meter Digest (12 months)" };

async function post(url: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  const data = await res.json();
  return { ok: res.ok, status: res.status, data };
}

function nextMonths(n: number) {
  const out: string[] = [];
  const d = new Date();
  for (let i = 1; i <= n; i++) {
    const m = new Date(d.getFullYear(), d.getMonth() + i, 1);
    out.push(`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

export default function Home() {
  const [screen, setScreen] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [consumerNo, setConsumerNo] = useState("");
  const [email, setEmail] = useState("");
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [site, setSite] = useState<Site | null>(null);
  const [consentId, setConsentId] = useState<number | null>(null);
  const [presented, setPresented] = useState<string[]>([]);
  const [denied, setDenied] = useState(false);
  const [checks, setChecks] = useState<Check[]>([]);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [supplyStart, setSupplyStart] = useState(nextMonths(6)[2]);
  const [idemKey] = useState(() => crypto.randomUUID()); // one key per "Proceed" intent
  const [txn, setTxn] = useState<Txn | null>(null);
  const [retryNote, setRetryNote] = useState<string | null>(null);

  async function run<T>(fn: () => Promise<T>) {
    setBusy(true);
    setError(null);
    try { return await fn(); } finally { setBusy(false); }
  }

  // Screen 1
  const sendOtp = () => run(async () => {
    const r = await post("/api/lookup", { consumerNo, email });
    if (!r.ok) return setError(r.data.error);
    setOtpSentTo(r.data.otpSentTo);
  });
  const checkOtp = () => run(async () => {
    const r = await post("/api/verify-otp", { consumerNo, email, otp });
    if (!r.ok) return setError(r.data.error);
    setSite(r.data);
    if (r.data.eligible) setScreen(2);
  });

  // Screen 2
  const decide = (decision: "allow" | "deny") => run(async () => {
    const r = await post("/api/consents", { siteId: site!.siteId, decision });
    if (!r.ok) return setError(r.data.error);
    setConsentId(r.data.consentId);
    if (decision === "deny") return setDenied(true);
    setPresented(r.data.presented);
    setScreen(3);
  });

  // Screen 3: verify + calculate + save quote
  const verify = () => run(async () => {
    const r = await post("/api/credentials/verify", { consentId });
    setChecks(r.data.checks ?? []);
    if (!r.ok) return setError(r.data.error);
    setQuote(r.data.quote);
    setScreen(4);
  });

  // Screen 4: the energy transaction
  const proceed = () => run(async () => {
    const r = await post("/api/transactions", { quoteId: quote!.id, supplyStart }, { "Idempotency-Key": idemKey });
    if (!r.ok) return setError(r.data.error + (r.data.transaction ? ` (reference ${r.data.transaction.reference})` : ""));
    setTxn(r.data.transaction);
    setScreen(5);
  });
  const retry = () => run(async () => {
    const r = await post("/api/transactions", { quoteId: quote!.id, supplyStart }, { "Idempotency-Key": idemKey });
    setRetryNote(`Server returned ${r.data.transaction.reference} again (duplicate: ${r.data.duplicate}). Still one transaction.`);
  });

  const restart = () => window.location.reload();

  return (
    <>
      {screen === 1 && (
        <div className="card">
          <p className="step">Step 1 of 5</p>
          <h1>Check your site</h1>
          <p>See how much your site could save with Neufin, using verified data from your utility.</p>
          <div className="row">
            <div>
              <label>Tata Power consumer number</label>
              <input value={consumerNo} onChange={(e) => setConsumerNo(e.target.value)} placeholder="TPM-HT-100231" disabled={!!otpSentTo} />
            </div>
            <div>
              <label>Work email</label>
              <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="energy@company.com" disabled={!!otpSentTo} />
            </div>
          </div>
          {!otpSentTo && (
            <>
              <div className="demo" style={{ marginTop: 12 }}>
                Demo sites:{" "}
                {DEMO_SITES.map(([no, label]) => (
                  <button key={no} onClick={() => { setConsumerNo(no); setEmail(email || "energy@example.com"); }} title={label}>
                    {no} · {label}
                  </button>
                ))}
              </div>
              <div className="actions"><button className="primary" onClick={sendOtp} disabled={busy}>Continue</button></div>
            </>
          )}
          {otpSentTo && !site?.eligible && (
            <>
              <label>Enter the code sent to {otpSentTo}</label>
              <input value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="6-digit code" />
              <div className="note">Mock OTP for the demo: 123456</div>
              {site && !site.eligible && <div className="error">{site.reason}</div>}
              <div className="actions">
                <button onClick={restart}>Start over</button>
                <button className="primary" onClick={checkOtp} disabled={busy}>Verify</button>
              </div>
            </>
          )}
          {error && <div className="error">{error}</div>}
        </div>
      )}

      {screen === 2 && site && (
        <div className="card">
          <p className="step">Step 2 of 5</p>
          <h1>Share your energy data</h1>
          <dl className="kv">
            <dt>Site</dt><dd>{site.companyName}</dd>
            <dt>Consumer number</dt><dd>{site.consumerNo}</dd>
            <dt>Connection</dt><dd>{site.tariffCategory} · {units(site.contractDemandKva)} kVA contract demand</dd>
          </dl>
          <div className="note" style={{ marginTop: 16 }}>
            <strong>Neufin is asking your wallet for:</strong> Energy Passport and Meter Digest (12 billing cycles).<br />
            <strong>Purpose:</strong> an indicative savings quote only. <strong>Access ends:</strong> in 30 days, or when you revoke it.
          </div>
          {denied ? (
            <div className="error">You denied sharing. Nothing was shared with Neufin.</div>
          ) : (
            <div className="actions">
              <button onClick={() => decide("deny")} disabled={busy}>Deny</button>
              <button className="primary" onClick={() => decide("allow")} disabled={busy}>Allow</button>
            </div>
          )}
          {denied && <div className="actions"><button onClick={restart}>Start over</button></div>}
          {error && <div className="error">{error}</div>}
        </div>
      )}

      {screen === 3 && (
        <div className="card">
          <p className="step">Step 3 of 5</p>
          <h1>Verify your data</h1>
          <p>Your wallet shared these credentials. Neufin checks each one before using it.</p>
          <ul className="checks">
            {presented.map((t) => {
              const c = checks.find((x) => x.type === t);
              return (
                <li key={t}>
                  {c ? (c.ok ? <span className="ok">✓</span> : <span className="bad">✗</span>) : "•"} {CRED_NAMES[t]}
                  {c && !c.ok && <span className="bad"> · {c.reason}</span>}
                </li>
              );
            })}
          </ul>
          <div className="note">Checks: issuer signature, credential expiry, consumer match, active consent, data scope.</div>
          {error && <div className="error">{error}</div>}
          <div className="actions">
            {error ? <button onClick={restart}>Start over</button> : <button className="primary" onClick={verify} disabled={busy}>{busy ? "Checking…" : "See my quote"}</button>}
          </div>
        </div>
      )}

      {screen === 4 && quote && (
        <>
          <div className="card">
            <p className="step">Step 4 of 5</p>
            <h1>Your estimated savings</h1>
            <ul className="checks" style={{ marginBottom: 16 }}>
              {checks.map((c) => <li key={c.type}><span className="ok">✓</span> {CRED_NAMES[c.type]} verified</li>)}
            </ul>
            <div className="metrics">
              <div className="metric"><div className="label">Tata Power today (per year)</div><div className="value">{inr(quote.currentCostInr)}</div></div>
              <div className="metric"><div className="label">With {quote.assumptions.planName}</div><div className="value">{inr(quote.neufinCostInr)}</div></div>
              <div className="metric highlight"><div className="label">Estimated annual savings</div><div className="value">{inr(quote.savingsInr)} ({quote.savingsPct}%)</div></div>
            </div>
            <Chart quote={quote} />
          </div>

          <div className="card">
            <h2>How this was calculated</h2>
            <p style={{ marginTop: 0 }}>
              {Math.round(quote.assumptions.supplyShare * 100)}% × (₹{quote.assumptions.tataPowerRate.toFixed(2)} − ₹{quote.assumptions.neufinRate.toFixed(2)}) × {units(quote.annualKvah)} kVAh
            </p>
            <dl className="kv">
              <dt>Annual consumption</dt><dd>{units(quote.annualKvah)} kVAh{quote.assumptions.annualised && ` (annualised from ${quote.assumptions.monthsProvided} months)`}</dd>
              <dt>Tata Power rate</dt><dd>₹{quote.assumptions.tataPowerRate}/kVAh base variable tariff · {quote.assumptions.tataPowerSource}</dd>
              <dt>Neufin rate</dt><dd>₹{quote.assumptions.neufinRate.toFixed(2)}/kVAh illustrative delivered price, incl. assumed open-access costs</dd>
              <dt>Neufin supplies</dt><dd>{Math.round(quote.assumptions.supplyShare * 100)}% of consumption; the rest stays with Tata Power</dd>
              <dt>Not included</dt><dd>{quote.assumptions.exclusions.join(", ")}</dd>
            </dl>
            <div className="note">Indicative estimate from synthetic data. Not a supplier-confirmed price or a full bill.</div>
          </div>

          <div className="card">
            <h2>Proceed with this plan</h2>
            <label>Supply start</label>
            <select value={supplyStart} onChange={(e) => setSupplyStart(e.target.value)}>
              {nextMonths(6).map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
            </select>
            {error && <div className="error">{error}</div>}
            <div className="actions"><button className="primary" onClick={proceed} disabled={busy}>Proceed with this plan</button></div>
          </div>
        </>
      )}

      {screen === 5 && txn && (
        <div className="card">
          <p className="step">Step 5 of 5</p>
          <h1>Request sent</h1>
          <div className="label demo">Your reference</div>
          <div className="ref">{txn.reference}</div>
          <dl className="kv" style={{ marginTop: 16 }}>
            <dt>Site</dt><dd>{site?.companyName}</dd>
            <dt>Plan</dt><dd>{quote?.assumptions.planName}</dd>
            <dt>Supply period</dt><dd>{String(txn.supplyStart).slice(0, 10)} to {String(txn.supplyEnd).slice(0, 10)}</dd>
            <dt>Expected annual use</dt><dd>{units(txn.expectedAnnualKvah)} kVAh</dd>
          </dl>
          <div className="note">This is a request to proceed, not a signed contract. Neufin's team will contact you.</div>
          <div className="actions">
            <button onClick={retry} disabled={busy}>Send again (test a retry)</button>
            <button onClick={restart}>New quote</button>
          </div>
          {retryNote && <div className="note">{retryNote}</div>}
        </div>
      )}
    </>
  );
}

function Chart({ quote }: { quote: Quote }) {
  const max = Math.max(...quote.monthly.map((m) => m.currentInr));
  return (
    <>
      <div className="chart">
        {quote.monthly.map((m) => (
          <div className="col" key={m.month} title={`${monthLabel(m.month)}: ${inr(m.currentInr)} → ${inr(m.neufinInr)}`}>
            <div className="bar tp" style={{ height: `${(m.currentInr / max) * 100}%` }} />
            <div className="bar nf" style={{ height: `${(m.neufinInr / max) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="chart-labels">{quote.monthly.map((m) => <span key={m.month}>{monthLabel(m.month)}</span>)}</div>
      <div className="legend" style={{ marginTop: 8 }}>
        <span><i style={{ background: "var(--tp)" }} />Tata Power only</span>
        <span><i style={{ background: "var(--green)" }} />With Neufin</span>
      </div>
    </>
  );
}
