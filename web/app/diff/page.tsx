"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { DiffLines } from "@/components/DiffLines";
import { ProvenanceCitation } from "@/components/ProvenanceCitation";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/StateViews";

export default function DiffPage() {
  const memoriesState = useAsync(() => api.listMemories({ limit: 200 }), [], (d) => d.items.length === 0);
  const multiVersion = useMemo(
    () => (memoriesState.status === "ready" ? memoriesState.data.items.filter((m) => m.version_count > 1) : []),
    [memoriesState],
  );

  const [slug, setSlug] = useState<string | null>(null);
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(2);

  useEffect(() => {
    if (!slug && multiVersion.length > 0) {
      const first = multiVersion[0];
      setSlug(first.slug);
      setFrom(1);
      setTo(first.version_count);
    }
  }, [multiVersion, slug]);

  const selected = multiVersion.find((m) => m.slug === slug) ?? null;

  const diffState = useAsync(
    async () => {
      if (!slug) return null;
      return api.getDiff(slug, from, to);
    },
    [slug, from, to],
  );

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Diff</h1>
        <p className="text-sm text-ink-secondary mt-1">Compare any two versions of a memory, provenance included.</p>
      </div>

      {memoriesState.status === "loading" && <LoadingSkeleton rows={3} />}
      {memoriesState.status === "error" && <ErrorState message={memoriesState.error} />}

      {memoriesState.status === "ready" && multiVersion.length === 0 && (
        <EmptyState title="Nothing to diff yet" hint="No memory has more than one version." />
      )}

      {memoriesState.status === "ready" && multiVersion.length > 0 && selected && (
        <>
          <div className="glass rounded-[24px] p-4 sm:p-5 flex flex-col sm:flex-row gap-3 sm:items-center">
            <label className="flex flex-col gap-1 flex-1 min-w-0">
              <span className="text-xs font-medium text-ink-muted">Memory</span>
              <select
                value={slug ?? ""}
                onChange={(e) => {
                  const m = multiVersion.find((x) => x.slug === e.target.value);
                  if (!m) return;
                  setSlug(m.slug);
                  setFrom(1);
                  setTo(m.version_count);
                }}
                className="rounded-full px-3 py-2 text-sm bg-transparent outline-none"
                style={{ border: "1px solid var(--color-glass-border)" }}
              >
                {multiVersion.map((m) => (
                  <option key={m.slug} value={m.slug}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-ink-muted">From</span>
              <VersionSelect value={from} max={selected.version_count} onChange={setFrom} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-ink-muted">To</span>
              <VersionSelect value={to} max={selected.version_count} onChange={setTo} />
            </label>
          </div>

          {diffState.status === "loading" && <LoadingSkeleton rows={5} />}
          {diffState.status === "error" && <ErrorState message={diffState.error} />}
          {diffState.status === "ready" && diffState.data && (
            <>
              <div className="glass-strong rounded-[28px] p-5 sm:p-6">
                <h2 className="font-semibold text-sm mb-3">
                  Version {diffState.data.from_version} → {diffState.data.to_version}
                </h2>
                <DiffLines diff={diffState.data.diff} />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <ProvenancePanel label={`Version ${diffState.data.from_version}`} provenance={diffState.data.from_provenance} />
                <ProvenancePanel label={`Version ${diffState.data.to_version}`} provenance={diffState.data.to_provenance} />
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

function VersionSelect({ value, max, onChange }: { value: number; max: number; onChange: (v: number) => void }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="rounded-full px-3 py-2 text-sm bg-transparent outline-none"
      style={{ border: "1px solid var(--color-glass-border)" }}
    >
      {Array.from({ length: max }, (_, i) => i + 1).map((v) => (
        <option key={v} value={v}>
          v{v}
        </option>
      ))}
    </select>
  );
}

function ProvenancePanel({ label, provenance }: { label: string; provenance: Parameters<typeof ProvenanceCitation>[0]["provenance"] }) {
  return (
    <div className="glass rounded-[24px] p-4 sm:p-5">
      <h3 className="font-semibold text-sm mb-3">{label}</h3>
      <ProvenanceCitation provenance={provenance} />
    </div>
  );
}
