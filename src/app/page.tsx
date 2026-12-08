"use client";
// The customer journey: 5 screens, one component, one piece of state per screen.
import { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, BarChart3, Check, Copy, Info, Loader2, Lock, Pencil, RotateCcw, XCircle } from "lucide-react";
import { inr, monthLabel, units } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ChartLegendInline, SavingsChart } from "@/components/savings-chart";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Site = { siteId: number; consumerNo: string; companyName: string; tariffCategory: string; contractDemandKva: number; eligible: boolean; reason: string | null };
type Check = { type: string; ok: boolean; reason: string | null };
type Quote = {
  id: number; annualKvah: number; currentCostInr: number; neufinCostInr: number; savingsInr: number; savingsPct: number;
  monthly: { month: string; kvah: number; currentInr: number; neufinInr: number }[];
  assumptions: { planName: string; tataPowerRate: number; tataPowerSource: string; neufinRate: number; supplyShare: number; monthsProvided: number; exclusions: string[] };
};
type Txn = { reference: string; supplyStart: string; supplyEnd: string; expectedAnnualKvah: number; planId: string };
type Screen = 1 | 2 | 3 | 4 | 5;

const DEMO_SITES = [
  ["TPM-HT-100231", "Eligible"],
  ["TPM-HT-100458", "Eligible, large load"],
  ["TPM-HT-100903", "Eligible, smaller load"],
  ["TPM-HT-100772", "Too small for the plan"],
  ["TPM-HT-200115", "HT-II hotel, out of scope"],
];
const CRED: Record<string, { name: string; what: string; color: string }> = {
  energy_passport: { name: "Energy Passport", what: "Connection, tariff, contract demand", color: "bg-[#064e3b]" },
  meter_digest: { name: "Meter Digest", what: "12 billing cycles of kWh and kVAh", color: "bg-[#1e3a8a]" },
};
const CHECK_NAMES = ["Issuer signature", "Expiry", "Consumer match", "Active consent", "Data scope"];
const STEPS = ["Check site", "Share data", "Verify", "Quote", "Request"];
// [heading, heading end, lead]
const HEADINGS: Record<Screen, [string, string, string]> = {
  1: ["What could your site ", "save?", "Enter a Tata Power HT consumer number. We confirm it with the utility before anything else."],
  2: ["Share two ", "credentials", "Your IES wallet sends them to Neufin. Nothing else on your account is visible."],
  3: ["Verify your ", "data", "Your wallet shared these two credentials. Neufin checks each one is genuine and in date before a single number is used."],
  4: ["Your indicative ", "quote", "Worked out from your own verified meter readings, month by month."],
  5: ["Request ", "received", "Neufin's team picks it up from here."],
};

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
const ymd = (s: string) => String(s).slice(0, 10);
const ym = (s: string) => String(s).slice(0, 7);

// The flow is kept in this browser tab's session storage, so a refresh lands on
// the same screen: on Done it shows the same transaction reference (PRD screen 5).
// Starting over clears it and remounts the flow with a fresh idempotency key.
const STORAGE_KEY = "neufin-quote-flow";
type Saved = {
  screen: Screen; reached: Screen; consumerNo: string; email: string; otpSentTo: string | null;
  site: Site | null; consentId: number | null; presented: string[]; denied: boolean; checks: Check[];
  quote: Quote | null; supplyStart: string; idemKey: string; txn: Txn | null; conflict: Txn | null;
};
function readSaved(): Saved | null {
  try { const raw = sessionStorage.getItem(STORAGE_KEY); return raw ? (JSON.parse(raw) as Saved) : null; } catch { return null; }
}

export default function Home() {
  const [run, setRun] = useState(0);
  const [init, setInit] = useState<Saved | null | undefined>(undefined); // undefined = not read yet
  useEffect(() => { setInit(readSaved()); }, []);
  if (init === undefined) return null; // session storage is browser-only; read it before the first paint of the flow
  const restart = () => {
    try { sessionStorage.removeItem(STORAGE_KEY); } catch {}
    setInit(null);
    setRun((r) => r + 1);
    window.scrollTo({ top: 0 });
  };
  return <QuoteFlow key={run} init={init} onRestart={restart} />;
}

function QuoteFlow({ init, onRestart }: { init: Saved | null; onRestart: () => void }) {
  const [screen, setScreenRaw] = useState<Screen>(init?.screen ?? 1);
  const [reached, setReached] = useState<Screen>(init?.reached ?? 1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [consumerNo, setConsumerNo] = useState(init?.consumerNo ?? "");
  const [email, setEmail] = useState(init?.email ?? "");
  const [otpSentTo, setOtpSentTo] = useState<string | null>(init?.otpSentTo ?? null);
  const [otp, setOtp] = useState("");
  const [site, setSite] = useState<Site | null>(init?.site ?? null);
  const [consentId, setConsentId] = useState<number | null>(init?.consentId ?? null);
  const [presented, setPresented] = useState<string[]>(init?.presented ?? []);
  const [denied, setDenied] = useState(init?.denied ?? false);
  const [checks, setChecks] = useState<Check[]>(init?.checks ?? []);
  const [revealed, setRevealed] = useState(init?.checks.length ?? 0);
  const [quote, setQuote] = useState<Quote | null>(init?.quote ?? null);
  const months = nextMonths(6);
  const [supplyStart, setSupplyStart] = useState(init?.supplyStart ?? months[2]);
  const [idemKey] = useState(() => init?.idemKey ?? crypto.randomUUID()); // one key per "Proceed" intent, kept across refreshes
  const [txn, setTxn] = useState<Txn | null>(init?.txn ?? null);
  const [conflict, setConflict] = useState<Txn | null>(init?.conflict ?? null);
  const [retryNote, setRetryNote] = useState<string | null>(null);
  const otpRef = useRef<HTMLInputElement>(null);
  const sendRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const snapshot: Saved = { screen, reached, consumerNo, email, otpSentTo, site, consentId, presented, denied, checks, quote, supplyStart, idemKey, txn, conflict };
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot)); } catch {}
  }, [screen, reached, consumerNo, email, otpSentTo, site, consentId, presented, denied, checks, quote, supplyStart, idemKey, txn, conflict]);

  const setScreen = (s: Screen) => {
    setScreenRaw(s);
    setReached((r) => (s > r ? s : r));
    setError(null);
  };

  async function runTask<T>(fn: () => Promise<T>) {
    setBusy(true);
    setError(null);
    try { return await fn(); } finally { setBusy(false); }
  }

  // Screen 1
  const sendOtp = () => runTask(async () => {
    const r = await post("/api/lookup", { consumerNo: consumerNo.trim(), email: email.trim() });
    if (!r.ok) return setError(r.data.error);
    setOtpSentTo(r.data.otpSentTo);
    setTimeout(() => otpRef.current?.focus(), 50);
  });
  const checkOtp = (code = otp) => runTask(async () => {
    const r = await post("/api/verify-otp", { consumerNo: consumerNo.trim(), email: email.trim(), otp: code });
    if (!r.ok) return setError(r.data.error);
    setSite(r.data);
    if (r.data.eligible) setScreen(2);
  });
  const editSite = () => { setOtpSentTo(null); setOtp(""); setSite(null); setError(null); };

  // Screen 2
  const decide = (decision: "allow" | "deny") => runTask(async () => {
    const r = await post("/api/consents", { siteId: site!.siteId, decision });
    if (!r.ok) return setError(r.data.error);
    setConsentId(r.data.consentId);
    if (decision === "deny") return setDenied(true);
    setPresented(r.data.presented);
    setScreen(3);
  });

  // Screen 3: "See my quote" verifies the credentials, saves the usage and the quote (PRD screen 3).
  const verify = () => runTask(async () => {
    const r = await post("/api/credentials/verify", { consentId });
    setChecks(r.data.checks ?? []);
    if (!r.ok) return setError(r.data.error);
    setQuote(r.data.quote);
  });
  // Reveal results one at a time so each check reads as its own step.
  useEffect(() => {
    if (revealed >= checks.length) return;
    const t = setTimeout(() => setRevealed((n) => n + 1), 450);
    return () => clearTimeout(t);
  }, [checks, revealed]);
  const allRevealed = checks.length > 0 && revealed >= checks.length;
  // Once every tick is on screen, move to the saved quote.
  useEffect(() => {
    if (screen !== 3 || !allRevealed || !quote || error) return;
    const t = setTimeout(() => setScreen(4), 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, allRevealed, quote, error]);

  // Screen 4: the energy transaction
  const proceed = () => runTask(async () => {
    const r = await post("/api/transactions", { quoteId: quote!.id, supplyStart }, { "Idempotency-Key": idemKey });
    if (r.status === 409 && r.data.transaction) return setConflict(r.data.transaction);
    if (!r.ok) return setError(r.data.error);
    setTxn(r.data.transaction);
    setScreen(5);
  });
  const retry = () => runTask(async () => {
    const r = await post("/api/transactions", { quoteId: quote!.id, supplyStart }, { "Idempotency-Key": idemKey });
    setRetryNote(`The server returned ${r.data.transaction.reference} again (duplicate: ${String(r.data.duplicate)}). Still one request.`);
  });
  const viewConflict = () => { if (conflict) { setTxn(conflict); setScreen(5); } };

  const viewingExisting = screen === 5 && !!txn && txn.reference === conflict?.reference;
  const [title, accent, lead] = viewingExisting
    ? ["Your existing ", "request", "This site already asked to proceed for this supply period. Nothing new was sent."] as [string, string, string]
    : HEADINGS[screen];
  const stepColor = `var(--step-${screen})`;
  const canOpen = (n: number) => n >= 4 && n <= reached && n !== screen && !!quote;

  const errorAlert = error && (
    <Alert variant="destructive">
      <AlertCircle />
      <AlertTitle>That didn&apos;t go through</AlertTitle>
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  );

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header key={`${screen}-${title}`} className="flex flex-col gap-5">
        <div className="nf-enter flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          <span className="inline-flex items-center gap-2 tnum">
            <span className="size-1.5 rounded-full" style={{ background: stepColor }} />Step {screen} of 5
          </span>
          <span className="h-px w-6 bg-border" />
          <span>{STEPS[screen - 1]}</span>
        </div>
        <div className="nf-enter flex flex-col gap-3" style={{ "--i": 1 } as React.CSSProperties}>
          <h1 className="font-display text-[2rem] leading-[1.1] md:text-[2.5rem]">
            {title}{accent}
          </h1>
          <p className="max-w-xl text-[15px] leading-relaxed text-muted-foreground">{lead}</p>
        </div>
        <div className="nf-enter grid grid-cols-5 gap-1.5 lg:hidden" style={{ "--i": 2 } as React.CSSProperties} aria-hidden>
          {STEPS.map((s, i) => (
            <div key={s} className={cn("h-1 rounded-full", i + 1 < screen ? "bg-success" : i + 1 === screen ? "" : "bg-border")} style={i + 1 === screen ? { background: stepColor } : undefined} />
          ))}
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* ---------- 1. Check site ---------- */}
          {screen === 1 && (
            <Panel>
              {!otpSentTo ? (
                <form className="flex flex-col gap-6" onSubmit={(e) => { e.preventDefault(); sendOtp(); }}>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label="Tata Power consumer number" htmlFor="consumer">
                      <Input id="consumer" autoFocus value={consumerNo} onChange={(e) => setConsumerNo(e.target.value.toUpperCase())} placeholder="TPM-HT-100231" className="h-11 font-mono" autoComplete="off" />
                    </Field>
                    <Field label="Work email" htmlFor="email">
                      <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="energy@company.com" className="h-11" autoComplete="email" />
                    </Field>
                  </div>

                  <div className="flex flex-col gap-2">
                    <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">Or pick a demo site</div>
                    <div className="divide-y overflow-hidden rounded-xl border">
                      {DEMO_SITES.map(([no, label]) => {
                        const selected = consumerNo === no;
                        return (
                          <button key={no} type="button"
                            onClick={() => { setConsumerNo(no); if (!email) setEmail("energy@example.com"); setTimeout(() => sendRef.current?.focus(), 0); }}
                            className={cn("flex w-full items-center gap-4 px-4 py-3 text-left text-sm transition-colors duration-150 hover:bg-muted/60", selected && "bg-success-soft hover:bg-success-soft")}>
                            <span className={cn("flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors", selected && "border-success bg-success text-white")}>
                              {selected && <Check className="size-2.5" strokeWidth={3} />}
                            </span>
                            <span className="shrink-0 whitespace-nowrap font-mono">{no}</span>
                            <span className="ml-auto truncate text-right text-muted-foreground">{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {errorAlert}
                  <PanelActions>
                    <Button ref={sendRef} type="submit" size="lg" disabled={busy || !consumerNo.trim() || !email.trim()}>
                      {busy && <Loader2 className="animate-spin" />}Continue<ArrowRight />
                    </Button>
                  </PanelActions>
                </form>
              ) : (
                <form className="flex flex-col gap-6" onSubmit={(e) => { e.preventDefault(); checkOtp(); }}>
                  <div className="flex items-center justify-between gap-4 rounded-xl border bg-muted/40 px-4 py-3 text-sm">
                    <div className="min-w-0">
                      <div className="font-mono">{consumerNo}</div>
                      <div className="truncate text-muted-foreground">{email}</div>
                    </div>
                    <Button type="button" variant="ghost" size="sm" onClick={editSite}><Pencil />Change</Button>
                  </div>

                  {!site && (
                    <Field label={`Code sent to ${otpSentTo}`} htmlFor="otp" hint={<>Demo code <span className="font-mono text-foreground">123456</span>. It checks as soon as all six digits are in.</>}>
                      <Input id="otp" ref={otpRef} inputMode="numeric" autoComplete="one-time-code" value={otp} maxLength={6} placeholder="••••••"
                        onChange={(e) => {
                          const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                          setOtp(v);
                          if (v.length === 6) checkOtp(v);
                        }}
                        className="h-12 max-w-52 text-center font-mono text-lg tracking-[0.5em]" />
                    </Field>
                  )}

                  {site && !site.eligible && (
                    <Alert className="border-warn/40 bg-warn-soft">
                      <AlertCircle className="text-warn" />
                      <AlertTitle>{site.companyName} can&apos;t be quoted yet</AlertTitle>
                      <AlertDescription>{site.reason}</AlertDescription>
                    </Alert>
                  )}
                  {errorAlert}
                  <PanelActions>
                    {site && !site.eligible ? (
                      <Button type="button" size="lg" variant="outline" onClick={() => { editSite(); setConsumerNo(""); }}>Try another site</Button>
                    ) : (
                      <Button type="submit" size="lg" disabled={busy || otp.length !== 6}>{busy && <Loader2 className="animate-spin" />}Continue<ArrowRight /></Button>
                    )}
                  </PanelActions>
                </form>
              )}
            </Panel>
          )}

          {/* ---------- 2. Share data ---------- */}
          {screen === 2 && site && (
            <Panel>
              <div className="grid gap-4 sm:grid-cols-2">
                {["energy_passport", "meter_digest"].map((t, i) => (
                  <CredentialPass key={t} type={t} consumerNo={site.consumerNo} state={denied ? "withheld" : "requested"} index={i} />
                ))}
              </div>
              <dl className="divide-y rounded-xl border text-sm">
                <Term k="Requested by" v="Neufin Energy" />
                <Term k="Used for" v="An indicative savings quote, nothing else" />
                <Term k="Access ends" v="In 30 days, or when you revoke it" />
              </dl>
              {denied && (
                <Alert>
                  <Lock />
                  <AlertTitle>Nothing was shared</AlertTitle>
                  <AlertDescription>Neufin can&apos;t quote without these two credentials. You can start again whenever you like.</AlertDescription>
                </Alert>
              )}
              {errorAlert}
              <PanelActions>
                {denied ? (
                  <Button size="lg" variant="outline" onClick={onRestart}><RotateCcw />Start over</Button>
                ) : (
                  <>
                    <Button size="lg" variant="ghost" onClick={() => decide("deny")} disabled={busy}>Don&apos;t share</Button>
                    <Button size="lg" onClick={() => decide("allow")} disabled={busy}>{busy && <Loader2 className="animate-spin" />}Allow sharing</Button>
                  </>
                )}
              </PanelActions>
            </Panel>
          )}

          {/* ---------- 3. Verify (automatic) ---------- */}
          {screen === 3 && (
            <Panel>
              <CredentialFlow live={(busy || (checks.length > 0 && !allRevealed)) && !error} done={allRevealed && checks.every((c) => c.ok)} />
              <div className="divide-y rounded-xl border">
                {presented.map((t, i) => {
                  const c = i < revealed ? checks.find((x) => x.type === t) : undefined;
                  const meta = CRED[t] ?? { name: t, what: "" };
                  return (
                    <div key={t} className="flex items-center gap-4 px-4 py-3.5 text-sm">
                      <StatusDot state={!c ? (busy || checks.length > 0 ? "busy" : "idle") : c.ok ? "ok" : "bad"} />
                      <div className="min-w-0">
                        <div className="font-medium">{meta.name}</div>
                        <div className={cn("text-muted-foreground", c && !c.ok && "text-destructive")}>{c && !c.ok ? c.reason : meta.what}</div>
                      </div>
                      <span className={cn("ml-auto text-xs font-medium uppercase tracking-[0.1em]", !c ? "text-muted-foreground" : c.ok ? "text-success" : "text-destructive")}>
                        {!c ? (busy || checks.length > 0 ? "Checking" : "Shared") : c.ok ? "Verified" : "Failed"}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
                {CHECK_NAMES.map((x) => (
                  <span key={x} className={cn("inline-flex items-center gap-1.5 transition-colors", allRevealed && !error && "text-success")}>
                    <Check className="size-3" />{x}
                  </span>
                ))}
              </div>
              {errorAlert}
              <PanelActions>
                {error ? (
                  <Button size="lg" variant="outline" onClick={onRestart}><RotateCcw />Start over</Button>
                ) : (
                  <Button size="lg" onClick={verify} disabled={busy || checks.length > 0}>
                    {busy || checks.length > 0 ? <><Loader2 className="animate-spin" />Checking</> : <>See my quote<ArrowRight /></>}
                  </Button>
                )}
              </PanelActions>
            </Panel>
          )}

          {/* ---------- 4. Quote ---------- */}
          {screen === 4 && quote && (
            <>
              <SavingsBand quote={quote} />
              <Panel>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="text-base font-medium">Month by month</h2>
                    <p className="text-sm text-muted-foreground">{quote.assumptions.monthsProvided} verified billing cycles</p>
                  </div>
                  <ChartLegendInline />
                </div>
                <SavingsChart quote={quote} />
              </Panel>
              <Panel>
                <h2 className="text-base font-medium">How the number is built</h2>
                <dl className="divide-y text-sm">
                  <Ledger k="Annual consumption" v={`${units(quote.annualKvah)} kVAh`} note="sum of 12 verified months" />
                  <Ledger k="Tata Power rate" v={`₹${quote.assumptions.tataPowerRate.toFixed(2)} / kVAh`} note={quote.assumptions.tataPowerSource} />
                  <Ledger k="Neufin delivered rate" v={`₹${quote.assumptions.neufinRate.toFixed(2)} / kVAh`} note="illustrative, incl. assumed open-access costs" />
                  <Ledger k="Share Neufin supplies" v={`${Math.round(quote.assumptions.supplyShare * 100)}%`} note="the rest stays with Tata Power" />
                  <div className="flex items-baseline justify-between gap-4 pt-4">
                    <dt className="font-mono text-xs text-muted-foreground">
                      {Math.round(quote.assumptions.supplyShare * 100)}% × (₹{quote.assumptions.tataPowerRate.toFixed(2)} − ₹{quote.assumptions.neufinRate.toFixed(2)}) × {units(quote.annualKvah)}
                    </dt>
                    <dd className="font-display text-2xl text-success tnum">{inr(quote.savingsInr)}</dd>
                  </div>
                </dl>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Not included: {quote.assumptions.exclusions.join(", ")}. An indicative estimate from synthetic data, not a supplier-confirmed price or a full bill.
                </p>
              </Panel>
            </>
          )}

          {/* ---------- 5. Request ---------- */}
          {screen === 5 && txn && (
            <>
              <Ticket txn={txn} site={site} quote={quote} />
              {retryNote && <Alert className="border-info/30 bg-info-soft"><Info className="text-info" /><AlertDescription>{retryNote}</AlertDescription></Alert>}
              <div className="flex flex-wrap items-center justify-end gap-2">
                {txn.reference !== conflict?.reference && <Button variant="ghost" onClick={retry} disabled={busy}>Send again (test a retry)</Button>}
                <Button onClick={onRestart}><RotateCcw />Start a new quote</Button>
              </div>
              {quote && (
                <Panel>
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h2 className="text-base font-medium">The quote behind this request</h2>
                      <p className="text-sm text-muted-foreground">
                        <span className="font-medium text-success">{inr(quote.savingsInr)} a year ({quote.savingsPct}%)</span> across {quote.assumptions.monthsProvided} verified billing cycles
                      </p>
                    </div>
                    <ChartLegendInline />
                  </div>
                  <SavingsChart quote={quote} />
                  <div className="-mx-5 -mb-5 flex justify-end border-t bg-muted/40 px-5 py-3 md:-mx-7 md:-mb-7 md:px-7">
                    <Button variant="outline" onClick={() => { setScreen(4); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                      <BarChart3 />Full quote and calculation<ArrowRight />
                    </Button>
                  </div>
                </Panel>
              )}
            </>
          )}
        </div>

        {/* ---------- Right rail ---------- */}
        <aside className="flex flex-col gap-6 lg:sticky lg:top-20 lg:self-start">
          {screen === 4 && quote && (
            <div className="nf-enter flex flex-col gap-4 rounded-2xl border bg-card p-5">
              {txn && !conflict ? (
                <>
                  <div className="flex items-center gap-2 text-sm font-medium text-success"><Check className="size-4" />Plan requested</div>
                  <div className="font-mono text-lg">{txn.reference}</div>
                  <p className="text-sm text-muted-foreground">Supply from {monthLabel(ym(txn.supplyStart))}.</p>
                  <Button variant="outline" onClick={() => setScreen(5)}>View request<ArrowRight /></Button>
                </>
              ) : (
                <>
                  <div>
                    <h2 className="text-base font-medium">Go ahead with {quote.assumptions.planName}</h2>
                    <p className="text-sm text-muted-foreground">No commitment. Neufin calls you before anything is signed.</p>
                  </div>
                  <div className="grid gap-2">
                    <Label className="text-xs text-muted-foreground">Supply starts</Label>
                    <Select value={supplyStart} onValueChange={(v) => { if (v) { setSupplyStart(v as string); setConflict(null); } }}
                      items={months.map((m) => ({ value: m, label: monthLabel(m) }))}>
                      <SelectTrigger className="h-10! w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {months.map((m) => <SelectItem key={m} value={m}>{monthLabel(m)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  {conflict && (
                    <div className="flex flex-col gap-2 rounded-xl border border-warn/40 bg-warn-soft p-3 text-sm">
                      <div className="font-medium">Already requested for {monthLabel(ym(conflict.supplyStart))}</div>
                      <p className="text-muted-foreground">
                        This site has an open request <span className="font-mono text-foreground">{conflict.reference}</span> starting that month. Pick another month, or open the existing request.
                      </p>
                      <Button size="sm" variant="outline" className="self-start bg-background" onClick={viewConflict}>Open {conflict.reference}</Button>
                    </div>
                  )}
                  {errorAlert}
                  <Button size="lg" className="w-full" onClick={proceed} disabled={busy || !!conflict}>
                    {busy && <Loader2 className="animate-spin" />}Proceed with this plan<ArrowRight />
                  </Button>
                </>
              )}
            </div>
          )}

          <div className="rounded-2xl border bg-card">
            <div className="flex items-center justify-between border-b px-5 py-3.5">
              <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">Site</span>
              {site && (
                <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", site.eligible ? "bg-success-soft text-success" : "bg-warn-soft text-warn")}>
                  {site.eligible ? "Eligible" : "Not eligible"}
                </span>
              )}
            </div>
            <div className="p-5">
              {site ? (
                <div className="flex flex-col gap-4">
                  <div>
                    <div className="font-display text-2xl leading-tight">{site.companyName}</div>
                    <div className="mt-1 font-mono text-xs text-muted-foreground">{site.consumerNo}</div>
                  </div>
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    <Stat k="Tariff" v={site.tariffCategory} />
                    <Stat k="Contract demand" v={`${units(site.contractDemandKva)} kVA`} />
                  </dl>
                  {quote && <MeterStrip quote={quote} />}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">The site appears here once its consumer number is verified.</p>
              )}
            </div>
          </div>

          <nav aria-label="Progress">
            <ol className="relative flex flex-col gap-1 text-sm">
              <span className="absolute bottom-4 left-[17px] top-4 w-px bg-border" aria-hidden />
              {STEPS.map((s, i) => {
                const n = (i + 1) as Screen;
                const done = n < reached || (n === 5 && !!txn);
                const current = n === screen;
                const open = canOpen(n);
                return (
                  <li key={s}>
                    <button type="button" disabled={!open} onClick={() => open && setScreen(n)} aria-current={current ? "step" : undefined}
                      className={cn("relative flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors", open && "hover:bg-muted", current && "bg-muted")}>
                      <span className={cn("z-10 flex size-[18px] shrink-0 items-center justify-center rounded-full border bg-background text-[10px] tnum transition-colors",
                        done && !current && "border-success bg-success text-white",
                        current && "border-transparent text-white")}
                        style={current ? { background: `var(--step-${n})` } : undefined}>
                        {done && !current ? <Check className="size-2.5" strokeWidth={3} /> : n}
                      </span>
                      <span className={cn(n > reached && "text-muted-foreground", current && "font-medium")}>{s}</span>
                      {open && <span className="ml-auto text-xs text-muted-foreground">View</span>}
                      {!open && done && n < 4 && <Lock className="ml-auto size-3 text-muted-foreground/60" aria-label="Completed" />}
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
          {screen === 4 && reached === 5 && (
            <Button variant="ghost" className="justify-start" onClick={() => setScreen(5)}><ArrowLeft />Back to your request</Button>
          )}
        </aside>
      </div>
    </div>
  );
}

/* ---------- pieces ---------- */

function Panel({ children }: { children: React.ReactNode }) {
  return <section className="nf-enter flex flex-col gap-6 rounded-2xl border bg-card p-5 md:p-7" style={{ "--i": 2 } as React.CSSProperties}>{children}</section>;
}

function PanelActions({ children }: { children: React.ReactNode }) {
  return <div className="-mx-5 -mb-5 flex justify-end gap-2 border-t bg-muted/40 px-5 py-4 md:-mx-7 md:-mb-7 md:px-7">{children}</div>;
}

function Field({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={htmlFor} className="text-xs text-muted-foreground">{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Term({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="font-medium">{v}</dd>
    </div>
  );
}

function Ledger({ k, v, note }: { k: string; v: string; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt>
        <div>{k}</div>
        {note && <div className="text-xs text-muted-foreground">{note}</div>}
      </dt>
      <dd className="shrink-0 font-mono tnum">{v}</dd>
    </div>
  );
}

function Stat({ k, v, mono }: { k: string; v?: React.ReactNode; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{k}</dt>
      <dd className={cn("mt-0.5 font-medium", mono && "font-mono text-[13px]")}>{v}</dd>
    </div>
  );
}

function StatusDot({ state }: { state: "idle" | "busy" | "ok" | "bad" }) {
  if (state === "busy") return <Loader2 className="size-5 shrink-0 animate-spin text-muted-foreground" />;
  if (state === "idle") return <span className="size-5 shrink-0 rounded-full border-2 border-dashed border-border" />;
  return (
    <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full", state === "ok" ? "bg-success text-white" : "bg-destructive text-white")}>
      {state === "ok" ? <Check className="size-3" strokeWidth={3} /> : <XCircle className="size-3" />}
    </span>
  );
}

/** A verifiable credential, drawn as the pass it is in the wallet. */
function CredentialPass({ type, consumerNo, state, index }: { type: string; consumerNo: string; state: "requested" | "withheld"; index: number }) {
  const meta = CRED[type];
  return (
    <div className={cn(meta?.color ?? "bg-neutral-900", "nf-enter relative flex aspect-[1.6/1] flex-col justify-between overflow-hidden rounded-2xl p-5 text-white transition-opacity", state === "withheld" && "opacity-35 grayscale")}
      style={{ "--i": 2 + index } as React.CSSProperties}>
      <div className="flex items-start justify-between">
        <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-white/65">Tata Power · IES</span>
        <span className="grid h-6 w-8 grid-cols-3 gap-px overflow-hidden rounded-[5px] bg-white/25 p-px" aria-hidden>
          {Array.from({ length: 6 }).map((_, i) => <span key={i} className="rounded-[1px] bg-white/30" />)}
        </span>
      </div>
      <div>
        <div className="font-display text-[28px] leading-none">{meta?.name}</div>
        <div className="mt-1.5 text-xs text-white/65">{meta?.what}</div>
      </div>
      <div className="flex items-end justify-between">
        <span className="font-mono text-xs text-white/85">{consumerNo}</span>
        <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em]">
          {state === "withheld" ? "Not shared" : "Requested"}
        </span>
      </div>
    </div>
  );
}

/** Issuer → wallet → Neufin, with a dot travelling while the check is live. */
function CredentialFlow({ live, done }: { live: boolean; done: boolean }) {
  const nodes: [string, string, string][] = [
    ["Issuer", "Tata Power", "TP"],
    ["Holder", "Your IES wallet", "W"],
    ["Verifier", "Neufin", "N"],
  ];
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-muted/40 px-4 py-5 md:px-6">
      {nodes.map(([role, name, mark], i) => (
        <div key={role} className="contents">
          <div className="flex min-w-0 flex-col items-center gap-2 text-center">
            <span className={cn("flex size-10 items-center justify-center rounded-full border bg-background text-xs font-semibold transition-colors",
              i === 2 && (done ? "border-success bg-success text-white" : "border-foreground bg-foreground text-background"))}>
              {i === 2 && done ? <Check className="size-4" strokeWidth={3} /> : mark}
            </span>
            <div>
              <div className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{role}</div>
              <div className="text-xs font-medium sm:text-sm">{name}</div>
            </div>
          </div>
          {i < nodes.length - 1 && (
            <div className="nf-wire mb-9 flex-1" data-idle={live ? undefined : ""} data-done={done ? "" : undefined}
              style={{ ["--d" as string]: `${i * 0.5}s` }} />
          )}
        </div>
      ))}
    </div>
  );
}

/** The quote's one emphasised surface: the answer, set large. */
function SavingsBand({ quote }: { quote: Quote }) {
  const ratio = quote.neufinCostInr / quote.currentCostInr;
  return (
    <section className="nf-ink nf-enter overflow-hidden rounded-2xl p-6 md:p-8" style={{ "--i": 2 } as React.CSSProperties}>
      <div className="grid gap-8 md:grid-cols-[1.1fr_1fr] md:items-end">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.16em] ink-muted">Estimated savings, per year</div>
          <div className="mt-2 font-display text-6xl leading-none ink-accent tnum md:text-7xl">{inr(quote.savingsInr)}</div>
          <p className="mt-3 text-sm ink-muted">
            <span className="mr-2 rounded-full ink-chip px-2 py-0.5 font-medium ink-accent">−{quote.savingsPct}%</span>
            against staying with Tata Power alone, on {quote.assumptions.planName}.
          </p>
        </div>
        <div className="flex flex-col gap-4">
          <p className="text-xs ink-muted">Variable charges only (energy + wheeling), per year. Not a full electricity bill.</p>
          <CompareBar label="Tata Power today" value={inr(quote.currentCostInr)} pct={100} cls="ink-bar-base" />
          <CompareBar label={`With ${quote.assumptions.planName}`} value={inr(quote.neufinCostInr)} pct={ratio * 100} cls="ink-bar-accent" />
        </div>
      </div>
    </section>
  );
}

function CompareBar({ label, value, pct, cls }: { label: string; value: string; pct: number; cls: string }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between text-xs">
        <span className="ink-muted">{label}</span>
        <span className="font-mono ink-fg tnum">{value}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full ink-track">
        <div className={cn("h-full rounded-full", cls)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** The confirmation, as a ticket with a tear line. */
function Ticket({ txn, site, quote }: { txn: Txn; site: Site | null; quote: Quote | null }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(txn.reference); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch {}
  };
  return (
    <div className="nf-enter overflow-hidden rounded-2xl border bg-card" style={{ "--i": 2 } as React.CSSProperties}>
      <div className="flex flex-col gap-6 p-6 md:p-8">
        <div className="flex size-10 items-center justify-center rounded-full bg-success text-white"><Check className="size-5" strokeWidth={3} /></div>
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Your reference</div>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <span className="font-mono text-3xl font-medium tracking-wide md:text-4xl">{txn.reference}</span>
            <Button variant="outline" size="sm" onClick={copy}>{copied ? <><Check />Copied</> : <><Copy />Copy</>}</Button>
          </div>
        </div>
        <p className="max-w-md text-sm text-muted-foreground">A request to proceed, not a signed contract. Neufin&apos;s team will contact you; keep the reference handy.</p>
      </div>
      <div className="relative h-4" aria-hidden>
        <div className="absolute inset-x-6 top-1/2 border-t border-dashed" />
        <div className="absolute -left-2 top-0 size-4 rounded-full border bg-background" />
        <div className="absolute -right-2 top-0 size-4 rounded-full border bg-background" />
      </div>
      <dl className="grid gap-x-8 gap-y-5 p-6 text-sm sm:grid-cols-2 md:p-8">
        <Stat k="Site" v={site?.companyName} />
        <Stat k="Plan" v={quote?.assumptions.planName} />
        <Stat k="Supply period" v={`${ymd(txn.supplyStart)} → ${ymd(txn.supplyEnd)}`} mono />
        <Stat k="Expected annual use" v={`${units(txn.expectedAnnualKvah)} kVAh`} />
        {quote && <Stat k="Estimated annual savings" v={<span className="text-success">{inr(quote.savingsInr)} ({quote.savingsPct}%)</span>} />}
      </dl>
    </div>
  );
}

/** Twelve verified readings, as a strip of ticks. */
function MeterStrip({ quote }: { quote: Quote }) {
  const max = Math.max(...quote.monthly.map((m) => m.kvah));
  return (
    <div className="border-t pt-4">
      <div className="mb-2 flex items-baseline justify-between text-xs">
        <span className="text-muted-foreground">Verified kVAh</span>
        <span className="font-mono tnum">{units(quote.annualKvah)}</span>
      </div>
      <div className="flex h-10 items-end gap-[3px]">
        {quote.monthly.map((m) => (
          <div key={m.month} title={`${monthLabel(m.month)}: ${units(m.kvah)} kVAh`} className="flex-1 rounded-[2px] bg-info/80" style={{ height: `${(m.kvah / max) * 100}%` }} />
        ))}
      </div>
    </div>
  );
}
