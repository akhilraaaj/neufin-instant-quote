"use client";
// Side panel on the admin page: open a procurement request and see the whole
// chain behind it: the request, its quote (with the chart), the consent, the
// credentials and the site. Requests are the only records that open a panel;
// the consents table links to a request's panel when there is one.
import { useEffect, useState } from "react";
import { AlertCircle, Check, Circle, XCircle } from "lucide-react";
import type { ConsentDetail } from "@/lib/admin-detail";
import { inr, units } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ChartLegendInline, SavingsChart } from "@/components/savings-chart";

export type DetailTarget = { reference: string } | null;

const CRED_NAMES: Record<string, string> = { energy_passport: "Energy Passport", meter_digest: "Meter Digest" };
const STATUS_STYLE: Record<string, string> = {
  active: "bg-success-soft text-success",
  requested: "bg-success-soft text-success",
  denied: "bg-destructive/10 text-destructive",
  revoked: "bg-muted text-muted-foreground",
  expired: "bg-muted text-muted-foreground",
  cancelled: "bg-muted text-muted-foreground",
};

const day = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-IN", { dateStyle: "medium" }) : "–");
const dayTime = (d?: string | null) => (d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "–");

export function AdminDetailSheet({ target, onClose, onRevoke }: { target: DetailTarget; onClose: () => void; onRevoke: (id: number) => Promise<void> }) {
  const [detail, setDetail] = useState<ConsentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);

  const url = target ? `/api/admin/transactions/${encodeURIComponent(target.reference)}` : null;

  const load = async (u: string) => {
    setError(null);
    const res = await fetch(u, { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) { setDetail(null); setError(data.error ?? "Couldn't load this record"); return; }
    setDetail(data);
  };

  useEffect(() => {
    setDetail(null);
    if (url) load(url);
  }, [url]);

  const revoke = async () => {
    if (!detail || !url) return;
    setRevoking(true);
    try { await onRevoke(detail.consent.id); await load(url); } finally { setRevoking(false); }
  };

  return (
    <Sheet open={!!target} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent className="w-full gap-0 overflow-y-auto p-0 data-[side=right]:sm:max-w-xl">
        <SheetHeader className="gap-2 border-b p-6 pr-12">
          <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Procurement request</div>
          <SheetTitle className="font-mono text-xl font-medium leading-tight">{target?.reference}</SheetTitle>
          <SheetDescription render={<div />} className="flex flex-wrap items-center gap-2">
            {detail ? (
              <>
                <span>{detail.site.companyName}</span>
                <span className="font-mono text-xs">{detail.site.consumerNo}</span>
                {detail.transaction && <Pill status={detail.transaction.status} label={detail.transaction.status === "requested" ? "Request open" : detail.transaction.status} />}
                <Pill status={detail.consent.status} label={`Consent ${detail.consent.status}`} />
              </>
            ) : <Skeleton className="h-4 w-48" />}
          </SheetDescription>
        </SheetHeader>

        {error && (
          <div className="m-6 flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            <AlertCircle className="size-4" />{error}
          </div>
        )}

        {!detail && !error && (
          <div className="flex flex-col gap-4 p-6">
            <Skeleton className="h-28 rounded-xl" /><Skeleton className="h-52 rounded-xl" /><Skeleton className="h-32 rounded-xl" />
          </div>
        )}

        {detail && (
          <div className="flex flex-col">
            {/* Request */}
            {detail.transaction && (
              <Section title="Request" aside={dayTime(detail.transaction.createdAt)}>
                <Rows rows={[
                  ["Reference", <span key="r" className="font-mono">{detail.transaction.reference}</span>],
                  ["Supply period", <span key="p" className="font-mono text-[13px]">{day(detail.transaction.supplyStart)} → {day(detail.transaction.supplyEnd)}</span>],
                  ["Expected annual use", `${units(detail.transaction.expectedAnnualKvah)} kVAh`],
                  ["Plan", detail.quote?.assumptions.planName ?? detail.transaction.planId],
                ]} />
              </Section>
            )}

            {/* Quote */}
            {detail.quote ? (
              <Section title="Quote" aside={dayTime(detail.quote.createdAt)}>
                <div className="nf-ink rounded-xl p-5">
                  <div className="text-[10px] font-medium uppercase tracking-[0.16em] ink-muted">Estimated savings, per year</div>
                  <div className="mt-1 flex items-baseline gap-3">
                    <span className="font-display text-5xl leading-none ink-accent tnum">{inr(detail.quote.savingsInr)}</span>
                    <span className="rounded-full ink-chip px-2 py-0.5 text-xs font-medium ink-accent">−{detail.quote.savingsPct}%</span>
                  </div>
                  <div className="mt-3 text-[11px] ink-muted">Variable charges only (energy + wheeling). Not a full bill.</div>
                  <div className="mt-3 grid grid-cols-2 gap-4 border-t ink-line pt-3 text-xs">
                    <div><div className="ink-muted">Tata Power today</div><div className="mt-0.5 font-mono text-sm tnum">{inr(detail.quote.currentCostInr)}</div></div>
                    <div><div className="ink-muted">With {detail.quote.assumptions.planName}</div><div className="mt-0.5 font-mono text-sm tnum">{inr(detail.quote.neufinCostInr)}</div></div>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">{detail.quote.assumptions.monthsProvided} verified billing cycles</span>
                  <ChartLegendInline />
                </div>
                <SavingsChart quote={detail.quote} className="h-48 w-full" />
                <Rows rows={[
                  ["Annual consumption", `${units(detail.quote.annualKvah)} kVAh${(detail.quote.assumptions as { annualised?: boolean }).annualised ? " (annualised, made before the 12-month rule)" : ""}`],
                  ["Tata Power rate", `₹${detail.quote.assumptions.tataPowerRate.toFixed(2)} / kVAh`],
                  ["Neufin delivered rate", `₹${detail.quote.assumptions.neufinRate.toFixed(2)} / kVAh`],
                  ["Share Neufin supplies", `${Math.round(detail.quote.assumptions.supplyShare * 100)}%`],
                ]} />
              </Section>
            ) : (
              <Section title="Quote">
                <p className="text-sm text-muted-foreground">No quote on file for this request.</p>
              </Section>
            )}

            {/* Consent */}
            <Section title="Consent" aside={`#${detail.consent.id}`}>
              <Rows rows={[
                ["Status", <Pill key="s" status={detail.consent.status} label={detail.consent.status} />],
                ["Purpose", detail.consent.purpose],
                ["Data shared", detail.consent.scope.map((s) => CRED_NAMES[s] ?? s).join(", ")],
                ["Granted", dayTime(detail.consent.grantedAt)],
                [detail.consent.revokedAt ? "Revoked" : "Expires", dayTime(detail.consent.revokedAt ?? detail.consent.expiresAt)],
              ]} />
              {detail.consent.status === "active" && (
                <div className="flex items-center justify-between gap-4 rounded-xl border p-3">
                  <p className="text-xs text-muted-foreground">Revoking stops any new credential check or quote for this site. This request stays on file.</p>
                  <Button variant="outline" size="sm" onClick={revoke} disabled={revoking}>Revoke</Button>
                </div>
              )}
            </Section>

            {/* Credentials */}
            <Section title="Credentials presented">
              {detail.credentials.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing was presented.</p>
              ) : (
                <div className="divide-y rounded-xl border">
                  {detail.credentials.map((c) => (
                    <div key={c.type} className="flex items-center gap-3 px-4 py-3 text-sm">
                      {c.verifiedAt ? <span className="flex size-5 items-center justify-center rounded-full bg-success text-white"><Check className="size-3" strokeWidth={3} /></span>
                        : c.verifyError ? <XCircle className="size-5 text-destructive" />
                        : <Circle className="size-5 text-muted-foreground" />}
                      <div className="min-w-0">
                        <div className="font-medium">{CRED_NAMES[c.type] ?? c.type}</div>
                        <div className={cn("text-xs text-muted-foreground", c.verifyError && "text-destructive")}>
                          {c.verifyError ?? (c.verifiedAt ? `Verified ${dayTime(c.verifiedAt)}` : `Presented ${dayTime(c.presentedAt)}, not checked`)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Section>

            {/* Site */}
            <Section title="Site" last>
              <Rows rows={[
                ["Company", detail.site.companyName],
                ["Utility", detail.site.discom],
                ["Tariff", detail.site.tariffCategory],
                ["Contract demand", `${units(detail.site.contractDemandKva)} kVA`],
                ["Contact", detail.site.email],
              ]} />
            </Section>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Section({ title, aside, last, children }: { title: string; aside?: string; last?: boolean; children: React.ReactNode }) {
  return (
    <section className={cn("flex flex-col gap-4 p-6", !last && "border-b")}>
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{title}</h3>
        {aside && <span className="font-mono text-xs text-muted-foreground">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Rows({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="divide-y text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-6 py-2.5 first:pt-0 last:pb-0">
          <dt className="shrink-0 text-muted-foreground">{k}</dt>
          <dd className="text-right">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Pill({ status, label }: { status: string; label: string }) {
  return <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium capitalize", STATUS_STYLE[status] ?? "bg-muted text-muted-foreground")}>{label}</span>;
}
