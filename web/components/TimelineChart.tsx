"use client";

import { useState } from "react";
import type { TimelineDay } from "@/lib/types";
import { formatDate } from "@/lib/format";

const HEIGHT = 220;
const PAD_LEFT = 34;
const PAD_BOTTOM = 26;
const PAD_TOP = 12;
const PAD_RIGHT = 8;

export function TimelineChart({ byDay }: { byDay: TimelineDay[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(760);

  const max = Math.max(1, ...byDay.map((d) => Math.max(d.created, d.modified)));
  const plotW = width - PAD_LEFT - PAD_RIGHT;
  const plotH = HEIGHT - PAD_TOP - PAD_BOTTOM;
  const groupW = byDay.length > 0 ? plotW / byDay.length : plotW;
  const barW = Math.max(2, Math.min(14, groupW * 0.32));
  const yTicks = 4;

  return (
    <div className="relative">
      <div className="flex items-center gap-4 mb-3 text-xs font-medium">
        <Legend color="var(--color-chart-1)" label="Created" />
        <Legend color="var(--color-chart-2)" label="Modified" />
      </div>

      <svg
        viewBox={`0 0 ${width} ${HEIGHT}`}
        className="w-full"
        role="img"
        aria-label="Memories created and modified per day"
        ref={(el) => {
          if (el && el.clientWidth && Math.abs(el.clientWidth - width) > 4) setWidth(el.clientWidth);
        }}
      >
        {Array.from({ length: yTicks + 1 }).map((_, i) => {
          const y = PAD_TOP + (plotH * i) / yTicks;
          const val = Math.round(max - (max * i) / yTicks);
          return (
            <g key={i}>
              <line
                x1={PAD_LEFT}
                x2={width - PAD_RIGHT}
                y1={y}
                y2={y}
                stroke="var(--color-glass-border)"
                strokeWidth={1}
              />
              <text x={PAD_LEFT - 8} y={y + 3} textAnchor="end" fontSize={10} fill="var(--color-ink-muted)">
                {val}
              </text>
            </g>
          );
        })}

        {byDay.map((d, i) => {
          const gx = PAD_LEFT + groupW * i;
          const cx1 = gx + groupW / 2 - barW - 1;
          const cx2 = gx + groupW / 2 + 1;
          const hCreated = (d.created / max) * plotH;
          const hModified = (d.modified / max) * plotH;
          const isHover = hover === i;
          return (
            <g
              key={d.date}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover((h) => (h === i ? null : h))}
              style={{ cursor: "pointer" }}
            >
              <rect x={gx} y={PAD_TOP} width={groupW} height={plotH} fill="transparent" />
              <rect
                x={cx1}
                y={PAD_TOP + plotH - hCreated}
                width={barW}
                height={Math.max(hCreated, d.created > 0 ? 2 : 0)}
                rx={2}
                fill="var(--color-chart-1)"
                opacity={isHover ? 1 : 0.85}
              />
              <rect
                x={cx2}
                y={PAD_TOP + plotH - hModified}
                width={barW}
                height={Math.max(hModified, d.modified > 0 ? 2 : 0)}
                rx={2}
                fill="var(--color-chart-2)"
                opacity={isHover ? 1 : 0.85}
              />
              {isHover && (
                <line
                  x1={gx + groupW / 2}
                  x2={gx + groupW / 2}
                  y1={PAD_TOP}
                  y2={PAD_TOP + plotH}
                  stroke="var(--color-ink-muted)"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
              )}
              {(i === 0 || i === byDay.length - 1 || (byDay.length < 14 && true)) && (
                <text
                  x={gx + groupW / 2}
                  y={HEIGHT - 8}
                  textAnchor="middle"
                  fontSize={9.5}
                  fill="var(--color-ink-muted)"
                >
                  {formatDate(d.date).replace(/,.*/, "")}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {hover !== null && byDay[hover] && (
        <div
          className="glass-strong rounded-xl px-3 py-2 text-xs pointer-events-none absolute"
          style={{
            left: `${Math.min(92, Math.max(2, ((PAD_LEFT + groupW * (hover + 0.5)) / width) * 100))}%`,
            top: 4,
            transform: "translateX(-50%)",
          }}
        >
          <div className="font-semibold mb-0.5">{formatDate(byDay[hover].date)}</div>
          <div style={{ color: "var(--color-chart-1)" }}>Created: {byDay[hover].created}</div>
          <div style={{ color: "var(--color-chart-2)" }}>Modified: {byDay[hover].modified}</div>
        </div>
      )}
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-ink-secondary">
      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
      {label}
    </span>
  );
}
