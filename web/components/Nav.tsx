"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { HealthResponse } from "@/lib/types";
import { ThemeToggle } from "@/components/ThemeToggle";

const LINKS = [
  { href: "/", label: "Memories" },
  { href: "/timeline", label: "Timeline" },
  { href: "/graph", label: "Graph" },
  { href: "/diff", label: "Diff" },
];

export function Nav() {
  const pathname = usePathname();
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    api.getHealth().then(setHealth).catch(() => setHealth(null));
  }, []);

  return (
    <header className="sticky top-0 z-40 px-4 sm:px-6 pt-4">
      <div className="max-w-6xl mx-auto glass rounded-[24px] px-4 sm:px-5 py-2.5 flex items-center gap-3">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight shrink-0">
          <span
            className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold"
            style={{ backgroundColor: "var(--color-accent)", color: "var(--color-accent-ink)" }}
          >
            m
          </span>
          memblame
        </Link>

        <nav className="hidden sm:flex items-center gap-1 ml-2">
          {LINKS.map((link) => {
            const active = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className="spring rounded-full px-3 py-1.5 text-sm font-medium"
                style={
                  active
                    ? { backgroundColor: "var(--color-glass-border)", color: "var(--color-ink)" }
                    : { color: "var(--color-ink-secondary)" }
                }
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex-1" />

        {health && (
          <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-ink-muted font-mono">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: "var(--color-status-good)" }}
              aria-hidden="true"
            />
            {health.memory_count} memories · {health.unresolved_count} unresolved
          </span>
        )}

        <ThemeToggle />
      </div>

      <nav className="sm:hidden max-w-6xl mx-auto mt-2 glass rounded-[20px] px-2 py-1.5 flex items-center gap-1 overflow-x-auto">
        {LINKS.map((link) => {
          const active = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              className="spring rounded-full px-3 py-1.5 text-sm font-medium whitespace-nowrap"
              style={
                active
                  ? { backgroundColor: "var(--color-glass-border)", color: "var(--color-ink)" }
                  : { color: "var(--color-ink-secondary)" }
              }
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
