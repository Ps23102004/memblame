import type { Provenance } from "@/lib/types";
import { formatDateTime } from "@/lib/format";
import { ConfidenceBadge, ProvenanceBadge } from "@/components/Badge";

const METHOD_LABEL: Record<string, string> = {
  write_tool_match: "Matched a Write tool call",
  edit_tool_match: "Matched an Edit tool call",
  text_similarity: "Matched by text similarity",
  none: "No match found",
};

/**
 * The signature "evidence" block: renders a provenance record so it reads
 * like a citation, not a debug dump. Resolved provenance gets a solid green
 * rail and a quoted exchange; unresolved gets a dashed amber rail and an
 * honest explanation instead of an error.
 */
export function ProvenanceCitation({ provenance }: { provenance: Provenance }) {
  if (!provenance) {
    return <p className="text-sm text-ink-muted italic">No provenance recorded for this version.</p>;
  }

  const resolved = provenance.status === "resolved";
  const railColor = resolved ? "var(--color-status-good)" : "var(--color-status-warning)";

  return (
    <div
      className="rounded-2xl pl-4 pr-4 py-3.5"
      style={{
        borderLeft: `3px ${resolved ? "solid" : "dashed"} ${railColor}`,
        backgroundColor: "color-mix(in srgb, var(--color-glass-border) 55%, transparent)",
      }}
    >
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <ProvenanceBadge status={provenance.status} />
        {provenance.confidence && <ConfidenceBadge confidence={provenance.confidence} />}
        <span className="text-xs text-ink-muted">{METHOD_LABEL[provenance.method]}</span>
      </div>

      {resolved ? (
        <div className="flex flex-col gap-2">
          {provenance.citation_user && (
            <blockquote className="font-mono text-[13px] leading-relaxed text-ink-secondary border-l-2 pl-3" style={{ borderColor: "var(--color-glass-border)" }}>
              <span className="text-ink-muted">user:</span> &ldquo;{provenance.citation_user}&rdquo;
            </blockquote>
          )}
          {provenance.citation_assistant && (
            <blockquote className="font-mono text-[13px] leading-relaxed text-ink-secondary border-l-2 pl-3" style={{ borderColor: "var(--color-glass-border)" }}>
              <span className="text-ink-muted">assistant:</span> &ldquo;{provenance.citation_assistant}&rdquo;
            </blockquote>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted font-mono mt-1">
            {provenance.timestamp && <span>{formatDateTime(provenance.timestamp)}</span>}
            {provenance.session_file && <span title={provenance.session_id ?? undefined}>{provenance.session_file}</span>}
            {provenance.turn_uuid && <span>turn {provenance.turn_uuid.slice(0, 8)}</span>}
          </div>
        </div>
      ) : (
        <p className="text-sm text-ink-secondary">
          {provenance.reason ?? "This version could not be traced back to a specific session turn."}
        </p>
      )}
    </div>
  );
}
