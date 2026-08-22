"""Plain-assert tests for memblame. Run: .venv/bin/python test_memblame.py

Covers: frontmatter parsing (incl. a quoted description containing a
colon), path-traversal rejection, version-diff correctness, and that
ingest never writes into the source directory.
"""
from __future__ import annotations

import hashlib
import sqlite3
import sys
import tempfile
from pathlib import Path

from memblame import ingest, parser, store
from memblame.paths import TraversalError, safe_join, validate_slug

FAILURES: list[str] = []


def check(name: str, cond: bool, detail: str = "") -> None:
    if cond:
        print(f"ok   {name}")
    else:
        print(f"FAIL {name} {detail}")
        FAILURES.append(name)


# -- 1. frontmatter parsing, incl. a quoted description with a colon -------

FRONTMATTER_SAMPLE = '''---
name: sample-memory
description: "Fixed the widget: replaced the old \\"legacy\\" adapter; see notes below"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 11111111-2222-3333-4444-555555555555
  modified: 2026-01-02T03:04:05.000Z
---

Body text goes here with a [[some-other-memory]] link and [[another|label]].
'''


def test_frontmatter_quoted_description_with_colon() -> None:
    parsed = parser.parse_memory_file(FRONTMATTER_SAMPLE, fallback_name="sample-memory")
    check("frontmatter: name", parsed.name == "sample-memory")
    check(
        "frontmatter: quoted description with colon + escaped quotes parsed whole",
        parsed.description == 'Fixed the widget: replaced the old "legacy" adapter; see notes below',
        detail=repr(parsed.description),
    )
    check("frontmatter: mem_type", parsed.mem_type == "feedback")
    check("frontmatter: originSessionId", parsed.origin_session_id == "11111111-2222-3333-4444-555555555555")
    check("frontmatter: modified", parsed.source_modified == "2026-01-02T03:04:05.000Z")
    check("frontmatter: body excludes frontmatter block", "node_type" not in parsed.body and "Body text goes here" in parsed.body)

    links = parser.extract_wikilinks(parsed.body)
    check("wikilinks: plain + labeled link both extracted", links == ["some-other-memory", "another"], detail=str(links))


def test_no_frontmatter_is_handled() -> None:
    parsed = parser.parse_memory_file("just a plain markdown file, no frontmatter\n", fallback_name="plain-file")
    check("no-frontmatter: falls back to filename as name", parsed.name == "plain-file")
    check("no-frontmatter: mem_type unknown", parsed.mem_type == "unknown")
    check("no-frontmatter: whole file kept as body", "plain markdown file" in parsed.body)


# -- 2. traversal rejection --------------------------------------------------

def test_traversal_rejection() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root / "ok.md").write_text("fine")
        ok_path = safe_join(root, "ok.md")
        check("safe_join: legitimate path resolves", ok_path == (root / "ok.md").resolve())

        rejected = False
        try:
            safe_join(root, "../../etc/passwd")
        except TraversalError:
            rejected = True
        check("safe_join: '../../etc/passwd' rejected", rejected)

        rejected_abs = False
        try:
            safe_join(root, "/etc/passwd")
        except TraversalError:
            rejected_abs = True
        check("safe_join: absolute-path escape rejected", rejected_abs)

    slug_rejected = False
    try:
        validate_slug("../../etc/passwd")
    except TraversalError:
        slug_rejected = True
    check("validate_slug: rejects path separators", slug_rejected)
    check("validate_slug: accepts a normal slug", validate_slug("dynamo-master-ledger") == "dynamo-master-ledger")


# -- 3. version-diff correctness --------------------------------------------

def test_unified_diff_correctness() -> None:
    old = "line one\nline two\nline three\n"
    new = "line one\nline TWO changed\nline three\nline four\n"
    diff = store.unified_diff(old, new, "sample")
    check("diff: marks removed line", "-line two" in diff)
    check("diff: marks added replacement line", "+line TWO changed" in diff)
    check("diff: marks added trailing line", "+line four" in diff)
    check("diff: unchanged line not marked +/-", "\n line one\n" in diff or diff.count("line one") == 1)

    same_diff = store.unified_diff(old, old, "identical")
    check("diff: identical content produces empty diff", same_diff == "")


# -- 4. ingest never writes to the source directory -------------------------

def _tree_checksum(root: Path) -> dict[str, str]:
    return {
        p.name: hashlib.sha256(p.read_bytes()).hexdigest()
        for p in sorted(root.iterdir())
        if p.is_file()
    }


def test_ingest_never_writes_source() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root / "memory-a.md").write_text(
            "---\nname: memory-a\ndescription: \"first\"\nmetadata:\n  type: project\n---\nbody A\n"
        )
        (root / "memory-b.md").write_text(
            "---\nname: memory-b\ndescription: \"second\"\nmetadata:\n  type: reference\n---\nbody B [[memory-a]]\n"
        )
        before = _tree_checksum(root)
        before_names = {p.name for p in root.iterdir()}

        conn = sqlite3.connect(":memory:")
        conn.row_factory = sqlite3.Row
        conn.executescript(store.SCHEMA)
        summary = ingest.ingest(conn=conn, root=root)

        after = _tree_checksum(root)
        after_names = {p.name for p in root.iterdir()}

        check("ingest: file count in source dir unchanged", before_names == after_names, detail=f"{before_names} vs {after_names}")
        check("ingest: file contents in source dir byte-identical", before == after)
        check("ingest: found both synthetic memories", summary["files_seen"] == 2, detail=str(summary))
        check("ingest: both are new memories on first run", summary["new_memories"] == 2)

        # re-ingest with no changes -> no new versions
        summary2 = ingest.ingest(conn=conn, root=root)
        check("ingest: re-run with unchanged files adds no new versions", summary2["new_versions"] == 0, detail=str(summary2))
        check("ingest: re-run still never touches source dir", _tree_checksum(root) == before)


if __name__ == "__main__":
    test_frontmatter_quoted_description_with_colon()
    test_no_frontmatter_is_handled()
    test_traversal_rejection()
    test_unified_diff_correctness()
    test_ingest_never_writes_source()

    if FAILURES:
        print(f"\n{len(FAILURES)} FAILURE(S): {FAILURES}")
        sys.exit(1)
    print("\nall tests passed")
