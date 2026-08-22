"use client";

import Link from "next/link";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/StateViews";
import { GraphView } from "@/components/GraphView";
import { MEM_TYPE_VAR } from "@/components/Badge";
import type { MemType } from "@/lib/types";

const MEM_TYPES: MemType[] = ["user", "feedback", "project", "reference"];

export default function GraphPage() {
  const state = useAsync(() => api.getGraph(), [], (d) => d.nodes.length === 0);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Graph</h1>
        <p className="text-sm text-ink-secondary mt-1">
          How memories reference each other. Hover a node to trace its links.
        </p>
      </div>

      {state.status === "loading" && <LoadingSkeleton rows={8} />}
      {state.status === "error" && <ErrorState message={state.error} />}
      {state.status === "empty" && <EmptyState title="No links yet" hint="Nothing has wikilinks between it yet." />}

      {state.status === "ready" && (
        <>
          <div className="glass-strong rounded-[28px] p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-4 mb-3 text-xs font-medium">
              {MEM_TYPES.map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5 text-ink-secondary capitalize">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: MEM_TYPE_VAR[t] }} />
                  {t}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                <span className="h-3.5 w-3.5 rounded-full" style={{ border: "1.5px solid var(--color-accent)" }} />
                Hub
              </span>
              <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                <span className="h-3.5 w-3.5 rounded-full" style={{ border: "1.2px dashed var(--color-ink-muted)" }} />
                Orphan
              </span>
            </div>
            <GraphView nodes={state.data.nodes} edges={state.data.edges} orphans={state.data.orphans} hubs={state.data.hubs} />
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <SlugListPanel title="Hubs" hint="Most-referenced memories." slugs={state.data.hubs} tone="accent" />
            <SlugListPanel title="Orphans" hint="No resolved links in or out." slugs={state.data.orphans} tone="muted" />
            <DanglingPanel dangling={state.data.dangling} />
          </div>
        </>
      )}
    </div>
  );
}

function SlugListPanel({
  title,
  hint,
  slugs,
  tone,
}: {
  title: string;
  hint: string;
  slugs: string[];
  tone: "accent" | "muted";
}) {
  return (
    <div className="glass rounded-[22px] p-4 sm:p-5">
      <h2 className="font-semibold text-sm mb-0.5">{title}</h2>
      <p className="text-xs text-ink-muted mb-3">{hint}</p>
      {slugs.length === 0 ? (
        <p className="text-xs text-ink-muted italic">None.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {slugs.map((s) => (
            <li key={s}>
              <Link
                href={`/memories/${s}`}
                className="spring text-xs font-mono hover:underline"
                style={{ color: tone === "accent" ? "var(--color-accent)" : "var(--color-ink-secondary)" }}
              >
                {s}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DanglingPanel({ dangling }: { dangling: { source: string; target: string }[] }) {
  return (
    <div className="glass rounded-[22px] p-4 sm:p-5">
      <h2 className="font-semibold text-sm mb-0.5">Dangling links</h2>
      <p className="text-xs text-ink-muted mb-3">Point at a memory that doesn&apos;t exist.</p>
      {dangling.length === 0 ? (
        <p className="text-xs text-ink-muted italic">None.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {dangling.map((d, i) => (
            <li key={i} className="text-xs">
              <Link href={`/memories/${d.source}`} className="font-mono hover:underline" style={{ color: "var(--color-ink-secondary)" }}>
                {d.source}
              </Link>
              <span className="text-ink-muted"> → </span>
              <span className="font-mono" style={{ color: "var(--color-status-critical)" }}>
                {d.target}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
