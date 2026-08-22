"use client";

import { useEffect, useState } from "react";

type ThemeChoice = "system" | "light" | "dark";

function applyTheme(choice: ThemeChoice) {
  if (choice === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", choice);
}

export function ThemeToggle() {
  const [choice, setChoice] = useState<ThemeChoice>("system");

  useEffect(() => {
    const stored = localStorage.getItem("memblame-theme") as ThemeChoice | null;
    setChoice(stored ?? "system");
  }, []);

  function cycle() {
    const next: ThemeChoice = choice === "system" ? "light" : choice === "light" ? "dark" : "system";
    setChoice(next);
    if (next === "system") localStorage.removeItem("memblame-theme");
    else localStorage.setItem("memblame-theme", next);
    applyTheme(next);
  }

  const label = choice === "system" ? "System" : choice === "light" ? "Light" : "Dark";

  return (
    <button
      onClick={cycle}
      className="spring glass rounded-full px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 hover:scale-[1.04] active:scale-[0.96]"
      title="Toggle theme (system → light → dark)"
      aria-label={`Theme: ${label}. Click to change.`}
    >
      <ThemeIcon choice={choice} />
      {label}
    </button>
  );
}

function ThemeIcon({ choice }: { choice: ThemeChoice }) {
  if (choice === "light") {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="1.7" />
        <path
          d="M12 2v2.5M12 19.5V22M22 12h-2.5M4.5 12H2M19 5l-1.7 1.7M6.7 17.3L5 19M19 19l-1.7-1.7M6.7 6.7L5 5"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (choice === "dark") {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M20 14.5A8.5 8.5 0 1110 3.2a6.8 6.8 0 1010 11.3z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="4" width="18" height="12" rx="2" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8 20h8M12 16v4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}
