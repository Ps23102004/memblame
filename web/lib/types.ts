// TypeScript types matching the memblame backend API contract exactly.
// Keep this file in sync with the contract in the project spec — the backend
// (built separately in Python/FastAPI) implements exactly this shape.

export type MemType = "user" | "feedback" | "project" | "reference";

export type ProvenanceStatus = "resolved" | "unresolved";

export type ProvenanceMethod =
  | "write_tool_match"
  | "edit_tool_match"
  | "text_similarity"
  | "none";

export type Confidence = "high" | "medium" | "low" | null;

export type Provenance = {
  status: ProvenanceStatus;
  method: ProvenanceMethod;
  session_id: string | null;
  session_file: string | null;
  turn_uuid: string | null;
  timestamp: string | null;
  confidence: Confidence;
  citation_user: string | null;
  citation_assistant: string | null;
  reason: string | null;
} | null;

export type MemorySummary = {
  slug: string;
  name: string;
  description: string;
  mem_type: MemType;
  origin_session_id: string | null;
  source_modified: string;
  first_seen_at: string;
  last_ingested_at: string;
  version_count: number;
  provenance_status: ProvenanceStatus;
  links_out: number;
  links_in: number;
};

export type MemoriesResponse = {
  total: number;
  items: MemorySummary[];
};

export type Version = {
  version_num: number;
  content_hash: string;
  ingested_at: string;
  source_modified: string;
  diff: string | null;
  provenance: Provenance;
};

export type WikilinkOut = { target_slug: string; resolved: boolean };
export type WikilinkIn = { source_slug: string };

export type MemoryDetail = {
  slug: string;
  name: string;
  description: string;
  mem_type: MemType;
  origin_session_id: string | null;
  source_modified: string;
  first_seen_at: string;
  last_ingested_at: string;
  body: string;
  current_version: number;
  versions: Version[];
  wikilinks_out: WikilinkOut[];
  wikilinks_in: WikilinkIn[];
};

export type SessionActivityEntry = {
  ts: string;
  tool: "Write" | "Edit";
  uuid: string;
};

export type BlameOrigin = (Provenance & { session_activity: SessionActivityEntry[] }) | null;

export type BlameVersion = {
  version_num: number;
  ingested_at: string;
  diff: string | null;
  provenance: Provenance;
};

export type BlameResponse = {
  slug: string;
  origin: BlameOrigin;
  versions: BlameVersion[];
};

export type TimelineDay = { date: string; created: number; modified: number };
export type TimelineMemory = {
  slug: string;
  first_seen_at: string;
  last_ingested_at: string;
  mem_type: string;
};

export type TimelineResponse = {
  by_day: TimelineDay[];
  memories: TimelineMemory[];
};

export type GraphNode = { slug: string; mem_type: string; in_degree: number; out_degree: number };
export type GraphEdge = { source: string; target: string; resolved: boolean };
export type GraphDangling = { source: string; target: string };

export type GraphResponse = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  orphans: string[];
  hubs: string[];
  dangling: GraphDangling[];
};

export type SearchResult = { slug: string; name: string; snippet: string; rank: number };
export type SearchResponse = { query: string; results: SearchResult[] };

export type DiffResponse = {
  slug: string;
  from_version: number;
  to_version: number;
  diff: string;
  from_provenance: Provenance;
  to_provenance: Provenance;
};

export type RevertPlanRequest = { slug: string; to_version: number };
export type RevertPlanResponse = {
  plan_id: string;
  slug: string;
  current_version: number;
  target_version: number;
  diff: string;
  note: string;
  created_at: string;
};

export type HealthResponse = {
  status: "ok";
  memory_count: number;
  unresolved_count: number;
  db_path: string;
};

export type ApiError = { error: string };
