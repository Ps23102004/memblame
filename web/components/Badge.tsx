import type { Confidence, MemType, ProvenanceStatus } from "@/lib/types";
import { memTypeLabel } from "@/lib/format";

export const MEM_TYPE_VAR: Record<MemType, string> = {
  user: "var(--color-mem-user)",
  feedback: "var(--color-mem-feedback)",
  project: "var(--color-mem-project)",
  reference: "var(--color-mem-reference)",
};

export function MemTypeBadge({ type, className = "" }: { type: MemType; className?: string }) {
  const color = MEM_TYPE_VAR[type];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${className}`}
      style={{ color, backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)` }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
      {memTypeLabel(type)}
    </span>
  );
}

export function ProvenanceBadge({ status, className = "" }: { status: ProvenanceStatus; className?: string }) {
  const resolved = status === "resolved";
  const color = resolved ? "var(--color-status-good)" : "var(--color-status-warning)";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${className}`}
      style={{ color, backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)` }}
    >
      {resolved ? (
        <svg width="11" height="11" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path
            d="M4 10.5l4 4 8-9"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <svg width="11" height="11" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeWidth="2" strokeDasharray="3 2.5" />
        </svg>
      )}
      {resolved ? "Resolved" : "Unresolved"}
    </span>
  );
}

const CONFIDENCE_LABEL: Record<NonNullable<Confidence>, string> = {
  high: "High confidence",
  medium: "Medium confidence",
  low: "Low confidence",
};

export function ConfidenceBadge({ confidence }: { confidence: Confidence }) {
  if (!confidence) return null;
  const opacity = { high: 1, medium: 0.75, low: 0.55 }[confidence];
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary" style={{ opacity }}>
      <span className="inline-flex gap-0.5">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="block h-2 w-1 rounded-full"
            style={{
              backgroundColor:
                i < { high: 3, medium: 2, low: 1 }[confidence] ? "currentColor" : "var(--color-glass-border)",
            }}
          />
        ))}
      </span>
      {CONFIDENCE_LABEL[confidence]}
    </span>
  );
}
