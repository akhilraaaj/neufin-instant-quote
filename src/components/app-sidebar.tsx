"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calculator, LayoutDashboard } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";

const NAV = [
  { group: "Customer", items: [{ title: "Instant quote", href: "/", icon: Calculator, accent: "var(--step-1)" }] },
  { group: "Neufin team", items: [{ title: "Transactions", href: "/admin", icon: LayoutDashboard, accent: "var(--step-admin)" }] },
];

export function AppSidebar() {
  const pathname = usePathname();
  const { state } = useSidebar();

  return (
    <Sidebar variant="inset" collapsible="icon">
      {/* Same height as the top bar so the logo and the breadcrumb share one centre line. */}
      <SidebarHeader className="h-[57px] justify-center py-0">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton render={<Link href="/" />} className="h-10 gap-1.5 hover:bg-transparent active:bg-transparent">
              <NeufinMark />
              <span className="truncate text-[17px] font-semibold tracking-[-0.03em]">neufin</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="pt-2">
        {NAV.map((section) => (
          <SidebarGroup key={section.group}>
            <SidebarGroupLabel className="text-[11px] uppercase tracking-[0.12em]">{section.group}</SidebarGroupLabel>
            <SidebarMenu>
              {section.items.map((item) => {
                const active = pathname === item.href;
                return (
                  <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    tooltip={item.title}
                    isActive={active}
                    render={<Link href={item.href} />}
                    className="h-9 transition-colors data-active:border data-active:border-sidebar-border data-active:bg-sidebar-accent data-active:font-medium data-active:shadow-[0_1px_2px_rgb(0_0_0/0.04)]"
                  >
                    <item.icon style={active ? { color: item.accent } : undefined} />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        {state === "expanded" ? (
          <div className="rounded-xl border border-sidebar-border bg-sidebar-accent p-3 text-xs">
            <div className="flex items-center gap-2 font-medium text-foreground">
              <span className="size-1.5 rounded-full bg-warn" />
              Sandbox
            </div>
            <p className="mt-1 leading-relaxed text-muted-foreground">
              IES wallet and issuer are mocked. Every site and bill is synthetic.
            </p>
          </div>
        ) : (
          <div className="mx-auto size-1.5 rounded-full bg-warn" title="Sandbox" />
        )}
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

/** The mark: a lowercase "n" cut out of a solid square. 20px, centred on the nav icon column (-ml-0.5) so "neufin" lines up with the nav labels. */
function NeufinMark() {
  return (
    <svg viewBox="0 0 24 24" className="-ml-0.5 size-5! shrink-0 text-foreground" aria-hidden>
      <defs>
        <mask id="neufin-n">
          <rect width="24" height="24" fill="white" />
          <path d="M8 19V12a4 4 0 0 1 8 0v7" fill="none" stroke="black" strokeWidth="3" strokeLinecap="square" />
        </mask>
      </defs>
      <rect width="24" height="24" rx="6" fill="currentColor" mask="url(#neufin-n)" />
    </svg>
  );
}
