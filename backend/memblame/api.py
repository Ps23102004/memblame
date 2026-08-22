"""FastAPI app. Bind 127.0.0.1 only (see __main__ below / run.sh) — this
serves citations pulled from private local transcripts and must never be
reachable off-machine.
"""
from __future__ import annotations

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from . import store
from .paths import DB_PATH, TraversalError, validate_slug

app = FastAPI(title="memblame")

# The web frontend runs on a different localhost port in dev (3001 if
# 3000 is already taken, Next.js's own fallback); still 127.0.0.1-only
# on both ends either way.
app.add_middleware(
    CORSMiddleware,
    # Any loopback port: the web app may run on 3000/3011/etc. Still 127.0.0.1-only.
    allow_origin_regex=r"^http://(localhost|127\.0\.0\.1):\d+$",
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


def _conn():
    return store.get_connection()


@app.get("/api/health")
def health():
    conn = _conn()
    total = conn.execute("SELECT COUNT(*) AS n FROM memories").fetchone()["n"]
    unresolved = conn.execute(
        "SELECT COUNT(*) AS n FROM versions WHERE version_num = 1 AND prov_status != 'resolved'"
    ).fetchone()["n"]
    conn.close()
    return {"status": "ok", "memory_count": total, "unresolved_count": unresolved, "db_path": str(DB_PATH)}


@app.get("/api/memories")
def list_memories(
    query: str | None = None,
    type: str | None = Query(default=None, alias="type"),
    limit: int = 50,
    offset: int = 0,
):
    if limit < 1 or limit > 500 or offset < 0:
        raise HTTPException(400, "invalid limit/offset")
    conn = _conn()
    total, items = store.list_memories(conn, query=query, mem_type=type, limit=limit, offset=offset)
    conn.close()
    return {"total": total, "items": items}


@app.get("/api/memories/{slug}")
def get_memory(slug: str):
    try:
        validate_slug(slug)
    except TraversalError:
        raise HTTPException(400, "invalid slug")
    conn = _conn()
    detail = store.get_memory_detail(conn, slug)
    conn.close()
    if detail is None:
        raise HTTPException(404, f"no such memory: {slug}")
    return detail


@app.get("/api/memories/{slug}/blame")
def get_blame(slug: str):
    try:
        validate_slug(slug)
    except TraversalError:
        raise HTTPException(400, "invalid slug")
    conn = _conn()
    blame = store.get_blame(conn, slug)
    conn.close()
    if blame is None:
        raise HTTPException(404, f"no such memory: {slug}")
    return blame


@app.get("/api/timeline")
def timeline():
    conn = _conn()
    result = store.get_timeline(conn)
    conn.close()
    return result


@app.get("/api/graph")
def graph():
    conn = _conn()
    result = store.get_graph(conn)
    conn.close()
    return result


@app.get("/api/search")
def search(q: str, limit: int = 25):
    if not q.strip():
        raise HTTPException(400, "q is required")
    conn = _conn()
    results = store.search_fts(conn, q, limit=limit)
    conn.close()
    return {"query": q, "results": results}


@app.get("/api/diff")
def diff(slug: str, from_: int = Query(..., alias="from"), to: int = Query(...)):
    try:
        validate_slug(slug)
    except TraversalError:
        raise HTTPException(400, "invalid slug")
    conn = _conn()
    result = store.get_diff(conn, slug, from_, to)
    conn.close()
    if result is None:
        raise HTTPException(404, "no such memory or version")
    return result


class RevertPlanRequest(BaseModel):
    slug: str
    to_version: int


@app.post("/api/revert-plan")
def revert_plan(req: RevertPlanRequest):
    try:
        validate_slug(req.slug)
    except TraversalError:
        raise HTTPException(400, "invalid slug")
    conn = _conn()
    result = store.create_revert_plan(conn, req.slug, req.to_version)
    conn.close()
    if result is None:
        raise HTTPException(404, "no such memory or version")
    return result


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8842)
