"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import type { MemType } from "@/lib/types";
import { useAsync } from "@/lib/useAsync";
import { formatDate } from "@/lib/format";
import { MemTypeBadge, ProvenanceBadge } from "@/components/Badge";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/StateViews";

const TYPE_FILTERS: { value: MemType | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "user", label: "User" },
  { value: "feedback", label: "Feedback" },
  { value: "project", label: "Project" },
  { value: "reference", label: "Reference" },
];

export default function MemoriesPage() {
  const [query, setQuery] = useState("");
  const [type, setType] = useState<MemType | "all">("all");

  const state = useAsync(
    () => api.listMemories({ query: query || undefined, type: type === "all" ? undefined : type }),
    [query, type],
    (data) => data.items.length === 0,
  );

  const heading = useMemo(() => {
    if (state.status !== "ready") return null;
    return `${state.data.total} ${state.data.total === 1 ? "memory" : "memories"}`;
  }, [state]);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Memories</h1>
        <p className="text-sm text-ink-secondary mt-1">
          Every memory the agent has written, with its provenance and version history.
        </p>
      </div>

      <div className="glass rounded-[24px] p-3 sm:p-4 flex flex-col sm:flex-row gap-3 sm:items-center">
        <div className="relative flex-1">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
            <path d="M21 21l-4.35-4.35" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search memories by name or description…"
            className="w-full rounded-full pl-10 pr-4 py-2 text-sm bg-transparent outline-none placeholder:text-ink-muted"
            style={{ border: "1px solid var(--color-glass-border)" }}
            aria-label="Search memories"
          />
        </div>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by memory type">
          {TYPE_FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => setType(f.value)}
              role="tab"
              aria-selected={type === f.value}
              className="spring rounded-full px-3 py-1.5 text-xs font-medium"
              style={
                type === f.value
                  ? { backgroundColor: "var(--color-accent)", color: "var(--color-accent-ink)" }
                  : { backgroundColor: "var(--color-glass-border)", color: "var(--color-ink-secondary)" }
              }
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {heading && <p className="text-xs text-ink-muted -mb-1">{heading}</p>}

      {state.status === "loading" && <LoadingSkeleton rows={6} />}

      {state.status === "error" && <ErrorState message={state.error} />}

      {state.status === "empty" && (
        <EmptyState
          title="No memories match that search"
          hint={query || type !== "all" ? "Try a different query or clear the type filter." : "Nothing has been ingested yet."}
        />
      )}

      {state.status === "ready" && (
        <div className="flex flex-col gap-2.5">
          {state.data.items.map((m) => (
            <Link
              key={m.slug}
              href={`/memories/${m.slug}`}
              className="spring glass rounded-[22px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3 hover:scale-[1.005] hover:shadow-lg"
            >
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <h2 className="font-medium truncate">{m.name}</h2>
                  <MemTypeBadge type={m.mem_type} />
                  <ProvenanceBadge status={m.provenance_status} />
                </div>
                <p className="text-sm text-ink-secondary line-clamp-2">{m.description}</p>
                <p className="text-xs text-ink-muted font-mono mt-1.5">{m.slug}</p>
              </div>
              <div className="flex sm:flex-col items-start sm:items-end gap-x-4 gap-y-1 text-xs text-ink-muted shrink-0 sm:text-right">
                <span>{m.version_count} version{m.version_count === 1 ? "" : "s"}</span>
                <span>
                  {m.links_out} out · {m.links_in} in
                </span>
                <span>updated {formatDate(m.last_ingested_at)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
