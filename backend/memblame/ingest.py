"""Snapshot the real memory directory into the local store. Read-only
w.r.t. the source — never writes into MEMORY_ROOT. Re-running detects
changed files and records a new version with a diff; unchanged files are
left alone (their latest version and provenance stand)."""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

from . import store
from .parser import extract_wikilinks, parse_memory_file
from .paths import MEMORY_ROOT
from .provenance import ProvenanceResolver

# MEMORY.md is the corpus's own index file, not a memory to blame; its
# .bak-* siblings don't end in .md so the extension filter already drops
# them.
EXCLUDE_NAMES = {"MEMORY.md"}


def discover_files(root: Path = MEMORY_ROOT) -> list[Path]:
    if not root.is_dir():
        return []
    return sorted(
        p for p in root.iterdir()
        if p.is_file() and p.name.endswith(".md") and p.name not in EXCLUDE_NAMES
    )


def _hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8", "ignore")).hexdigest()


def ingest(conn=None, root: Path = MEMORY_ROOT) -> dict:
    own_conn = conn is None
    if own_conn:
        conn = store.get_connection()

    resolver = ProvenanceResolver()
    files = discover_files(root)
    known_slugs = {p.stem for p in files}
    now = datetime.now(timezone.utc).isoformat()

    new_memories = 0
    new_versions = 0
    unchanged = 0

    for path in files:
        slug = path.stem
        raw_text = path.read_text(encoding="utf-8", errors="replace")
        parsed = parse_memory_file(raw_text, fallback_name=slug)
        content_hash = _hash(raw_text)

        memory_id = store.upsert_memory(conn, slug, str(path), now)
        prev = store.latest_version(conn, memory_id)

        if prev is not None and prev["content_hash"] == content_hash:
            unchanged += 1
            continue

        version_num = 1 if prev is None else prev["version_num"] + 1
        diff = store.unified_diff(prev["body"], parsed.body, slug) if prev is not None else None

        if prev is None:
            prov, activity = resolver.resolve_origin(
                origin_session_id=parsed.origin_session_id,
                filename=path.name,
                raw_text=raw_text,
                body_text=parsed.body,
                name=parsed.name,
                description=parsed.description,
            )
            store.replace_session_activity(conn, memory_id, activity)
            new_memories += 1
        else:
            prov = resolver.resolve_version(
                origin_session_id=parsed.origin_session_id,
                filename=path.name,
                body_text=parsed.body,
                after_index=-1,
            )

        store.insert_version(
            conn, memory_id, version_num,
            {
                "name": parsed.name, "description": parsed.description, "mem_type": parsed.mem_type,
                "origin_session_id": parsed.origin_session_id, "source_modified": parsed.source_modified,
                "raw_text": raw_text, "body": parsed.body, "content_hash": content_hash,
                "ingested_at": now, "diff": diff, "prov": prov,
            },
        )
        store.upsert_fts(conn, slug, parsed.name, parsed.description, parsed.body)
        new_versions += 1

    # Wikilinks are recomputed for every file on every run: whether a
    # target resolves can change as the corpus changes, even if the
    # source memory's own body didn't.
    for path in files:
        memory_id = store.get_memory_id(conn, path.stem)
        latest = store.latest_version(conn, memory_id)
        links = extract_wikilinks(latest["body"])
        store.replace_wikilinks(conn, memory_id, links, known_slugs)

    conn.commit()

    origin_status = conn.execute(
        "SELECT prov_status, COUNT(*) AS c FROM versions WHERE version_num = 1 GROUP BY prov_status"
    ).fetchall()
    resolved = sum(r["c"] for r in origin_status if r["prov_status"] == "resolved")
    unresolved = sum(r["c"] for r in origin_status if r["prov_status"] != "resolved")

    method_counts = conn.execute(
        "SELECT prov_method, COUNT(*) AS c FROM versions WHERE version_num = 1 GROUP BY prov_method"
    ).fetchall()

    dangling = conn.execute("SELECT COUNT(*) AS c FROM wikilinks WHERE resolved = 0").fetchone()["c"]
    orphans = conn.execute(
        """SELECT COUNT(*) AS c FROM memories m WHERE
           (SELECT COUNT(*) FROM wikilinks w WHERE w.source_memory_id = m.id) = 0
           AND (SELECT COUNT(*) FROM wikilinks w2 WHERE w2.target_slug = m.slug AND w2.resolved = 1) = 0"""
    ).fetchone()["c"]

    summary = {
        "files_seen": len(files),
        "new_memories": new_memories,
        "new_versions": new_versions,
        "unchanged": unchanged,
        "provenance_resolved": resolved,
        "provenance_unresolved": unresolved,
        "provenance_methods": {r["prov_method"]: r["c"] for r in method_counts},
        "dangling_wikilinks": dangling,
        "orphan_memories": orphans,
    }
    if own_conn:
        conn.close()
    return summary


if __name__ == "__main__":
    print(json.dumps(ingest(), indent=2))
