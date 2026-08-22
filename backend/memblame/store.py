"""SQLite store (stdlib sqlite3, no ORM). All writes land here — never in
the source memory directory. Schema is created on first connection."""
from __future__ import annotations

import difflib
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path

from .paths import DB_PATH

SCHEMA = """
CREATE TABLE IF NOT EXISTS memories (
    id INTEGER PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    source_path TEXT NOT NULL,
    first_seen_at TEXT NOT NULL,
    last_ingested_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS versions (
    id INTEGER PRIMARY KEY,
    memory_id INTEGER NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
    version_num INTEGER NOT NULL,
    name TEXT, description TEXT, mem_type TEXT,
    origin_session_id TEXT, source_modified TEXT,
    raw_text TEXT NOT NULL,
    body TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    ingested_at TEXT NOT NULL,
    diff TEXT,
    prov_status TEXT, prov_method TEXT, prov_session_id TEXT, prov_session_file TEXT,
    prov_turn_uuid TEXT, prov_timestamp TEXT, prov_confidence TEXT,
    prov_citation_user TEXT, prov_citation_assistant TEXT, prov_reason TEXT,
    UNIQUE(memory_id, version_num)
);

CREATE TABLE IF NOT EXISTS session_activity (
    id INTEGER PRIMARY KEY,
    memory_id INTEGER NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
    ts TEXT, tool TEXT, turn_uuid TEXT
);

CREATE TABLE IF NOT EXISTS wikilinks (
    id INTEGER PRIMARY KEY,
    source_memory_id INTEGER NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
    target_slug TEXT NOT NULL,
    resolved INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS revert_plans (
    id INTEGER PRIMARY KEY,
    plan_id TEXT UNIQUE NOT NULL,
    memory_id INTEGER NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
    current_version INTEGER NOT NULL,
    target_version INTEGER NOT NULL,
    diff TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(
    slug UNINDEXED, name, description, body
);
"""


def get_connection(db_path: Path = DB_PATH) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.executescript(SCHEMA)
    return conn


def unified_diff(old: str, new: str, label: str) -> str:
    return "".join(
        difflib.unified_diff(
            old.splitlines(keepends=True),
            new.splitlines(keepends=True),
            fromfile=f"{label} (old)",
            tofile=f"{label} (new)",
        )
    )


# ---------------------------------------------------------------- writes --

def get_memory_id(conn: sqlite3.Connection, slug: str) -> int | None:
    row = conn.execute("SELECT id FROM memories WHERE slug = ?", (slug,)).fetchone()
    return row["id"] if row else None


def upsert_memory(conn: sqlite3.Connection, slug: str, source_path: str, now: str) -> int:
    mid = get_memory_id(conn, slug)
    if mid is None:
        cur = conn.execute(
            "INSERT INTO memories (slug, source_path, first_seen_at, last_ingested_at) VALUES (?,?,?,?)",
            (slug, source_path, now, now),
        )
        return cur.lastrowid
    conn.execute("UPDATE memories SET last_ingested_at = ? WHERE id = ?", (now, mid))
    return mid


def latest_version(conn: sqlite3.Connection, memory_id: int) -> sqlite3.Row | None:
    return conn.execute(
        "SELECT * FROM versions WHERE memory_id = ? ORDER BY version_num DESC LIMIT 1",
        (memory_id,),
    ).fetchone()


def insert_version(conn: sqlite3.Connection, memory_id: int, version_num: int, fields: dict) -> int:
    cur = conn.execute(
        """INSERT INTO versions
           (memory_id, version_num, name, description, mem_type, origin_session_id,
            source_modified, raw_text, body, content_hash, ingested_at, diff,
            prov_status, prov_method, prov_session_id, prov_session_file, prov_turn_uuid,
            prov_timestamp, prov_confidence, prov_citation_user, prov_citation_assistant, prov_reason)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            memory_id, version_num, fields["name"], fields["description"], fields["mem_type"],
            fields["origin_session_id"], fields["source_modified"], fields["raw_text"],
            fields["body"], fields["content_hash"], fields["ingested_at"], fields.get("diff"),
            fields["prov"].status, fields["prov"].method, fields["prov"].session_id,
            fields["prov"].session_file, fields["prov"].turn_uuid, fields["prov"].timestamp,
            fields["prov"].confidence, fields["prov"].citation_user, fields["prov"].citation_assistant,
            fields["prov"].reason,
        ),
    )
    return cur.lastrowid


def replace_session_activity(conn: sqlite3.Connection, memory_id: int, activity: list) -> None:
    conn.execute("DELETE FROM session_activity WHERE memory_id = ?", (memory_id,))
    conn.executemany(
        "INSERT INTO session_activity (memory_id, ts, tool, turn_uuid) VALUES (?,?,?,?)",
        [(memory_id, a.ts, a.tool, a.uuid) for a in activity],
    )


def replace_wikilinks(conn: sqlite3.Connection, memory_id: int, target_slugs: list[str], known_slugs: set[str]) -> None:
    conn.execute("DELETE FROM wikilinks WHERE source_memory_id = ?", (memory_id,))
    conn.executemany(
        "INSERT INTO wikilinks (source_memory_id, target_slug, resolved) VALUES (?,?,?)",
        [(memory_id, t, 1 if t in known_slugs else 0) for t in target_slugs],
    )


def upsert_fts(conn: sqlite3.Connection, slug: str, name: str, description: str, body: str) -> None:
    conn.execute("DELETE FROM memories_fts WHERE slug = ?", (slug,))
    conn.execute(
        "INSERT INTO memories_fts (slug, name, description, body) VALUES (?,?,?,?)",
        (slug, name, description, body),
    )


# ----------------------------------------------------------------- reads --

def _prov_from_row(row: sqlite3.Row) -> dict | None:
    if row["prov_status"] is None:
        return None
    return {
        "status": row["prov_status"], "method": row["prov_method"],
        "session_id": row["prov_session_id"], "session_file": row["prov_session_file"],
        "turn_uuid": row["prov_turn_uuid"], "timestamp": row["prov_timestamp"],
        "confidence": row["prov_confidence"], "citation_user": row["prov_citation_user"],
        "citation_assistant": row["prov_citation_assistant"], "reason": row["prov_reason"],
    }


def list_memories(
    conn: sqlite3.Connection, query: str | None = None, mem_type: str | None = None,
    limit: int = 50, offset: int = 0,
) -> tuple[int, list[dict]]:
    where = []
    params: list = []
    if mem_type:
        where.append("cur.mem_type = ?")
        params.append(mem_type)
    if query:
        where.append("m.slug IN (SELECT slug FROM memories_fts WHERE memories_fts MATCH ?)")
        params.append('"' + query.replace('"', '""') + '"')
    where_sql = ("WHERE " + " AND ".join(where)) if where else ""

    total = conn.execute(
        f"""SELECT COUNT(*) AS n FROM memories m
            JOIN versions cur ON cur.memory_id = m.id
                AND cur.version_num = (SELECT MAX(version_num) FROM versions WHERE memory_id = m.id)
            {where_sql}""",
        params,
    ).fetchone()["n"]

    rows = conn.execute(
        f"""SELECT m.slug, m.first_seen_at, m.last_ingested_at,
                   cur.name, cur.description, cur.mem_type, cur.origin_session_id, cur.source_modified,
                   (SELECT COUNT(*) FROM versions v2 WHERE v2.memory_id = m.id) AS version_count,
                   origin.prov_status AS origin_prov_status,
                   (SELECT COUNT(*) FROM wikilinks w WHERE w.source_memory_id = m.id) AS links_out,
                   (SELECT COUNT(*) FROM wikilinks w2 WHERE w2.target_slug = m.slug AND w2.resolved = 1) AS links_in
            FROM memories m
            JOIN versions cur ON cur.memory_id = m.id
                AND cur.version_num = (SELECT MAX(version_num) FROM versions WHERE memory_id = m.id)
            JOIN versions origin ON origin.memory_id = m.id AND origin.version_num = 1
            {where_sql}
            ORDER BY m.slug
            LIMIT ? OFFSET ?""",
        params + [limit, offset],
    ).fetchall()

    items = [
        {
            "slug": r["slug"], "name": r["name"], "description": r["description"], "mem_type": r["mem_type"],
            "origin_session_id": r["origin_session_id"], "source_modified": r["source_modified"],
            "first_seen_at": r["first_seen_at"], "last_ingested_at": r["last_ingested_at"],
            "version_count": r["version_count"],
            "provenance_status": r["origin_prov_status"] or "unresolved",
            "links_out": r["links_out"], "links_in": r["links_in"],
        }
        for r in rows
    ]
    return total, items


def get_memory_detail(conn: sqlite3.Connection, slug: str) -> dict | None:
    mid = get_memory_id(conn, slug)
    if mid is None:
        return None
    memory = conn.execute("SELECT * FROM memories WHERE id = ?", (mid,)).fetchone()
    versions = conn.execute(
        "SELECT * FROM versions WHERE memory_id = ? ORDER BY version_num", (mid,)
    ).fetchall()
    cur = versions[-1]
    wl_out = conn.execute(
        "SELECT target_slug, resolved FROM wikilinks WHERE source_memory_id = ?", (mid,)
    ).fetchall()
    wl_in = conn.execute(
        """SELECT me.slug AS source_slug FROM wikilinks w
           JOIN memories me ON me.id = w.source_memory_id
           WHERE w.target_slug = ? AND w.resolved = 1""",
        (slug,),
    ).fetchall()
    return {
        "slug": slug, "name": cur["name"], "description": cur["description"], "mem_type": cur["mem_type"],
        "origin_session_id": cur["origin_session_id"], "source_modified": cur["source_modified"],
        "first_seen_at": memory["first_seen_at"], "last_ingested_at": memory["last_ingested_at"],
        "body": cur["body"], "current_version": cur["version_num"],
        "versions": [
            {
                "version_num": v["version_num"], "content_hash": v["content_hash"],
                "ingested_at": v["ingested_at"], "source_modified": v["source_modified"],
                "diff": v["diff"], "provenance": _prov_from_row(v),
            }
            for v in versions
        ],
        "wikilinks_out": [{"target_slug": r["target_slug"], "resolved": bool(r["resolved"])} for r in wl_out],
        "wikilinks_in": [{"source_slug": r["source_slug"]} for r in wl_in],
    }


def get_blame(conn: sqlite3.Connection, slug: str) -> dict | None:
    detail = get_memory_detail(conn, slug)
    if detail is None:
        return None
    mid = get_memory_id(conn, slug)
    activity_rows = conn.execute(
        "SELECT ts, tool, turn_uuid FROM session_activity WHERE memory_id = ? ORDER BY ts", (mid,)
    ).fetchall()
    activity = [{"ts": a["ts"], "tool": a["tool"], "uuid": a["turn_uuid"]} for a in activity_rows]
    origin = detail["versions"][0]["provenance"]
    if origin is None:
        origin = {
            "status": "unresolved", "method": "none", "session_id": None, "session_file": None,
            "turn_uuid": None, "timestamp": None, "confidence": None,
            "citation_user": None, "citation_assistant": None, "reason": None,
        }
    else:
        origin = dict(origin)
    origin["session_activity"] = activity
    return {
        "slug": slug,
        "origin": origin,
        "versions": [
            {"version_num": v["version_num"], "ingested_at": v["ingested_at"], "diff": v["diff"], "provenance": v["provenance"]}
            for v in detail["versions"]
        ],
    }


def get_timeline(conn: sqlite3.Connection) -> dict:
    """Growth over time. Prefers REAL evidence — a resolved origin's
    transcript timestamp, then the frontmatter's own `modified` stamp —
    over our own ingest wall-clock, since a single ingest run makes every
    memory look "born today" otherwise: true, but useless for a growth
    chart. Falls back to ingest bookkeeping only when nothing else exists.
    """
    rows = conn.execute(
        """SELECT m.slug, m.first_seen_at AS ingest_first_seen, m.last_ingested_at AS ingest_last,
                  o.prov_timestamp AS origin_ts, o.source_modified AS origin_modified,
                  cur.source_modified AS cur_modified, cur.mem_type AS mem_type
           FROM memories m
           JOIN versions o ON o.memory_id = m.id AND o.version_num = 1
           JOIN versions cur ON cur.memory_id = m.id
               AND cur.version_num = (SELECT MAX(version_num) FROM versions WHERE memory_id = m.id)"""
    ).fetchall()
    memories = []
    by_day: dict[str, dict[str, int]] = {}
    for r in rows:
        born = r["origin_ts"] or r["origin_modified"] or r["ingest_first_seen"]
        modified = r["cur_modified"] or r["ingest_last"]
        memories.append(
            {"slug": r["slug"], "first_seen_at": born, "last_ingested_at": modified, "mem_type": r["mem_type"]}
        )
        bday, mday = (born or "")[:10], (modified or "")[:10]
        if bday:
            by_day.setdefault(bday, {"created": 0, "modified": 0})["created"] += 1
        if mday and mday != bday:
            by_day.setdefault(mday, {"created": 0, "modified": 0})["modified"] += 1
    days = [{"date": d, **v} for d, v in sorted(by_day.items())]
    return {"by_day": days, "memories": memories}


def get_graph(conn: sqlite3.Connection) -> dict:
    node_rows = conn.execute(
        """SELECT m.slug, cur.mem_type,
                  (SELECT COUNT(*) FROM wikilinks w WHERE w.source_memory_id = m.id) AS out_degree,
                  (SELECT COUNT(*) FROM wikilinks w2 WHERE w2.target_slug = m.slug AND w2.resolved = 1) AS in_degree
           FROM memories m
           JOIN versions cur ON cur.memory_id = m.id
               AND cur.version_num = (SELECT MAX(version_num) FROM versions WHERE memory_id = m.id)"""
    ).fetchall()
    edge_rows = conn.execute(
        """SELECT me.slug AS source, w.target_slug AS target, w.resolved
           FROM wikilinks w JOIN memories me ON me.id = w.source_memory_id"""
    ).fetchall()
    nodes = [
        {"slug": r["slug"], "mem_type": r["mem_type"], "in_degree": r["in_degree"], "out_degree": r["out_degree"]}
        for r in node_rows
    ]
    edges = [{"source": r["source"], "target": r["target"], "resolved": bool(r["resolved"])} for r in edge_rows]
    orphans = [n["slug"] for n in nodes if n["in_degree"] == 0 and n["out_degree"] == 0]
    hubs = sorted((n for n in nodes if n["in_degree"] > 0), key=lambda n: -n["in_degree"])[:10]
    dangling = [{"source": e["source"], "target": e["target"]} for e in edges if not e["resolved"]]
    return {
        "nodes": nodes, "edges": edges, "orphans": orphans,
        "hubs": [h["slug"] for h in hubs], "dangling": dangling,
    }


def search_fts(conn: sqlite3.Connection, q: str, limit: int = 25) -> list[dict]:
    q_escaped = '"' + q.replace('"', '""') + '"'
    rows = conn.execute(
        """SELECT slug, name, snippet(memories_fts, 3, '<mark>', '</mark>', '…', 24) AS snippet,
                  bm25(memories_fts) AS rank
           FROM memories_fts WHERE memories_fts MATCH ? ORDER BY rank LIMIT ?""",
        (q_escaped, limit),
    ).fetchall()
    return [{"slug": r["slug"], "name": r["name"], "snippet": r["snippet"], "rank": r["rank"]} for r in rows]


def get_diff(conn: sqlite3.Connection, slug: str, from_v: int, to_v: int) -> dict | None:
    mid = get_memory_id(conn, slug)
    if mid is None:
        return None
    vf = conn.execute("SELECT * FROM versions WHERE memory_id = ? AND version_num = ?", (mid, from_v)).fetchone()
    vt = conn.execute("SELECT * FROM versions WHERE memory_id = ? AND version_num = ?", (mid, to_v)).fetchone()
    if vf is None or vt is None:
        return None
    diff = unified_diff(vf["body"], vt["body"], f"{slug}@v{from_v}->v{to_v}")
    return {
        "slug": slug, "from_version": from_v, "to_version": to_v, "diff": diff,
        "from_provenance": _prov_from_row(vf), "to_provenance": _prov_from_row(vt),
    }


def create_revert_plan(conn: sqlite3.Connection, slug: str, to_version: int) -> dict | None:
    """Writes a PROPOSED plan to our own store. Never touches the source
    memory directory — reverting there is left entirely to the user."""
    mid = get_memory_id(conn, slug)
    if mid is None:
        return None
    cur = latest_version(conn, mid)
    target = conn.execute("SELECT * FROM versions WHERE memory_id = ? AND version_num = ?", (mid, to_version)).fetchone()
    if cur is None or target is None:
        return None
    diff = unified_diff(cur["body"], target["body"], f"{slug} revert v{cur['version_num']}->v{to_version}")
    plan_id = str(uuid.uuid4())
    created_at = datetime.now(timezone.utc).isoformat()
    conn.execute(
        """INSERT INTO revert_plans (plan_id, memory_id, current_version, target_version, diff, created_at)
           VALUES (?,?,?,?,?,?)""",
        (plan_id, mid, cur["version_num"], to_version, diff, created_at),
    )
    conn.commit()
    return {
        "plan_id": plan_id, "slug": slug, "current_version": cur["version_num"], "target_version": to_version,
        "diff": diff, "note": "Proposed plan only. No source files were modified.", "created_at": created_at,
    }
