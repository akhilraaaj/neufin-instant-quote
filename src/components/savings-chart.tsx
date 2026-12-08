"use client";
// Month-by-month cost: Tata Power alone against the Neufin plan. Shared by the
// customer quote screen and the admin detail panel.
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { inr, monthLabel } from "@/lib/format";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

type Monthly = { month: string; kvah: number; currentInr: number; neufinInr: number };

const chartConfig = {
  currentInr: { label: "Tata Power only", color: "var(--chart-2)" },
  neufinInr: { label: "With Neufin", color: "var(--chart-1)" },
} satisfies ChartConfig;

export function ChartLegendInline() {
  return (
    <div className="flex items-center gap-4 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1.5"><i className="size-2 rounded-[2px] bg-chart-2" />Tata Power only</span>
      <span className="inline-flex items-center gap-1.5"><i className="size-2 rounded-[2px] bg-chart-1" />With Neufin</span>
    </div>
  );
}

export function SavingsChart({ quote, className = "h-64 w-full" }: { quote: { monthly: Monthly[] }; className?: string }) {
  const data = quote.monthly.map((m) => ({ ...m, label: monthLabel(m.month) }));
  return (
    <ChartContainer config={chartConfig} className={className}>
      <BarChart data={data} margin={{ left: 0, right: 0 }} barGap={2}>
        <CartesianGrid vertical={false} strokeDasharray="2 4" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={10} />
        <YAxis tickLine={false} axisLine={false} width={52} tickFormatter={(v) => `₹${(v / 100000).toFixed(0)}L`} />
        <ChartTooltip cursor={{ fill: "var(--muted)" }} content={<ChartTooltipContent formatter={(v, name) => (
          <div className="flex w-full justify-between gap-4">
            <span className="text-muted-foreground">{chartConfig[name as keyof typeof chartConfig]?.label}</span>
            <span className="font-mono font-medium tabular-nums">{inr(Number(v))}</span>
          </div>
        )} />} />
        <Bar dataKey="currentInr" fill="var(--color-currentInr)" radius={[3, 3, 0, 0]} />
        <Bar dataKey="neufinInr" fill="var(--color-neufinInr)" radius={[3, 3, 0, 0]} />
      </BarChart>
    </ChartContainer>
  );
}
