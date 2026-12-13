"use client";

import { LogOut } from "lucide-react";
import { AppSwitcher } from "@/components/app-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { signOutAction } from "@/app/actions/auth";
import type { User } from "@supabase/supabase-js";

interface TopNavbarClientProps {
  user: User | null;
  siteTitle: string;
}

export function TopNavbarClient({ user, siteTitle }: TopNavbarClientProps) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/90 px-5 py-3 backdrop-blur sm:px-8">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 text-sm font-bold text-white shadow">
            LR
          </div>
          <span className="truncate text-xs font-semibold uppercase tracking-[0.18em] text-foreground sm:text-sm">
            {siteTitle}
          </span>
        </div>

        <nav aria-label="Account controls" className="flex shrink-0 items-center gap-2 sm:gap-3">
          <ThemeToggle />
          <AppSwitcher />
          {user ? (
            <form action={signOutAction}>
              <button
                type="submit"
                className="inline-flex min-h-9 items-center justify-center rounded-lg border border-border/80 bg-secondary px-3 py-1.5 text-xs font-semibold text-secondary-foreground shadow transition hover:bg-secondary/80"
                title="Sign out"
              >
                <LogOut className="mr-2 size-4" />
                <span>Sign out</span>
              </button>
            </form>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
