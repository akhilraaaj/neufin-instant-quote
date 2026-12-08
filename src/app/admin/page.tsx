"use client";
// Neufin-only page. Every number is read live from the database via /api/admin/metrics.
import { useEffect, useState } from "react";
import { Info, RefreshCw } from "lucide-react";
import { inr, units } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AdminDetailSheet, type DetailTarget } from "@/components/admin-detail-sheet";
import { ChevronRight } from "lucide-react";

type Metrics = {
  sites: number;
  consents: { active: number; denied: number; revoked: number };
  quotes: number;
  transactions: number;
  conversionPct: number;
  expectedAnnualKvah: number;
  recentTransactions: { reference: string; company_name: string; consumer_no: string; supply_start: string; expected_annual_kvah: string; created_at: string }[];
  recentConsents: { id: number; company_name: string; consumer_no: string; shown_status: string; granted_at: string; expires_at: string; request_reference: string | null; quoteSavingsInr: number | null; quoteSavingsPct: number | null }[];
};

const STATUS_STYLE: Record<string, string> = {
  active: "border-transparent bg-success-soft text-success",
  denied: "border-transparent bg-destructive/10 text-destructive",
  revoked: "text-muted-foreground",
  expired: "text-muted-foreground border-dashed",
};

export default function Admin() {
  const [m, setM] = useState<Metrics | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [target, setTarget] = useState<DetailTarget>(null);

  const load = async () => {
    setLoading(true);
    try { setM(await (await fetch("/api/admin/metrics", { cache: "no-store" })).json()); } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  async function revoke(id: number) {
    const res = await fetch(`/api/admin/consents/${id}/revoke`, { method: "POST" });
    setMsg(res.ok ? `Consent ${id} revoked. New credential checks and quotes for it will be refused.` : "Couldn't revoke that consent.");
    await load();
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-3">
          <div className="nf-enter flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-success" />Live from the database</span>
          </div>
          <h1 className="nf-enter font-display text-[2rem] leading-[1.1] md:text-[2.5rem]" style={{ "--i": 1 } as React.CSSProperties}>Energy transactions</h1>
        </div>
        <Button variant="outline" onClick={load} disabled={loading} className="nf-enter" style={{ "--i": 2 } as React.CSSProperties}>
          <RefreshCw className={cn(loading && "animate-spin")} />Refresh
        </Button>
      </header>

      {!m ? (
        <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
          {/* The headline number */}
          <section className="nf-ink nf-enter flex flex-col justify-between gap-10 rounded-2xl p-6 md:p-8" style={{ "--i": 3 } as React.CSSProperties}>
            <div>
              <div className="text-[11px] font-medium uppercase tracking-[0.16em] ink-muted">Customer-confirmed requests</div>
              <div className="mt-2 font-display text-8xl leading-none tnum">{m.transactions}</div>
              <p className="mt-3 max-w-sm text-sm ink-muted">
                One request is one site asking to proceed with a Neufin plan for one supply period.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-6 border-t ink-line pt-5">
              <div>
                <div className="text-xs ink-muted">Expected annual volume</div>
                <div className="mt-1 font-mono text-lg tnum">{units(m.expectedAnnualKvah)} <span className="ink-muted">kVAh</span></div>
              </div>
              <div>
                <div className="text-xs ink-muted">Quote → request</div>
                <div className="mt-1 font-mono text-lg ink-accent tnum">{m.conversionPct}%</div>
              </div>
            </div>
          </section>

          {/* Funnel + consent mix */}
          <section className="nf-enter flex flex-col gap-7 rounded-2xl border bg-card p-6 md:p-7" style={{ "--i": 4 } as React.CSSProperties}>
            <div>
              <h2 className="text-base font-medium">From lookup to request</h2>
              <p className="text-sm text-muted-foreground">Counts across every session so far</p>
            </div>
            <div className="flex flex-col gap-4">
              <FunnelRow label="Unique sites looked up" value={m.sites} of={Math.max(m.sites, m.quotes, m.transactions)} />
              <FunnelRow label="Quotes shown" value={m.quotes} of={Math.max(m.sites, m.quotes, m.transactions)} />
              <FunnelRow label="Requests" value={m.transactions} of={Math.max(m.sites, m.quotes, m.transactions)} strong />
            </div>
            <ConsentMix c={m.consents} />
          </section>
        </div>
      )}

      {msg && <Alert><Info /><AlertDescription>{msg}</AlertDescription></Alert>}

      <TableCard title="Procurement requests" sub="Newest first · open one for its quote, consent and credentials" count={m?.recentTransactions.length}>
        {!m ? <Skeleton className="m-5 h-32" /> : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <Th>Reference</Th><Th>Site</Th><Th>Supply start</Th><Th className="text-right">kVAh / yr</Th><Th className="text-right">Created</Th>
              </TableRow>
            </TableHeader>
            <TableBody>
              {m.recentTransactions.map((t) => (
                <TableRow key={t.reference} {...rowProps(() => setTarget({ reference: t.reference }), `Open request ${t.reference}`)}>
                  <TableCell className="pl-5 font-mono text-[13px] font-medium">{t.reference}</TableCell>
                  <TableCell>
                    <div className="font-medium">{t.company_name}</div>
                    <div className="font-mono text-xs text-muted-foreground">{t.consumer_no}</div>
                  </TableCell>
                  <TableCell className="font-mono text-[13px]">{String(t.supply_start).slice(0, 10)}</TableCell>
                  <TableCell className="text-right font-mono text-[13px] tnum">{units(Number(t.expected_annual_kvah))}</TableCell>
                  <TableCell className="pr-5 text-right text-muted-foreground">
                    <span className="inline-flex items-center gap-2">
                      {new Date(t.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                      <ChevronRight className="size-4 text-muted-foreground/50 transition-transform group-hover/row:translate-x-0.5 group-hover/row:text-foreground" />
                    </span>
                  </TableCell>
                </TableRow>
              ))}
              {m.recentTransactions.length === 0 && <Empty cols={5}>No requests yet. They appear here the moment a customer proceeds.</Empty>}
            </TableBody>
          </Table>
        )}
      </TableCard>

      <TableCard title="Consents" sub="What each permission led to · revoking stops new checks and quotes" count={m?.recentConsents.length}>
        {!m ? <Skeleton className="m-5 h-32" /> : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <Th>Site</Th><Th>Status</Th><Th>Outcome</Th><Th>Expires</Th><Th className="text-right"><span className="sr-only">Action</span></Th>
              </TableRow>
            </TableHeader>
            <TableBody>
              {m.recentConsents.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="pl-5">
                    <div className="font-medium">{c.company_name}</div>
                    <div className="font-mono text-xs text-muted-foreground">#{c.id} · {c.consumer_no}</div>
                  </TableCell>
                  <TableCell>
                    <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize", STATUS_STYLE[c.shown_status] ?? "text-muted-foreground")}>{c.shown_status}</span>
                  </TableCell>
                  <TableCell>
                    {c.request_reference ? (
                      <button type="button" onClick={() => setTarget({ reference: c.request_reference! })}
                        className="group/chip inline-flex items-center gap-1 rounded-full border bg-background px-2.5 py-1 font-mono text-xs font-medium transition-colors hover:border-foreground/40 hover:bg-muted">
                        {c.request_reference}
                        <ChevronRight className="size-3.5 text-muted-foreground transition-transform group-hover/chip:translate-x-0.5 group-hover/chip:text-foreground" />
                      </button>
                    ) : c.quoteSavingsInr != null ? (
                      <span className="text-sm">
                        Quoted <span className="font-medium text-success">{inr(c.quoteSavingsInr)}</span>
                        <span className="text-muted-foreground"> · no request yet</span>
                      </span>
                    ) : (
                      <span className="text-sm text-muted-foreground">{c.shown_status === "denied" ? "Nothing shared" : "No quote"}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{new Date(c.expires_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}</TableCell>
                  <TableCell className="pr-5 text-right">
                    {c.shown_status === "active" && <Button variant="outline" size="sm" onClick={() => revoke(c.id)}>Revoke</Button>}
                  </TableCell>
                </TableRow>
              ))}
              {m.recentConsents.length === 0 && <Empty cols={5}>No consents yet.</Empty>}
            </TableBody>
          </Table>
        )}
      </TableCard>

      <AdminDetailSheet target={target} onClose={() => setTarget(null)} onRevoke={revoke} />
    </div>
  );
}

// A table row that opens the detail panel: clickable, and reachable by keyboard.
function rowProps(open: () => void, label: string) {
  return {
    role: "button",
    tabIndex: 0,
    "aria-label": label,
    onClick: open,
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } },
    className: "group/row cursor-pointer outline-none focus-visible:bg-muted/60",
  };
}

function FunnelRow({ label, value, of, strong }: { label: string; value: number; of: number; strong?: boolean }) {
  const pct = of ? (value / of) * 100 : 0;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between text-sm">
        <span className={cn(!strong && "text-muted-foreground")}>{label}</span>
        <span className="font-mono tnum">{value}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full transition-[width] duration-700", strong ? "bg-success" : "bg-foreground/25")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function ConsentMix({ c }: { c: Metrics["consents"] }) {
  const total = c.active + c.denied + c.revoked;
  const parts = [
    { k: "Active", v: c.active, cls: "bg-success" },
    { k: "Revoked", v: c.revoked, cls: "bg-foreground/35" },
    { k: "Denied", v: c.denied, cls: "bg-destructive/70" },
  ];
  return (
    <div className="border-t pt-5">
      <div className="mb-2 flex items-baseline justify-between text-sm">
        <span className="font-medium">Consents</span>
        <span className="font-mono text-xs text-muted-foreground tnum">{total} total</span>
      </div>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted">
        {total > 0 && parts.filter((p) => p.v > 0).map((p) => <div key={p.k} className={p.cls} style={{ width: `${(p.v / total) * 100}%` }} />)}
      </div>
      <div className="mt-3 flex gap-5 text-xs text-muted-foreground">
        {parts.map((p) => (
          <span key={p.k} className="inline-flex items-center gap-1.5"><i className={cn("size-2 rounded-[2px]", p.cls)} />{p.k} <span className="font-mono text-foreground tnum">{p.v}</span></span>
        ))}
      </div>
    </div>
  );
}

function TableCard({ title, sub, count, children }: { title: string; sub: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border bg-card">
      <div className="flex items-end justify-between gap-4 border-b px-5 py-4">
        <div>
          <h2 className="text-base font-medium">{title}</h2>
          <p className="text-sm text-muted-foreground">{sub}</p>
        </div>
        {count !== undefined && <span className="font-mono text-xs text-muted-foreground tnum">{count} shown</span>}
      </div>
      {children}
    </section>
  );
}

function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <TableHead className={cn("h-10 bg-muted/40 text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground first:pl-5 last:pr-5", className)}>{children}</TableHead>;
}

function Empty({ cols, children }: { cols: number; children: React.ReactNode }) {
  return <TableRow className="hover:bg-transparent"><TableCell colSpan={cols} className="h-28 text-center text-muted-foreground">{children}</TableCell></TableRow>;
}
