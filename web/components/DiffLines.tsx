function lineKind(line: string): "add" | "remove" | "hunk" | "meta" | "context" {
  if (line.startsWith("+++") || line.startsWith("---")) return "meta";
  if (line.startsWith("@@")) return "hunk";
  if (line.startsWith("+")) return "add";
  if (line.startsWith("-")) return "remove";
  return "context";
}

export function DiffLines({ diff, className = "" }: { diff: string | null; className?: string }) {
  if (!diff || !diff.trim()) {
    return <p className={`text-sm text-ink-muted italic ${className}`}>No changes to show.</p>;
  }
  const lines = diff.replace(/\n$/, "").split("\n");
  return (
    <pre className={`font-mono text-[13px] leading-relaxed overflow-x-auto rounded-2xl p-4 ${className}`} style={{ backgroundColor: "var(--color-glass-border)" }}>
      <code>
        {lines.map((line, i) => {
          const kind = lineKind(line);
          const style =
            kind === "add"
              ? { backgroundColor: "color-mix(in srgb, var(--color-diff-add) 18%, transparent)", color: "var(--color-diff-add)" }
              : kind === "remove"
                ? { backgroundColor: "color-mix(in srgb, var(--color-diff-remove) 18%, transparent)", color: "var(--color-diff-remove)" }
                : kind === "hunk"
                  ? { color: "var(--color-accent)" }
                  : kind === "meta"
                    ? { color: "var(--color-ink-muted)" }
                    : { color: "var(--color-ink-secondary)" };
          return (
            <div key={i} className="block px-2 -mx-2 rounded whitespace-pre-wrap break-words" style={style}>
              {line || " "}
            </div>
          );
        })}
      </code>
    </pre>
  );
}
