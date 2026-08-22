"use client";

import { useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { formatDate } from "@/lib/format";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/StateViews";
import { TimelineChart } from "@/components/TimelineChart";

export default function TimelinePage() {
  const state = useAsync(() => api.getTimeline(), [], (d) => d.by_day.length === 0);
  const [tableView, setTableView] = useState(false);

  const totals = useMemo(() => {
    if (state.status !== "ready") return null;
    const created = state.data.by_day.reduce((s, d) => s + d.created, 0);
    const modified = state.data.by_day.reduce((s, d) => s + d.modified, 0);
    return { created, modified, memories: state.data.memories.length };
  }, [state]);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Timeline</h1>
        <p className="text-sm text-ink-secondary mt-1">When memories were born, and when they changed.</p>
      </div>

      {state.status === "loading" && <LoadingSkeleton rows={6} />}
      {state.status === "error" && <ErrorState message={state.error} />}
      {state.status === "empty" && <EmptyState title="No activity yet" hint="Nothing has been ingested yet." />}

      {state.status === "ready" && totals && (
        <>
          <div className="grid grid-cols-3 gap-3">
            <StatTile label="Memories" value={totals.memories} />
            <StatTile label="Created events" value={totals.created} color="var(--color-chart-1)" />
            <StatTile label="Modified events" value={totals.modified} color="var(--color-chart-2)" />
          </div>

          <div className="glass-strong rounded-[28px] p-5 sm:p-6">
            <div className="flex items-center justify-between mb-1">
              <h2 className="font-semibold text-sm">Activity by day</h2>
              <button
                onClick={() => setTableView((v) => !v)}
                className="spring rounded-full px-3 py-1 text-xs font-medium glass"
              >
                {tableView ? "View as chart" : "View as table"}
              </button>
            </div>

            {tableView ? (
              <div className="overflow-x-auto mt-3">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-ink-muted uppercase tracking-wide">
                      <th className="pb-2 pr-4">Date</th>
                      <th className="pb-2 pr-4">Created</th>
                      <th className="pb-2">Modified</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.data.by_day.map((d) => (
                      <tr key={d.date} style={{ borderTop: "1px solid var(--color-glass-border)" }}>
                        <td className="py-1.5 pr-4 font-mono text-xs">{formatDate(d.date)}</td>
                        <td className="py-1.5 pr-4">{d.created}</td>
                        <td className="py-1.5">{d.modified}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <TimelineChart byDay={state.data.by_day} />
            )}
          </div>

          <div className="glass rounded-[24px] p-5 sm:p-6">
            <h2 className="font-semibold text-sm mb-3">Born vs. most recently touched</h2>
            <div className="flex flex-col gap-2 max-h-80 overflow-y-auto pr-1">
              {[...state.data.memories]
                .sort((a, b) => b.last_ingested_at.localeCompare(a.last_ingested_at))
                .map((m) => (
                  <div key={m.slug} className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-mono text-ink-secondary truncate">{m.slug}</span>
                    <span className="text-ink-muted whitespace-nowrap">
                      born {formatDate(m.first_seen_at)} · touched {formatDate(m.last_ingested_at)}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function StatTile({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <div className="glass rounded-[22px] p-4">
      <div className="text-xs text-ink-muted uppercase tracking-wide mb-1">{label}</div>
      <div className="text-2xl font-semibold tabular-nums" style={color ? { color } : undefined}>
        {value}
      </div>
    </div>
  );
}
