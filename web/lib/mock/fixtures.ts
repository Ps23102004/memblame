// Fictional demo data for memblame's mock mode.
//
// Everything here — names, bodies, diffs, session ids, citations, timestamps —
// is INVENTED for this demo. None of it is real memory content or real
// transcript excerpts. It models what an AI coding agent's memory system
// might plausibly store (project conventions, debugging fixes, user
// preferences, reference notes) so every screen has enough data to browse.

import type {
  Confidence,
  MemoryDetail,
  MemType,
  Provenance,
  ProvenanceMethod,
  SessionActivityEntry,
  Version,
} from "@/lib/types";

// --- deterministic fake-id helpers (not cryptographic, just demo filler) ---

function hash32(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hex(n: number, len: number): string {
  return n.toString(16).padStart(8, "0").slice(0, len);
}

function fakeUuid(seed: string): string {
  const a = hash32(seed + "a");
  const b = hash32(seed + "b");
  const c = hash32(seed + "c");
  const d = hash32(seed + "d");
  const e = hash32(seed + "e");
  const variant = (8 + (hash32(seed + "v") % 4)).toString(16);
  return `${hex(a, 8)}-${hex(b, 4)}-4${hex(c, 3)}-${variant}${hex(d, 3)}-${hex(e, 8)}${hex(hash32(seed + "f"), 4)}`;
}

function fakeHash(seed: string): string {
  return hex(hash32(seed + "1"), 8) + hex(hash32(seed + "2"), 8);
}

function sessionFile(sessionId: string): string {
  return `${sessionId}.jsonl`;
}

function daysAgoIso(days: number, hour = 14, minute = 30): string {
  const base = new Date("2026-08-21T09:00:00Z");
  base.setUTCDate(base.getUTCDate() - days);
  base.setUTCHours(hour, minute, 0, 0);
  return base.toISOString();
}

// A single-hunk unified diff between two short paragraph bodies. Our fixture
// bodies are one paragraph each, so a one-line replacement hunk is enough to
// feel like a real diff without needing a full line-diff algorithm.
function makeLineDiff(slug: string, oldBody: string, newBody: string): string {
  return `--- a/${slug}.md\n+++ b/${slug}.md\n@@ -1,1 +1,1 @@\n-${oldBody}\n+${newBody}\n`;
}

function prov(opts: {
  seed: string;
  status: "resolved" | "unresolved";
  method: ProvenanceMethod;
  daysAgo: number;
  confidence: Confidence;
  citationUser: string | null;
  citationAssistant: string | null;
  reason?: string | null;
}): Provenance {
  const hasSession = opts.status === "resolved" || opts.method !== "none";
  const sessionId = hasSession ? fakeUuid(opts.seed + "-session") : null;
  return {
    status: opts.status,
    method: opts.method,
    session_id: sessionId,
    session_file: sessionId ? sessionFile(sessionId) : null,
    turn_uuid: sessionId ? fakeUuid(opts.seed + "-turn") : null,
    timestamp: sessionId ? daysAgoIso(opts.daysAgo) : null,
    confidence: opts.confidence,
    citation_user: opts.citationUser,
    citation_assistant: opts.citationAssistant,
    reason: opts.reason ?? null,
  };
}

type VersionSpec = {
  daysAgo: number;
  body: string; // full body text as of this version
  provenance: Provenance;
};

type MemSpec = {
  slug: string;
  name: string;
  description: string;
  mem_type: MemType;
  firstSeenDaysAgo: number;
  versions: VersionSpec[];
  wikilinks_out: string[]; // target slugs; may point at slugs absent from MEM_SPECS (dangling)
};

const MEM_SPECS: MemSpec[] = [
  // ---- user preferences ----
  {
    slug: "user-pref-tabs-not-spaces",
    name: "User prefers tabs over spaces",
    description: "Formatting preference stated during the widget refactor session.",
    mem_type: "user",
    firstSeenDaysAgo: 46,
    wikilinks_out: ["project-widget-refactor"],
    versions: [
      {
        daysAgo: 46,
        body: "The user indents with tabs, not spaces, in every language. Do not run a formatter that rewrites existing tab indentation to spaces.",
        provenance: prov({
          seed: "tabs-v1",
          status: "resolved",
          method: "write_tool_match",
          daysAgo: 46,
          confidence: "high",
          citationUser: "no wait, use tabs, not spaces, I've said this before",
          citationAssistant: "Got it — switching the formatter config to tabs and remembering this preference.",
        }),
      },
      {
        daysAgo: 12,
        body: "The user indents with tabs, not spaces, in every language except YAML. Do not run a formatter that rewrites existing tab indentation to spaces.",
        provenance: prov({
          seed: "tabs-v2",
          status: "resolved",
          method: "edit_tool_match",
          daysAgo: 12,
          confidence: "high",
          citationUser: "YAML is the one exception, that has to stay 2-space, everything else tabs",
          citationAssistant: "Updating the memory to carve out a YAML exception.",
        }),
      },
    ],
  },
  {
    slug: "user-pref-dark-mode-editor",
    name: "User runs the editor in dark mode",
    description: "Cosmetic preference, noted once and never revisited.",
    mem_type: "user",
    firstSeenDaysAgo: 39,
    wikilinks_out: [],
    versions: [
      {
        daysAgo: 39,
        body: "The user's editor theme is dark. When generating screenshots or sample terminal output for docs, prefer a dark-background render if there's a choice.",
        provenance: prov({
          seed: "darkmode-v1",
          status: "resolved",
          method: "write_tool_match",
          daysAgo: 39,
          confidence: "medium",
          citationUser: "everything I run is dark theme, fyi, if it matters for the screenshots",
          citationAssistant: "Noted — I'll default any generated screenshots to a dark theme.",
        }),
      },
    ],
  },
  {
    slug: "user-pref-commit-message-style",
    name: "User wants imperative-mood commit subjects",
    description: "Style rule for commit message subjects, stated during a review.",
    mem_type: "user",
    firstSeenDaysAgo: 33,
    wikilinks_out: [],
    versions: [
      {
        daysAgo: 33,
        body: 'Commit subject lines should be imperative mood ("Fix retry loop", not "Fixed retry loop" or "Fixes retry loop"), under 60 characters, no trailing period.',
        provenance: prov({
          seed: "commitstyle-v1",
          status: "resolved",
          method: "write_tool_match",
          daysAgo: 33,
          confidence: "high",
          citationUser: 'imperative mood on commit subjects please, "fix" not "fixed"',
          citationAssistant: "Will do — imperative mood, under 60 chars, no trailing period.",
        }),
      },
    ],
  },
  {
    slug: "user-pref-no-emoji-in-code",
    name: "User dislikes emoji in code comments",
    description: "Preference against decorative emoji, first inferred, later confirmed directly.",
    mem_type: "user",
    firstSeenDaysAgo: 30,
    wikilinks_out: ["project-onboarding-flow-redesign"],
    versions: [
      {
        daysAgo: 30,
        body: "The user appears to remove emoji from log output based on an observed diff; unconfirmed whether this extends to comments or commit messages.",
        provenance: prov({
          seed: "noemoji-v1",
          status: "unresolved",
          method: "none",
          daysAgo: 30,
          confidence: null,
          citationUser: null,
          citationAssistant: null,
          reason:
            "Inferred from a diff where the user stripped emoji from log lines, but no matching chat turn was found in the indexed sessions for that time window.",
        }),
      },
      {
        daysAgo: 21,
        body: "Do not add emoji to code comments or log output. Plain text preferred; not yet confirmed for commit messages.",
        provenance: prov({
          seed: "noemoji-v2",
          status: "resolved",
          method: "text_similarity",
          daysAgo: 21,
          confidence: "medium",
          citationUser: "yeah please skip the emoji in comments and logs, plain text is fine",
          citationAssistant: "Updating the memory — no emoji in comments or log output.",
        }),
      },
      {
        daysAgo: 9,
        body: "Do not add emoji to code comments, commit messages, or log output. Plain text only. Confirmed directly after an initial guess based on removed emoji in a diff.",
        provenance: prov({
          seed: "noemoji-v3",
          status: "resolved",
          method: "edit_tool_match",
          daysAgo: 9,
          confidence: "high",
          citationUser: "same goes for commit messages too, no emoji anywhere in the repo",
          citationAssistant: "Extending the rule to commit messages as well.",
        }),
      },
    ],
  },

  // ---- feedback ----
  {
    slug: "feedback-avoid-nested-ternaries",
    name: "Avoid nested ternary expressions",
    description: "Code review feedback about readability of conditional logic.",
    mem_type: "feedback",
    firstSeenDaysAgo: 27,
    wikilinks_out: [],
    versions: [
      {
        daysAgo: 27,
        body: "Reviewer feedback: nested ternary expressions were flagged twice as hard to read. Prefer an early return, a small lookup table, or an if/else chain instead.",
        provenance: prov({
          seed: "ternaries-v1",
          status: "unresolved",
          method: "none",
          daysAgo: 27,
          confidence: null,
          citationUser: null,
          citationAssistant: null,
          reason:
            "This memory was created by a bulk backfill import; the originating session log has since been rotated out of the index.",
        }),
      },
    ],
  },
  {
    slug: "feedback-prefer-early-returns",
    name: "Prefer early returns over deep nesting",
    description: "Recurring review comment about guard clauses.",
    mem_type: "feedback",
    firstSeenDaysAgo: 25,
    wikilinks_out: ["project-widget-refactor"],
    versions: [
      {
        daysAgo: 25,
        body: "Reviewer prefers guard clauses / early returns over nested if-blocks.",
        provenance: prov({
          seed: "earlyreturn-v1",
          status: "resolved",
          method: "write_tool_match",
          daysAgo: 25,
          confidence: "high",
          citationUser: "can you flip this to a guard clause instead of nesting three ifs deep",
          citationAssistant: "Refactored to early returns, and I'll keep this pattern in mind going forward.",
        }),
      },
      {
        daysAgo: 6,
        body: "Reviewer prefers guard clauses / early returns at the top of a function over wrapping the whole body in nested if-blocks. Applies especially to validation logic.",
        provenance: prov({
          seed: "earlyreturn-v2",
          status: "resolved",
          method: "text_similarity",
          daysAgo: 6,
          confidence: "medium",
          citationUser: "same thing again in the validator — this is basically always about validation code for you",
          citationAssistant: "Sharpening the memory to call out validation logic specifically.",
        }),
      },
    ],
  },
  {
    slug: "feedback-explain-before-refactor",
    name: "Explain the plan before large refactors",
    description: "Feedback about process: describe intent before touching many files.",
    mem_type: "feedback",
    firstSeenDaysAgo: 24,
    wikilinks_out: ["project-widget-refactor"],
    versions: [
      {
        daysAgo: 24,
        body: "Before a large refactor, post a short plan and wait for a thumbs up.",
        provenance: prov({
          seed: "explainplan-v1",
          status: "resolved",
          method: "write_tool_match",
          daysAgo: 24,
          confidence: "high",
          citationUser: "next time you're about to touch a dozen files, tell me the plan first",
          citationAssistant: "Understood — I'll post a short plan before wide-reaching refactors.",
        }),
      },
      {
        daysAgo: 20,
        body: "Before a refactor that touches more than ~5 files, post a short plan (what changes, why) and wait for a thumbs up.",
        provenance: prov({
          seed: "explainplan-v2",
          status: "resolved",
          method: "edit_tool_match",
          daysAgo: 20,
          confidence: "high",
          citationUser: "let's put a number on it, like 5+ files, so it's not ambiguous",
          citationAssistant: "Adding a concrete threshold: more than 5 files.",
        }),
      },
      {
        daysAgo: 3,
        body: "Before a refactor that touches more than ~5 files, post a short plan (what changes, why, expected risk) and wait for a thumbs up. Small fixes don't need this.",
        provenance: prov({
          seed: "explainplan-v3",
          status: "resolved",
          method: "edit_tool_match",
          daysAgo: 3,
          confidence: "high",
          citationUser: "also mention the risk level, and obviously this doesn't apply to a one-line fix",
          citationAssistant: "Added expected-risk to the plan format and exempted small fixes.",
        }),
      },
    ],
  },
  {
    slug: "feedback-test-coverage-expectation",
    name: "New parsers need a malformed-input test",
    description: "Standing expectation raised after a parser shipped without edge-case tests.",
    mem_type: "feedback",
    firstSeenDaysAgo: 18,
    wikilinks_out: ["project-search-index-rebuild"],
    versions: [
      {
        daysAgo: 18,
        body: "Any new parser or format reader should ship with at least one test for malformed/truncated input, not just the happy path.",
        provenance: prov({
          seed: "malformedtest-v1",
          status: "resolved",
          method: "write_tool_match",
          daysAgo: 18,
          confidence: "high",
          citationUser: "this parser has zero tests for garbage input, that's how we got the crash last week",
          citationAssistant: "Adding a malformed-input test now, and I'll make this a standing habit for new parsers.",
        }),
      },
    ],
  },

  // ---- project ----
  {
    slug: "project-widget-refactor",
    name: "Widget component refactor",
    description: "Splitting the monolithic Widget component into smaller pieces.",
    mem_type: "project",
    firstSeenDaysAgo: 46,
    wikilinks_out: ["reference-deploy-runbook"],
    versions: [
      {
        daysAgo: 46,
        body: "The legacy Widget component is being split into WidgetShell and WidgetBody.",
        provenance: prov({
          seed: "widget-v1",
          status: "resolved",
          method: "write_tool_match",
          daysAgo: 46,
          confidence: "high",
          citationUser: "let's start breaking up the Widget component, it's way too big",
          citationAssistant: "Starting the split — pulling out WidgetShell first as the outer layout piece.",
        }),
      },
      {
        daysAgo: 34,
        body: "The legacy Widget component (previously ~900 lines) is being split into WidgetShell, WidgetBody, and WidgetFooter. State lives in a small useWidgetState hook.",
        provenance: prov({
          seed: "widget-v2",
          status: "resolved",
          method: "edit_tool_match",
          daysAgo: 34,
          confidence: "high",
          citationUser: "footer needs its own piece too, and let's centralize the state in one hook",
          citationAssistant: "Adding WidgetFooter and introducing useWidgetState to hold the shared state.",
        }),
      },
      {
        daysAgo: 25,
        body: "The legacy Widget component (previously ~900 lines) is being split into WidgetShell, WidgetBody, and WidgetFooter. State lives in a small useWidgetState hook. Migration is being done incrementally, one call site at a time.",
        provenance: prov({
          seed: "widget-v3",
          status: "resolved",
          method: "text_similarity",
          daysAgo: 25,
          confidence: "medium",
          citationUser: "don't do a big-bang swap, migrate callers one at a time so we can bail out if something breaks",
          citationAssistant: "Switching to an incremental, call-site-by-call-site migration plan.",
        }),
      },
      {
        daysAgo: 11,
        body: "The legacy Widget component (previously ~900 lines) is being split into WidgetShell, WidgetBody, and WidgetFooter. State lives in a small useWidgetState hook. Migration is being done incrementally, one call site at a time, behind the existing public props API so callers don't need to change yet.",
        provenance: prov({
          seed: "widget-v4",
          status: "resolved",
          method: "edit_tool_match",
          daysAgo: 11,
          confidence: "high",
          citationUser: "keep the old props API stable during this, I don't want every call site touched right now",
          citationAssistant: "Keeping the public props API unchanged for the duration of the migration.",
        }),
      },
    ],
  },
  {
    slug: "project-auth-service-migration",
    name: "Auth service migration to session tokens",
    description: "Moving off long-lived API keys toward short-lived session tokens.",
    mem_type: "project",
    firstSeenDaysAgo: 29,
    wikilinks_out: ["project-widget-refactor", "reference-oauth-provider-catalog"],
    versions: [
      {
        daysAgo: 29,
        body: "The auth service is migrating away from long-lived API keys.",
        provenance: prov({
          seed: "authmigrate-v1",
          status: "unresolved",
          method: "none",
          daysAgo: 29,
          confidence: null,
          citationUser: null,
          citationAssistant: null,
          reason: "Created from a design doc pasted into the session; the paste event isn't a tool call the resolver can match to a turn.",
        }),
      },
      {
        daysAgo: 22,
        body: "The auth service is migrating from long-lived API keys to short-lived (15 min) session tokens with silent refresh.",
        provenance: prov({
          seed: "authmigrate-v2",
          status: "resolved",
          method: "edit_tool_match",
          daysAgo: 22,
          confidence: "high",
          citationUser: "tokens should be short-lived, 15 minutes, with silent refresh in the background",
          citationAssistant: "Recording the 15-minute expiry and silent refresh detail.",
        }),
      },
      {
        daysAgo: 14,
        body: "The auth service is migrating from long-lived API keys to short-lived (15 min) session tokens with silent refresh. Legacy API keys stay valid until the deprecation date but new integrations should use tokens.",
        provenance: prov({
          seed: "authmigrate-v3",
          status: "resolved",
          method: "write_tool_match",
          daysAgo: 14,
          confidence: "high",
          citationUser: "don't break existing integrations, old keys keep working until the deprecation date, just steer new stuff to tokens",
          citationAssistant: "Noting that legacy keys remain valid until deprecation; only new integrations require tokens.",
        }),
      },
      {
        daysAgo: 4,
        body: "The auth service is migrating from long-lived API keys to short-lived (15 min) session tokens with silent refresh. Legacy API keys stay valid until the deprecation date but new integrations should use tokens. The `oauth-provider-catalog` reference used earlier in planning does not exist yet in the memory store — that reference is currently dangling.",
        provenance: prov({
          seed: "authmigrate-v4",
          status: "resolved",
          method: "edit_tool_match",
          daysAgo: 4,
          confidence: "medium",
          citationUser: "did we ever actually write up the oauth provider catalog doc? I don't think that landed",
          citationAssistant: "Flagging that the oauth-provider-catalog reference doesn't exist yet — the link is dangling until it's written.",
        }),
      },
    ],
  },
  {
    slug: "project-api-rate-limit-fix",
    name: "Fixed burst rate-limit false positives",
    description: "Debugging note on a rate limiter that punished legitimate retries.",
    mem_type: "project",
    firstSeenDaysAgo: 15,
    wikilinks_out: ["reference-error-code-glossary"],
    versions: [
      {
        daysAgo: 15,
        body: "The token-bucket rate limiter was counting a client's exponential-backoff retries against the same bucket as the original request, tripping the limit on flaky connections. Fix: tag retried requests with the original request id and exempt same-id retries from the bucket for a 2s window.",
        provenance: prov({
          seed: "ratelimit-v1",
          status: "unresolved",
          method: "none",
          daysAgo: 15,
          confidence: null,
          citationUser: null,
          citationAssistant: null,
          reason:
            "A matching session was found but its timestamp falls 40 minutes outside the tool-call correlation window, below the resolver's minimum confidence threshold.",
        }),
      },
    ],
  },
  {
    slug: "project-database-schema-v2",
    name: "Database schema v2: soft deletes",
    description: "Adding soft-delete columns instead of hard-deleting rows.",
    mem_type: "project",
    firstSeenDaysAgo: 20,
    wikilinks_out: ["reference-graphql-schema-notes"],
    versions: [
      {
        daysAgo: 20,
        body: "Schema v2 adds a `deleted_at` timestamp column to `memories` and `sessions` instead of hard-deleting rows.",
        provenance: prov({
          seed: "schemav2-v1",
          status: "resolved",
          method: "write_tool_match",
          daysAgo: 20,
          confidence: "high",
          citationUser: "let's do soft deletes on memories and sessions, add a deleted_at column",
          citationAssistant: "Adding the deleted_at column and a filtered view for both tables.",
        }),
      },
      {
        daysAgo: 13,
        body: "Schema v2 adds a `deleted_at` timestamp column to `memories` and `sessions` instead of hard-deleting rows. Queries default to filtering `deleted_at IS NULL` via a shared view.",
        provenance: prov({
          seed: "schemav2-v2",
          status: "resolved",
          method: "edit_tool_match",
          daysAgo: 13,
          confidence: "high",
          citationUser: "make sure every query filters those out by default, wrap it in a view so nobody forgets",
          citationAssistant: "Adding a shared view that filters deleted_at IS NULL by default.",
        }),
      },
      {
        daysAgo: 5,
        body: "Schema v2 adds a `deleted_at` timestamp column to `memories` and `sessions` instead of hard-deleting rows. Queries default to filtering `deleted_at IS NULL` via a shared view. A background job hard-deletes rows older than 90 days past their soft-delete date.",
        provenance: prov({
          seed: "schemav2-v3",
          status: "resolved",
          method: "write_tool_match",
          daysAgo: 5,
          confidence: "high",
          citationUser: "we still need actual cleanup eventually, add a 90-day hard-delete job",
          citationAssistant: "Adding a background job that hard-deletes rows 90 days past their soft-delete date.",
        }),
      },
    ],
  },
  {
    slug: "project-onboarding-flow-redesign",
    name: "Onboarding flow redesign",
    description: "Collapsing a 6-step onboarding wizard into 3 steps.",
    mem_type: "project",
    firstSeenDaysAgo: 17,
    wikilinks_out: ["project-auth-service-migration"],
    versions: [
      {
        daysAgo: 17,
        body: "The onboarding wizard is being collapsed from 6 steps to 3: account basics, workspace setup, and first-import.",
        provenance: prov({
          seed: "onboarding-v1",
          status: "resolved",
          method: "write_tool_match",
          daysAgo: 17,
          confidence: "high",
          citationUser: "six steps is way too many, people are dropping off by step 3",
          citationAssistant: "Collapsing this down to three steps: account, workspace, first-import.",
        }),
      },
      {
        daysAgo: 8,
        body: "The onboarding wizard is being collapsed from 6 steps to 3: account basics, workspace setup, and first-import. Steps that were optional (theme picker, notification prefs) moved to a post-onboarding settings prompt instead of blocking the funnel.",
        provenance: prov({
          seed: "onboarding-v2",
          status: "resolved",
          method: "edit_tool_match",
          daysAgo: 8,
          confidence: "high",
          citationUser: "the theme picker and notification step don't need to block anything, push those to settings",
          citationAssistant: "Moving theme picker and notification prefs to a post-onboarding settings prompt.",
        }),
      },
    ],
  },
  {
    slug: "project-search-index-rebuild",
    name: "Search index rebuild after ranking regression",
    description: "Rebuilding the search index after a stale-token bug.",
    mem_type: "project",
    firstSeenDaysAgo: 16,
    wikilinks_out: ["project-database-schema-v2"],
    versions: [
      {
        daysAgo: 16,
        body: "The search index needed a full rebuild after a bug left stale tokens in place after memory edits, causing old content to still rank in results.",
        provenance: prov({
          seed: "searchrebuild-v1",
          status: "resolved",
          method: "write_tool_match",
          daysAgo: 16,
          confidence: "high",
          citationUser: "search is returning stuff that was edited weeks ago, like the index never updated",
          citationAssistant: "Found it — stale tokens weren't cleared on edit. Rebuilding the index now.",
        }),
      },
      {
        daysAgo: 7,
        body: "The search index needed a full rebuild after a bug left stale tokens in place after memory edits, causing old content to still rank in results. The rebuild also switched to incremental re-indexing on every ingest instead of a nightly batch job.",
        provenance: prov({
          seed: "searchrebuild-v2",
          status: "resolved",
          method: "edit_tool_match",
          daysAgo: 7,
          confidence: "high",
          citationUser: "while we're in there, let's just re-index on every ingest instead of waiting for the nightly batch",
          citationAssistant: "Switching to incremental re-indexing on every ingest.",
        }),
      },
    ],
  },

  // ---- reference ----
  {
    slug: "reference-graphql-schema-notes",
    name: "GraphQL schema conventions",
    description: "House style for naming and nullability in the GraphQL schema.",
    mem_type: "reference",
    firstSeenDaysAgo: 19,
    wikilinks_out: [],
    versions: [
      {
        daysAgo: 19,
        body: "Field names are camelCase, types are PascalCase. Nullable-by-default: a field is only non-null if the resolver can guarantee it never throws. Connections follow the standard `edges { node }` + `pageInfo` shape.",
        provenance: prov({
          seed: "graphqlnotes-v1",
          status: "resolved",
          method: "write_tool_match",
          daysAgo: 19,
          confidence: "high",
          citationUser: "let's write down the schema conventions so we stop relitigating nullability every PR",
          citationAssistant: "Writing up the naming and nullability conventions as a reference doc.",
        }),
      },
    ],
  },
  {
    slug: "reference-deploy-runbook",
    name: "Deploy runbook",
    description: "Step-by-step production deploy and rollback procedure.",
    mem_type: "reference",
    firstSeenDaysAgo: 23,
    wikilinks_out: [],
    versions: [
      {
        daysAgo: 23,
        body: "Deploy order: run migrations, deploy the API behind the feature flag, deploy the web app, then flip the flag.",
        provenance: prov({
          seed: "runbook-v1",
          status: "resolved",
          method: "write_tool_match",
          daysAgo: 23,
          confidence: "high",
          citationUser: "write down the deploy order before someone does it wrong at 2am",
          citationAssistant: "Documenting the deploy and rollback order as a runbook.",
        }),
      },
      {
        daysAgo: 10,
        body: "Deploy order: run migrations, deploy the API behind the feature flag, deploy the web app, then flip the flag. Rollback: flip the flag off first, then redeploy the previous API tag — never roll back migrations automatically.",
        provenance: prov({
          seed: "runbook-v2",
          status: "resolved",
          method: "edit_tool_match",
          daysAgo: 10,
          confidence: "high",
          citationUser: "add the rollback steps too, and never auto-rollback migrations, that's how we lost data last time",
          citationAssistant: "Adding rollback steps, with an explicit note against auto-rolling-back migrations.",
        }),
      },
    ],
  },
  {
    slug: "reference-error-code-glossary",
    name: "Internal error code glossary",
    description: "What each internal error code means and which service raises it.",
    mem_type: "reference",
    firstSeenDaysAgo: 14,
    wikilinks_out: [],
    versions: [
      {
        daysAgo: 14,
        body: "E1xxx: auth service. E2xxx: rate limiter. E3xxx: search index. E4xxx: ingest pipeline. Codes are stable across releases; a retired code is never reused for a different meaning.",
        provenance: prov({
          seed: "errorglossary-v1",
          status: "resolved",
          method: "write_tool_match",
          daysAgo: 14,
          confidence: "high",
          citationUser: "can we get a one-pager of what E1xxx vs E3xxx actually means, I keep forgetting",
          citationAssistant: "Writing up the error code ranges by owning service.",
        }),
      },
    ],
  },
  {
    slug: "reference-testing-conventions",
    name: "Testing conventions",
    description: "House rules for test file naming and fixture location.",
    mem_type: "reference",
    firstSeenDaysAgo: 41,
    wikilinks_out: [],
    versions: [
      {
        daysAgo: 41,
        body: "Test files live next to the code they test as `*.test.ts`. Shared fixtures live in `test/fixtures`, never inline-duplicated across files. Prefer one assertion concept per test; multiple `expect` calls checking the same concept are fine.",
        provenance: prov({
          seed: "testconventions-v1",
          status: "unresolved",
          method: "none",
          daysAgo: 41,
          confidence: null,
          citationUser: null,
          citationAssistant: null,
          reason: "Imported from an older memory store during migration; the original authoring session was never logged in this system.",
        }),
      },
    ],
  },
];

function buildVersions(slug: string, specs: VersionSpec[]): Version[] {
  return specs.map((v, i) => ({
    version_num: i + 1,
    content_hash: fakeHash(`${slug}-v${i + 1}`),
    ingested_at: daysAgoIso(v.daysAgo),
    source_modified: daysAgoIso(v.daysAgo, 14, 2),
    diff: i === 0 ? null : makeLineDiff(slug, specs[i - 1].body, v.body),
    provenance: v.provenance,
  }));
}

function sessionActivityFor(spec: MemSpec): SessionActivityEntry[] {
  const originSeed = `${spec.slug}-v1-session`;
  const entries: SessionActivityEntry[] = [
    { ts: daysAgoIso(spec.firstSeenDaysAgo, 14, 28), tool: "Write", uuid: fakeUuid(originSeed + "-write") },
  ];
  if (spec.versions.length > 1) {
    entries.push({ ts: daysAgoIso(spec.firstSeenDaysAgo, 14, 33), tool: "Edit", uuid: fakeUuid(originSeed + "-edit") });
  }
  return entries;
}

export type FixtureMemory = MemoryDetail & { session_activity: SessionActivityEntry[] };

const bySlug = new Map<string, FixtureMemory>();
const allSlugs = new Set(MEM_SPECS.map((m) => m.slug));

for (const spec of MEM_SPECS) {
  const versions = buildVersions(spec.slug, spec.versions);
  const current = versions[versions.length - 1];
  bySlug.set(spec.slug, {
    slug: spec.slug,
    name: spec.name,
    description: spec.description,
    mem_type: spec.mem_type,
    origin_session_id: versions[0].provenance?.session_id ?? null,
    source_modified: current.source_modified,
    first_seen_at: daysAgoIso(spec.firstSeenDaysAgo),
    last_ingested_at: current.ingested_at,
    body: spec.versions[spec.versions.length - 1].body,
    current_version: versions.length,
    versions,
    wikilinks_out: spec.wikilinks_out.map((target) => ({ target_slug: target, resolved: allSlugs.has(target) })),
    wikilinks_in: [],
    session_activity: sessionActivityFor(spec),
  });
}

// second pass: fill wikilinks_in now that every memory exists
for (const mem of bySlug.values()) {
  for (const link of mem.wikilinks_out) {
    if (link.resolved) {
      bySlug.get(link.target_slug)?.wikilinks_in.push({ source_slug: mem.slug });
    }
  }
}

export const FIXTURE_MEMORIES: FixtureMemory[] = MEM_SPECS.map((s) => bySlug.get(s.slug)!);

export function getFixtureMemory(slug: string): FixtureMemory | undefined {
  return bySlug.get(slug);
}

export function bodyAtVersion(slug: string, versionNum: number): string {
  const mem = bySlug.get(slug);
  if (!mem) return "";
  const spec = MEM_SPECS.find((s) => s.slug === slug)!;
  const idx = Math.min(Math.max(versionNum - 1, 0), spec.versions.length - 1);
  return spec.versions[idx].body;
}
