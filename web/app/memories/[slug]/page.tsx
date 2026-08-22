"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { formatDate, formatDateTime } from "@/lib/format";
import { MemTypeBadge, ProvenanceBadge } from "@/components/Badge";
import { ErrorState, LoadingSkeleton } from "@/components/StateViews";
import { ProvenanceCitation } from "@/components/ProvenanceCitation";
import { DiffLines } from "@/components/DiffLines";
import type { BlameResponse, MemoryDetail } from "@/lib/types";

type PageData = { memory: MemoryDetail; blame: BlameResponse };

export default function MemoryDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  const state = useAsync<PageData>(
    async () => {
      const [memory, blame] = await Promise.all([api.getMemory(slug), api.getBlame(slug)]);
      return { memory, blame };
    },
    [slug],
  );

  if (state.status === "loading") {
    return (
      <div className="flex flex-col gap-4">
        <LoadingSkeleton rows={2} />
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (state.status === "error") {
    return <ErrorState message={`Couldn't load "${slug}". ${state.error}`} />;
  }

  if (state.status !== "ready") return null;

  const { memory, blame } = state.data;
  const currentProvenance = memory.versions[memory.current_version - 1]?.provenance ?? null;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/" className="text-sm text-ink-secondary hover:text-ink w-fit flex items-center gap-1">
        <span aria-hidden="true">←</span> All memories
      </Link>

      <div className="glass-strong rounded-[28px] p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">{memory.name}</h1>
          <MemTypeBadge type={memory.mem_type} />
          {currentProvenance && <ProvenanceBadge status={currentProvenance.status} />}
        </div>
        <p className="text-sm text-ink-secondary mb-3">{memory.description}</p>
        <p className="whitespace-pre-wrap leading-relaxed text-[15px]">{memory.body}</p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 text-xs text-ink-muted" style={{ borderTop: "1px solid var(--color-glass-border)" }}>
          <Stat label="Slug" value={memory.slug} mono />
          <Stat label="First seen" value={formatDate(memory.first_seen_at)} />
          <Stat label="Last ingested" value={formatDate(memory.last_ingested_at)} />
          <Stat label="Current version" value={`v${memory.current_version}`} />
        </div>

        {(memory.wikilinks_out.length > 0 || memory.wikilinks_in.length > 0) && (
          <div className="mt-5 pt-4 flex flex-col sm:flex-row gap-4" style={{ borderTop: "1px solid var(--color-glass-border)" }}>
            <WikilinkGroup label="Links out" empty="No outgoing links.">
              {memory.wikilinks_out.map((l) => (
                <WikilinkChip key={l.target_slug} slug={l.target_slug} resolved={l.resolved} />
              ))}
            </WikilinkGroup>
            <WikilinkGroup label="Linked from" empty="No inbound links.">
              {memory.wikilinks_in.map((l) => (
                <WikilinkChip key={l.source_slug} slug={l.source_slug} resolved />
              ))}
            </WikilinkGroup>
          </div>
        )}
      </div>

      <div>
        <h2 className="text-lg font-semibold tracking-tight mb-1">Blame</h2>
        <p className="text-sm text-ink-secondary mb-4">
          Every version of this memory, newest first, with the evidence that ties it back to a session.
        </p>

        {blame.origin?.session_activity && blame.origin.session_activity.length > 0 && (
          <div className="glass rounded-[22px] p-4 sm:p-5 mb-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted mb-2.5">
              Originating session activity
            </h3>
            <ol className="flex flex-col gap-2">
              {blame.origin.session_activity.map((a) => (
                <li key={a.uuid} className="flex items-center gap-2.5 text-xs font-mono text-ink-secondary">
                  <span
                    className="inline-flex items-center justify-center h-5 min-w-11 rounded-full px-2 text-[10px] font-bold"
                    style={{
                      backgroundColor: `color-mix(in srgb, var(--color-accent) 20%, transparent)`,
                      color: "var(--color-accent)",
                    }}
                  >
                    {a.tool}
                  </span>
                  {formatDateTime(a.ts)}
                  <span className="text-ink-muted">{a.uuid.slice(0, 8)}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        <ol className="flex flex-col gap-4 relative">
          {[...blame.versions].reverse().map((v, i, arr) => (
            <li key={v.version_num} className="relative pl-6">
              {i < arr.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute left-[7px] top-6 bottom-[-1rem] w-px"
                  style={{ backgroundColor: "var(--color-glass-border)" }}
                />
              )}
              <span
                aria-hidden="true"
                className="absolute left-0 top-1.5 h-4 w-4 rounded-full"
                style={{
                  backgroundColor:
                    v.provenance?.status === "resolved" ? "var(--color-status-good)" : "var(--color-status-warning)",
                  boxShadow: "0 0 0 3px var(--color-bg)",
                }}
              />
              <div className="glass rounded-[22px] p-4 sm:p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                  <h3 className="font-semibold text-sm">
                    Version {v.version_num}
                    {v.version_num === memory.current_version && (
                      <span className="ml-2 text-xs font-normal text-ink-muted">current</span>
                    )}
                  </h3>
                  <span className="text-xs text-ink-muted font-mono">{formatDateTime(v.ingested_at)}</span>
                </div>
                {v.diff ? <DiffLines diff={v.diff} className="mb-3" /> : (
                  <p className="text-xs text-ink-muted italic mb-3">Initial version — nothing to diff against.</p>
                )}
                <ProvenanceCitation provenance={v.provenance} />
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function Stat({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <div className="uppercase tracking-wide text-[10px] mb-0.5">{label}</div>
      <div className={`text-ink-secondary ${mono ? "font-mono" : ""}`}>{value}</div>
    </div>
  );
}

function WikilinkGroup({ label, empty, children }: { label: string; empty: string; children: React.ReactNode }) {
  const hasChildren = Array.isArray(children) ? children.length > 0 : !!children;
  return (
    <div className="flex-1 min-w-0">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted mb-2">{label}</h3>
      {hasChildren ? <div className="flex flex-wrap gap-1.5">{children}</div> : <p className="text-xs text-ink-muted italic">{empty}</p>}
    </div>
  );
}

function WikilinkChip({ slug, resolved }: { slug: string; resolved: boolean }) {
  const content = (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-mono"
      style={
        resolved
          ? { backgroundColor: "var(--color-glass-border)", color: "var(--color-ink-secondary)" }
          : {
              color: "var(--color-status-critical)",
              border: "1px dashed var(--color-status-critical)",
            }
      }
      title={resolved ? undefined : "Dangling link — target memory does not exist"}
    >
      {!resolved && <span aria-hidden="true">⚠</span>}
      {slug}
    </span>
  );
  return resolved ? (
    <Link href={`/memories/${slug}`} className="spring hover:scale-[1.03]">
      {content}
    </Link>
  ) : (
    content
  );
}
