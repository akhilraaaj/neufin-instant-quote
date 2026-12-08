"use client";

import { usePathname } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

const TITLES: Record<string, [string, string]> = {
  "/": ["Customer", "Instant quote"],
  "/admin": ["Neufin team", "Transactions"],
};

export function SiteHeader() {
  const pathname = usePathname();
  const [section, page] = TITLES[pathname] ?? ["Neufin", ""];

  // Swap the theme in one frame. Element transitions are paused for the swap so
  // buttons, borders and cards don't fade from one theme to the other at
  // different speeds (that staggered fade was the glitch). Forcing a style
  // read applies the new colours before transitions come back.
  const toggleTheme = () => {
    const root = document.documentElement;
    root.classList.add("theme-switching");
    const dark = root.classList.toggle("dark");
    root.style.colorScheme = dark ? "dark" : "light";
    try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch {}
    void window.getComputedStyle(root).opacity;
    setTimeout(() => root.classList.remove("theme-switching"), 0);
  };

  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-3 rounded-t-xl border-b bg-background/85 px-4 backdrop-blur md:px-6">
      <SidebarTrigger className="-ml-1.5" />
      <Separator orientation="vertical" className="h-4 data-vertical:self-center" />
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm">
        <span className="hidden text-muted-foreground md:inline">{section}</span>
        <span className="hidden text-muted-foreground/50 md:inline">/</span>
        <span className="font-medium">{page}</span>
      </nav>
      <div className="ml-auto flex items-center gap-1">
        <span className="mr-2 hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground sm:inline-flex">
          <span className="size-1.5 rounded-full bg-warn" />Synthetic data
        </span>
        <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme">
          <Sun className="hidden dark:block" />
          <Moon className="dark:hidden" />
        </Button>
      </div>
    </header>
  );
}
