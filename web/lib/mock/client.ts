// In-memory implementations of every backend endpoint, run entirely against
// the fixtures in ./fixtures.ts. Mirrors the shapes lib/api.ts expects so
// swapping NEXT_PUBLIC_MOCK off changes nothing else.

import type {
  BlameResponse,
  DiffResponse,
  GraphResponse,
  HealthResponse,
  MemoriesResponse,
  MemoryDetail,
  MemorySummary,
  MemType,
  RevertPlanResponse,
  SearchResponse,
  TimelineResponse,
} from "@/lib/types";
import { bodyAtVersion, FIXTURE_MEMORIES, getFixtureMemory } from "./fixtures";

function currentProvenanceStatus(mem: ReturnType<typeof getFixtureMemory>) {
  if (!mem) return "unresolved" as const;
  return mem.versions[mem.current_version - 1]?.provenance?.status ?? ("unresolved" as const);
}

function toSummary(mem: (typeof FIXTURE_MEMORIES)[number]): MemorySummary {
  return {
    slug: mem.slug,
    name: mem.name,
    description: mem.description,
    mem_type: mem.mem_type,
    origin_session_id: mem.origin_session_id,
    source_modified: mem.source_modified,
    first_seen_at: mem.first_seen_at,
    last_ingested_at: mem.last_ingested_at,
    version_count: mem.versions.length,
    provenance_status: currentProvenanceStatus(mem),
    links_out: mem.wikilinks_out.length,
    links_in: mem.wikilinks_in.length,
  };
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

// Small artificial delay so loading skeletons are actually visible in mock
// mode during a demo — trivial, but worth the one line.
const MOCK_LATENCY_MS = 250;

export async function mockGetHealth(): Promise<HealthResponse> {
  await sleep(MOCK_LATENCY_MS);
  const unresolved = FIXTURE_MEMORIES.filter((m) => currentProvenanceStatus(m) === "unresolved").length;
  return {
    status: "ok",
    memory_count: FIXTURE_MEMORIES.length,
    unresolved_count: unresolved,
    db_path: "mock://memblame/fixtures",
  };
}

export async function mockListMemories(params: {
  query?: string;
  type?: MemType;
  limit?: number;
  offset?: number;
}): Promise<MemoriesResponse> {
  await sleep(MOCK_LATENCY_MS);
  let items = FIXTURE_MEMORIES.map(toSummary);
  if (params.type) items = items.filter((m) => m.mem_type === params.type);
  if (params.query) {
    const q = params.query.toLowerCase();
    items = items.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.slug.toLowerCase().includes(q),
    );
  }
  const total = items.length;
  const offset = params.offset ?? 0;
  const limit = params.limit ?? total;
  return { total, items: items.slice(offset, offset + limit) };
}

export async function mockGetMemory(slug: string): Promise<MemoryDetail> {
  await sleep(MOCK_LATENCY_MS);
  const mem = getFixtureMemory(slug);
  if (!mem) throw new Error(`memory not found: ${slug}`);
  return mem;
}

export async function mockGetBlame(slug: string): Promise<BlameResponse> {
  await sleep(MOCK_LATENCY_MS);
  const mem = getFixtureMemory(slug);
  if (!mem) throw new Error(`memory not found: ${slug}`);
  const originProvenance = mem.versions[0].provenance;
  return {
    slug,
    origin: originProvenance ? { ...originProvenance, session_activity: mem.session_activity } : null,
    versions: mem.versions.map((v) => ({
      version_num: v.version_num,
      ingested_at: v.ingested_at,
      diff: v.diff,
      provenance: v.provenance,
    })),
  };
}

export async function mockGetTimeline(): Promise<TimelineResponse> {
  await sleep(MOCK_LATENCY_MS);
  const byDay = new Map<string, { created: number; modified: number }>();
  const bump = (date: string, key: "created" | "modified") => {
    const entry = byDay.get(date) ?? { created: 0, modified: 0 };
    entry[key] += 1;
    byDay.set(date, entry);
  };
  for (const mem of FIXTURE_MEMORIES) {
    bump(mem.first_seen_at.slice(0, 10), "created");
    for (const v of mem.versions) {
      if (v.version_num > 1) bump(v.ingested_at.slice(0, 10), "modified");
    }
  }
  const by_day = Array.from(byDay.entries())
    .map(([date, counts]) => ({ date, ...counts }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const memories = FIXTURE_MEMORIES.map((m) => ({
    slug: m.slug,
    first_seen_at: m.first_seen_at,
    last_ingested_at: m.last_ingested_at,
    mem_type: m.mem_type,
  }));
  return { by_day, memories };
}

export async function mockGetGraph(): Promise<GraphResponse> {
  await sleep(MOCK_LATENCY_MS);
  const nodes = FIXTURE_MEMORIES.map((m) => ({
    slug: m.slug,
    mem_type: m.mem_type,
    in_degree: m.wikilinks_in.length,
    out_degree: m.wikilinks_out.length,
  }));
  const edges = FIXTURE_MEMORIES.flatMap((m) =>
    m.wikilinks_out.filter((l) => l.resolved).map((l) => ({ source: m.slug, target: l.target_slug, resolved: true })),
  );
  const dangling = FIXTURE_MEMORIES.flatMap((m) =>
    m.wikilinks_out.filter((l) => !l.resolved).map((l) => ({ source: m.slug, target: l.target_slug })),
  );
  const orphans = nodes.filter((n) => n.in_degree === 0 && n.out_degree === 0).map((n) => n.slug);
  const hubs = [...nodes]
    .filter((n) => n.in_degree >= 2)
    .sort((a, b) => b.in_degree - a.in_degree)
    .map((n) => n.slug);
  return { nodes, edges, orphans, hubs, dangling };
}

export async function mockSearch(q: string, limit = 20): Promise<SearchResponse> {
  await sleep(MOCK_LATENCY_MS);
  const query = q.trim();
  if (!query) return { query, results: [] };
  const needle = query.toLowerCase();
  const results = FIXTURE_MEMORIES.map((m) => {
    const haystack = `${m.name} ${m.description} ${m.body}`;
    const idx = haystack.toLowerCase().indexOf(needle);
    if (idx === -1) return null;
    const nameHit = m.name.toLowerCase().includes(needle) ? 2 : 0;
    const rank = nameHit + 1 / (1 + idx);
    const start = Math.max(0, idx - 30);
    const end = Math.min(haystack.length, idx + needle.length + 40);
    const snippet = `${start > 0 ? "…" : ""}${haystack.slice(start, end)}${end < haystack.length ? "…" : ""}`;
    return { slug: m.slug, name: m.name, snippet, rank };
  })
    .filter((r): r is NonNullable<typeof r> => r !== null)
    .sort((a, b) => b.rank - a.rank)
    .slice(0, limit);
  return { query, results };
}

export async function mockGetDiff(slug: string, from: number, to: number): Promise<DiffResponse> {
  await sleep(MOCK_LATENCY_MS);
  const mem = getFixtureMemory(slug);
  if (!mem) throw new Error(`memory not found: ${slug}`);
  const fromBody = bodyAtVersion(slug, from);
  const toBody = bodyAtVersion(slug, to);
  const diff =
    fromBody === toBody
      ? ""
      : `--- a/${slug}.md\n+++ b/${slug}.md\n@@ -1,1 +1,1 @@\n-${fromBody}\n+${toBody}\n`;
  return {
    slug,
    from_version: from,
    to_version: to,
    diff,
    from_provenance: mem.versions[from - 1]?.provenance ?? null,
    to_provenance: mem.versions[to - 1]?.provenance ?? null,
  };
}

export async function mockRevertPlan(slug: string, toVersion: number): Promise<RevertPlanResponse> {
  await sleep(MOCK_LATENCY_MS);
  const mem = getFixtureMemory(slug);
  if (!mem) throw new Error(`memory not found: ${slug}`);
  const currentBody = bodyAtVersion(slug, mem.current_version);
  const targetBody = bodyAtVersion(slug, toVersion);
  const diff =
    currentBody === targetBody
      ? ""
      : `--- a/${slug}.md\n+++ b/${slug}.md\n@@ -1,1 +1,1 @@\n-${currentBody}\n+${targetBody}\n`;
  return {
    plan_id: `plan-${slug}-${toVersion}-${Date.now().toString(36)}`,
    slug,
    current_version: mem.current_version,
    target_version: toVersion,
    diff,
    note: `This plan would revert "${mem.name}" from version ${mem.current_version} back to version ${toVersion}. Nothing has been written yet — review the diff before applying.`,
    created_at: new Date().toISOString(),
  };
}
