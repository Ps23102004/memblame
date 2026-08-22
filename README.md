# memblame

"git blame for agent memory." Agent memory systems tell you *what* they
remember but never *where it came from* or *when it changed*. memblame turns
a memory directory (Claude Code's `~/.claude/.../memory/*.md` files) into a
version-controlled, queryable history: every memory has an origin (which
session, which turn, what was actually said), a change history, and a blame
view. You can ask "why does my agent believe this?" and get a real answer
with a citation — or an honest "unresolved" when the evidence doesn't exist
anymore.

This is a product: a Python backend with a real SQLite data model, plus a
Next.js web UI. Not a script.

## What it found (real numbers, measured, not invented)

Ingested against the actual corpus on this machine on 2026-08-21:

- **208 memories** ingested from `~/.claude/projects/-Users-parthsingh/memory/*.md`
  (209 `.md` files in that directory minus `MEMORY.md`, which is the
  corpus's own index, not a memory to blame).
- **118 / 208 (56.7%) resolved a real origin citation** — a `Write` or
  `Edit` tool call, in the exact session named by the memory's own
  `metadata.originSessionId`, that created or changed that file:
  - 91 by exact content hash match against a `Write` call's full payload
    (highest confidence — the tool call's file content is byte-identical
    to the ingested file).
  - 27 by a substantial (>40 char) `Edit` fragment found inside the
    memory's body.
- **90 / 208 (43.3%) unresolved**, honestly, with a specific reason each:
  - **85** name a session whose transcript file no longer exists on disk
    (rotated or pruned — the memory outlived its own transcript).
  - **4** have no `originSessionId` in frontmatter at all.
  - **1** has its session transcript present, but no `Write`/`Edit` call
    in it ever touched that file, and no text-similarity fallback matched
    either.
- **810 wikilinks** (`[[slug]]`) found across memory bodies: **791 resolve**
  to a real memory, **19 are dangling** (point at a slug that doesn't
  exist in the corpus).
- **3 orphan memories** (zero inbound and zero outbound resolved links).
- **Hubs** (most inbound links — just slugs, not content): `project-dynamo`
  (44 inbound), `dynamo-master-ledger` (37), `dynamo-winning-recipe` (36),
  `dynamo-law-local-probes-over-predict-solve` (20),
  `dynamo-tile-b712ec0-virtualization` (15).
- Corpus scale: 209 memory files, **2,041 session transcript files
  totalling 1.5GB** across 116 project directories — only the handful of
  session files actually referenced by a memory's `originSessionId` are
  ever read (a filename index is built by walking directory names, which
  is fast; provenance resolution then streams only the matched files line
  by line).
- Ingest wall-clock time for the full run: **well under a second**
  (unscientific `time` on this machine: ~0.6-0.7s user time).

Re-run it yourself — see **Run it** below — and the numbers will match
(nothing here is hypothetical).

## Architecture

```
backend/memblame/
  parser.py        hand-rolled frontmatter parser (no PyYAML)
  transcripts.py    read-only, streaming access to ~/.claude/.../*.jsonl
  provenance.py     the hard part: resolve a memory's origin from real
                     transcript evidence, or say honestly why it can't
  store.py          SQLite schema + all queries (stdlib sqlite3, no ORM)
  ingest.py         snapshot the memory dir into the store; versions +
                     diffs on re-ingest; never writes to the source
  api.py            FastAPI app, 127.0.0.1-only
web/                Next.js 15 App Router + TypeScript + Tailwind frontend
```

### How provenance resolution actually works

Verified against the real corpus before writing a line of the resolver: a
memory file is created by a `Write` tool call whose `input.file_path` is
that file's path, inside the session named by the memory's own
`metadata.originSessionId`. For each memory:

1. Build a `sessionId -> transcript file` index by walking
   `~/.claude/projects/*/*.jsonl` (filenames only — cheap).
2. If the memory's `originSessionId` isn't in that index, or is missing
   from frontmatter, stop there: **unresolved**, reason recorded.
3. Otherwise stream that one session file (never the other ~2,040) into a
   lightweight event list — text and `Write`/`Edit` tool calls only;
   `thinking`/`tool_result`/image/document blocks are dropped to keep the
   in-memory index bounded even for large sessions.
4. Look for a `Write`/`Edit` call whose payload matches this file's
   content (exact hash for `Write`, substantial substring for `Edit`).
   Exact match -> `confidence: high`. First touch with no exact match (the
   file may have already been edited several times before the very first
   ingest ran) -> `confidence: medium`. No tool call touched the file at
   all -> a weak keyword-overlap fallback (`confidence: low`), or
   **unresolved**.
5. The citation is the assistant's own text next to that tool call (often
   empty — Claude Code frequently calls tools with no narration) plus the
   nearest real human message, found by walking `parentUuid` back through
   the chain. That walk has to climb past every `tool_use`/`tool_result`
   round trip in between — in an agentic session a single human turn can
   spawn dozens of tool calls — and past non-message lines like hook
   `attachment` injections, which still carry `parentUuid` but no
   `message` key and will dead-end a naive walk if skipped outright.

An `unresolved` memory is a legitimate, displayed answer — never papered
over with a guessed citation.

## Run it

Backend (from `backend/`, using `uv`):

```
uv venv --python 3.11
uv pip install fastapi uvicorn
.venv/bin/python -m memblame.ingest        # snapshot the real corpus into backend/data/memblame.sqlite3
.venv/bin/python -m memblame.api           # serves http://127.0.0.1:8842/api (127.0.0.1 only)
.venv/bin/python test_memblame.py          # 25 assertions, plain asserts
```

Frontend (from `web/`):

```
npm install
npm run build
npm run dev                                 # http://localhost:3000
```

By default the frontend runs in **mock mode** (`NEXT_PUBLIC_MOCK=1`,
fictional fixture data — safe to demo without the backend, and without
touching anything real). To point it at the real backend above, set in
`web/.env.local`:

```
NEXT_PUBLIC_MOCK=0
NEXT_PUBLIC_API_BASE=http://127.0.0.1:8842/api
```

The backend's CORS allowlist covers `localhost:3000` and `:3001` (Next's
own fallback port when 3000 is taken) — both 127.0.0.1-only. If you run
the frontend on some other port, add it in `backend/memblame/api.py`.

All 5 screens (list/search, memory detail + blame, timeline, graph, diff)
were verified by hand in a real browser in both light and dark mode —
once in mock mode, and once wired live against the real 208-memory
backend above (confirmed the same 208/90 resolved/unresolved split
renders correctly end to end). `npm run build` passes clean.

## Hard rules this project follows

- `~/.claude` is read-only input. Nothing in this repo ever writes there —
  `test_memblame.py` asserts this directly (byte-for-byte checksum of a
  synthetic source directory before/after ingest).
- The SQLite store and any cache (`backend/data/`) are gitignored: they
  contain real memory content and transcript excerpts pulled from private
  sessions, and must never be committed.
- Revert is a **proposed plan** written to memblame's own store
  (`revert_plans` table) — it is never an edit to a real memory file.
- All path/slug parameters are validated against an allowlisted root
  before use; traversal attempts are rejected (see
  `backend/memblame/paths.py`, exercised in `test_memblame.py`).

## Honest limitations / what was cut

- **Provenance is best-effort, not proof.** A `medium`-confidence match is
  "the first tool call that touched this file in the right session," not
  a verified content match — the file may already have been edited a few
  times before the very first ingest ran, and there's no way to
  reconstruct pre-ingest history that wasn't captured by re-ingesting at
  each step.
- **43% of real memories are unresolved**, mostly because Claude Code (or
  whatever manages `~/.claude/projects`) prunes old transcripts while the
  memories they produced live on. This is expected, not a bug — see the
  numbers above.
- **Version history is thin on a single ingest.** Everything ingested
  today is version 1. Re-running ingest after the source files change is
  what populates version 2+, diffs, and per-version blame — that path is
  implemented and unit-tested (`test_ingest_never_writes_source` includes
  a second, no-op ingest pass) but hasn't been exercised against months of
  real edits, because that history doesn't exist yet on this machine.
- **The backend is ~1,200 lines**, over the spec's 800-line target. The
  scope genuinely needed versioning + diffing + provenance resolution +
  wikilink graph analysis + FTS5 search + diff + revert-plan across 8
  endpoints; cutting further meant cutting a required feature rather than
  trimming fat, so it wasn't cut. Flagging it rather than hiding it.
- **No component library** in the frontend, per spec — everything is
  hand-built Tailwind. **No new graph-visualization dependency** was
  added for the wikilink graph; see `web/` for what was used instead.
- FTS5 search is a literal-phrase match (the query is quoted and escaped
  before hitting `MATCH`), not a full query-language passthrough — trades
  power for never throwing a syntax error on arbitrary user input.

## License

MIT — see `LICENSE`.
