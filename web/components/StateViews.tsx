export function LoadingSkeleton({ rows = 5, className = "" }: { rows?: number; className?: string }) {
  return (
    <div className={`glass rounded-[28px] p-5 sm:p-6 ${className}`} role="status" aria-label="Loading">
      <div className="flex flex-col gap-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="h-11 rounded-2xl animate-pulse"
            style={{ backgroundColor: "var(--color-glass-border)", opacity: 0.5, animationDelay: `${i * 80}ms` }}
          />
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  icon,
}: {
  title: string;
  hint?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="glass rounded-[28px] p-10 flex flex-col items-center text-center gap-2">
      <div className="text-ink-muted mb-1">{icon ?? <DefaultEmptyIcon />}</div>
      <p className="font-medium text-ink">{title}</p>
      {hint && <p className="text-sm text-ink-secondary max-w-sm">{hint}</p>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      className="glass rounded-[28px] p-8 flex flex-col items-center text-center gap-3"
      style={{ borderColor: "color-mix(in srgb, var(--color-status-critical) 45%, var(--color-glass-border))" }}
      role="alert"
    >
      <div style={{ color: "var(--color-status-critical)" }}>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 9v4m0 4h.01M10.3 3.9l-8.2 14A2 2 0 004.1 21h15.8a2 2 0 001.7-3.1l-8.2-14a2 2 0 00-3.1 0z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <p className="font-medium text-ink">Something went wrong</p>
      <p className="text-sm text-ink-secondary max-w-sm">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="spring mt-1 rounded-full px-4 py-1.5 text-sm font-medium glass-strong hover:scale-[1.03] active:scale-[0.97]"
        >
          Try again
        </button>
      )}
    </div>
  );
}

function DefaultEmptyIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.6" />
      <path d="M21 21l-4.35-4.35" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
