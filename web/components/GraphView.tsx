"use client";

import { useMemo, useState } from "react";
import type { GraphEdge, GraphNode } from "@/lib/types";
import { MEM_TYPE_VAR } from "@/components/Badge";

const WIDTH = 760;
const HEIGHT = 560;

type LaidOutNode = GraphNode & { x: number; y: number; r: number };

// deterministic pseudo-random in [0,1) from a string seed, so the layout is
// stable across renders instead of jittering every reload.
function seeded(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

// Minimal force simulation: edges pull connected nodes together, all nodes
// repel each other, and everything is pulled gently toward the center so
// orphans don't drift off canvas. Plain JS — no d3-force dependency needed
// for ~20 nodes.
function layout(nodes: GraphNode[], edges: GraphEdge[]): LaidOutNode[] {
  const cx = WIDTH / 2;
  const cy = HEIGHT / 2;
  const pos = new Map<string, { x: number; y: number }>();
  nodes.forEach((n) => {
    const angle = seeded(n.slug + "a") * Math.PI * 2;
    const radius = 90 + seeded(n.slug + "r") * 140;
    pos.set(n.slug, { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius });
  });

  const edgePairs = edges.map((e) => [e.source, e.target] as const);

  for (let iter = 0; iter < 220; iter++) {
    const disp = new Map<string, { x: number; y: number }>();
    nodes.forEach((n) => disp.set(n.slug, { x: 0, y: 0 }));

    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = pos.get(nodes[i].slug)!;
        const b = pos.get(nodes[j].slug)!;
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 0.01;
        const repel = 3200 / (dist * dist);
        dx = (dx / dist) * repel;
        dy = (dy / dist) * repel;
        disp.get(nodes[i].slug)!.x += dx;
        disp.get(nodes[i].slug)!.y += dy;
        disp.get(nodes[j].slug)!.x -= dx;
        disp.get(nodes[j].slug)!.y -= dy;
      }
    }

    for (const [s, t] of edgePairs) {
      const a = pos.get(s);
      const b = pos.get(t);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 0.01;
      const idealLen = 160;
      const pull = (dist - idealLen) * 0.02;
      const fx = (dx / dist) * pull;
      const fy = (dy / dist) * pull;
      disp.get(s)!.x += fx;
      disp.get(s)!.y += fy;
      disp.get(t)!.x -= fx;
      disp.get(t)!.y -= fy;
    }

    nodes.forEach((n) => {
      const p = pos.get(n.slug)!;
      const d = disp.get(n.slug)!;
      p.x += d.x * 0.05 + (cx - p.x) * 0.004;
      p.y += d.y * 0.05 + (cy - p.y) * 0.004;
      p.x = Math.min(WIDTH - 40, Math.max(40, p.x));
      p.y = Math.min(HEIGHT - 40, Math.max(40, p.y));
    });
  }

  return nodes.map((n) => ({
    ...n,
    ...pos.get(n.slug)!,
    r: 7 + Math.min(10, n.in_degree * 2.5),
  }));
}

export function GraphView({
  nodes,
  edges,
  orphans,
  hubs,
}: {
  nodes: GraphNode[];
  edges: GraphEdge[];
  orphans: string[];
  hubs: string[];
}) {
  const laid = useMemo(() => layout(nodes, edges), [nodes, edges]);
  const bySlug = useMemo(() => new Map(laid.map((n) => [n.slug, n])), [laid]);
  const [hover, setHover] = useState<string | null>(null);

  const neighbors = useMemo(() => {
    if (!hover) return null;
    const set = new Set<string>([hover]);
    edges.forEach((e) => {
      if (e.source === hover) set.add(e.target);
      if (e.target === hover) set.add(e.source);
    });
    return set;
  }, [hover, edges]);

  const orphanSet = useMemo(() => new Set(orphans), [orphans]);
  const hubSet = useMemo(() => new Set(hubs), [hubs]);
  const hovered = hover ? bySlug.get(hover) : null;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="w-full" role="img" aria-label="Wikilink graph between memories">
        {edges.map((e, i) => {
          const a = bySlug.get(e.source);
          const b = bySlug.get(e.target);
          if (!a || !b) return null;
          const dim = neighbors && !(neighbors.has(e.source) && neighbors.has(e.target));
          return (
            <line
              key={i}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke="var(--color-ink-muted)"
              strokeWidth={1.2}
              opacity={dim ? 0.12 : 0.45}
              markerEnd="url(#arrow)"
            />
          );
        })}

        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--color-ink-muted)" />
          </marker>
        </defs>

        {laid.map((n) => {
          const dim = neighbors && !neighbors.has(n.slug);
          const isOrphan = orphanSet.has(n.slug);
          const isHub = hubSet.has(n.slug);
          return (
            <g
              key={n.slug}
              transform={`translate(${n.x}, ${n.y})`}
              onMouseEnter={() => setHover(n.slug)}
              onMouseLeave={() => setHover((h) => (h === n.slug ? null : h))}
              style={{ cursor: "pointer" }}
              opacity={dim ? 0.3 : 1}
            >
              {isHub && <circle r={n.r + 6} fill="none" stroke="var(--color-accent)" strokeWidth={1.5} opacity={0.6} />}
              {isOrphan && (
                <circle r={n.r + 5} fill="none" stroke="var(--color-ink-muted)" strokeWidth={1.2} strokeDasharray="2 3" />
              )}
              <circle r={n.r} fill={MEM_TYPE_VAR[n.mem_type as keyof typeof MEM_TYPE_VAR] ?? "var(--color-ink-muted)"} stroke="var(--color-bg)" strokeWidth={2} />
              {(isHub || hover === n.slug) && (
                <text y={n.r + 13} textAnchor="middle" fontSize={10.5} fontWeight={600} fill="var(--color-ink)">
                  {n.slug.length > 24 ? n.slug.slice(0, 23) + "…" : n.slug}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div className="glass-strong rounded-xl px-3 py-2 text-xs absolute top-2 left-2 pointer-events-none max-w-[220px]">
          <div className="font-semibold font-mono mb-1 break-all">{hovered.slug}</div>
          <div className="text-ink-secondary capitalize">{hovered.mem_type}</div>
          <div className="text-ink-muted mt-0.5">
            {hovered.in_degree} in · {hovered.out_degree} out
          </div>
          {orphanSet.has(hovered.slug) && <div className="text-ink-muted mt-0.5">Orphan — no resolved links</div>}
          {hubSet.has(hovered.slug) && <div style={{ color: "var(--color-accent)" }} className="mt-0.5">Hub</div>}
        </div>
      )}
    </div>
  );
}
