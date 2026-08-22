// API client for the memblame backend.
//
// Mock mode: set NEXT_PUBLIC_MOCK=1 (this is the default when the env var is
// unset at all, so the app works out of the box without a .env file) to read
// every response from the local fixtures in lib/mock instead of the network.
// This is how the app is meant to be demoed/reviewed day to day.
//
// Live mode: set NEXT_PUBLIC_MOCK=0 to fetch from NEXT_PUBLIC_API_BASE
// (defaults to http://127.0.0.1:8842/api) against the real FastAPI backend.

import type {
  BlameResponse,
  DiffResponse,
  GraphResponse,
  HealthResponse,
  MemoriesResponse,
  MemoryDetail,
  MemType,
  RevertPlanResponse,
  SearchResponse,
  TimelineResponse,
} from "@/lib/types";
import {
  mockGetBlame,
  mockGetDiff,
  mockGetGraph,
  mockGetHealth,
  mockGetMemory,
  mockGetTimeline,
  mockListMemories,
  mockRevertPlan,
  mockSearch,
} from "@/lib/mock/client";

export const IS_MOCK = process.env.NEXT_PUBLIC_MOCK !== "0";
const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://127.0.0.1:8842/api";

async function liveFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new Error(`Could not reach the memblame backend at ${API_BASE}. Is it running?`);
  }
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) message = body.error;
    } catch {
      // response wasn't JSON — fall back to statusText
    }
    throw new Error(message || `Request to ${path} failed with ${res.status}`);
  }
  return res.json() as Promise<T>;
}

function qs(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const s = search.toString();
  return s ? `?${s}` : "";
}

export const api = {
  getHealth: (): Promise<HealthResponse> => (IS_MOCK ? mockGetHealth() : liveFetch("/health")),

  listMemories: (params: { query?: string; type?: MemType; limit?: number; offset?: number } = {}): Promise<MemoriesResponse> =>
    IS_MOCK ? mockListMemories(params) : liveFetch(`/memories${qs(params)}`),

  getMemory: (slug: string): Promise<MemoryDetail> =>
    IS_MOCK ? mockGetMemory(slug) : liveFetch(`/memories/${encodeURIComponent(slug)}`),

  getBlame: (slug: string): Promise<BlameResponse> =>
    IS_MOCK ? mockGetBlame(slug) : liveFetch(`/memories/${encodeURIComponent(slug)}/blame`),

  getTimeline: (): Promise<TimelineResponse> => (IS_MOCK ? mockGetTimeline() : liveFetch("/timeline")),

  getGraph: (): Promise<GraphResponse> => (IS_MOCK ? mockGetGraph() : liveFetch("/graph")),

  search: (q: string, limit?: number): Promise<SearchResponse> =>
    IS_MOCK ? mockSearch(q, limit) : liveFetch(`/search${qs({ q, limit })}`),

  getDiff: (slug: string, from: number, to: number): Promise<DiffResponse> =>
    IS_MOCK ? mockGetDiff(slug, from, to) : liveFetch(`/diff${qs({ slug, from, to })}`),

  revertPlan: (slug: string, toVersion: number): Promise<RevertPlanResponse> =>
    IS_MOCK
      ? mockRevertPlan(slug, toVersion)
      : liveFetch("/revert-plan", { method: "POST", body: JSON.stringify({ slug, to_version: toVersion }) }),
};
