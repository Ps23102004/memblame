"""Hand-rolled frontmatter parser for memory files.

Format (observed across the real corpus, not a general YAML parser):

    ---
    name: some-slug
    description: "quoted text, may contain: colons and \\"escaped quotes\\""
    metadata:
      node_type: memory
      type: reference
      originSessionId: <uuid>
      modified: 2026-08-12T12:51:53.158Z
    ---
    markdown body...

No PyYAML. A handful of real files have no frontmatter at all (no leading
`---`) — those are still valid memories, just with no metadata.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

VALID_TYPES = {"user", "feedback", "project", "reference"}


@dataclass
class ParsedMemory:
    name: str
    description: str
    mem_type: str  # one of VALID_TYPES, or "unknown"
    origin_session_id: str | None
    source_modified: str | None
    body: str
    has_frontmatter: bool


def _unquote(raw: str) -> str:
    """Parse a scalar value: a double-quoted string (with \\" and \\\\
    escapes) or a bare unquoted string. Only the subset YAML this corpus
    actually uses."""
    raw = raw.strip()
    if len(raw) >= 2 and raw[0] == '"' and raw[-1] == '"':
        inner = raw[1:-1]
        return inner.replace('\\"', '"').replace("\\\\", "\\")
    return raw


def _split_kv(line: str) -> tuple[str, str] | None:
    if ":" not in line:
        return None
    key, _, value = line.partition(":")
    return key.strip(), value


def parse_memory_file(text: str, fallback_name: str) -> ParsedMemory:
    """Parse raw file content into name/description/type/origin/body.

    `fallback_name` is used when the file has no frontmatter (or no
    `name:` field) — normally the slug derived from the filename.
    """
    lines = text.splitlines()

    if not lines or lines[0].strip() != "---":
        return ParsedMemory(
            name=fallback_name,
            description="",
            mem_type="unknown",
            origin_session_id=None,
            source_modified=None,
            body=text,
            has_frontmatter=False,
        )

    name = fallback_name
    description = ""
    mem_type = "unknown"
    origin_session_id: str | None = None
    source_modified: str | None = None

    i = 1
    in_metadata = False
    closed = False
    while i < len(lines):
        line = lines[i]
        if line.strip() == "---":
            closed = True
            i += 1
            break
        if line.startswith("  ") and not line.startswith("   "):
            # metadata sub-key (2-space indent, not deeper)
            kv = _split_kv(line.strip())
            if in_metadata and kv:
                key, value = kv
                value = _unquote(value)
                if key == "type" and value in VALID_TYPES:
                    mem_type = value
                elif key == "originSessionId":
                    origin_session_id = value or None
                elif key == "modified":
                    source_modified = value or None
            i += 1
            continue
        in_metadata = False
        kv = _split_kv(line)
        if kv:
            key, value = kv
            if key == "metadata":
                in_metadata = True
            elif key == "name":
                name = _unquote(value) or fallback_name
            elif key == "description":
                description = _unquote(value)
        i += 1

    body = "\n".join(lines[i:])
    if not closed:
        # Malformed / never-closed frontmatter: safest honest fallback is
        # to treat the whole thing as body rather than guess.
        return ParsedMemory(
            name=fallback_name,
            description="",
            mem_type="unknown",
            origin_session_id=None,
            source_modified=None,
            body=text,
            has_frontmatter=False,
        )

    return ParsedMemory(
        name=name,
        description=description,
        mem_type=mem_type,
        origin_session_id=origin_session_id,
        source_modified=source_modified,
        body=body.lstrip("\n"),
        has_frontmatter=True,
    )


WIKILINK_RE = re.compile(r"\[\[([^\]|#]+)")


def extract_wikilinks(body: str) -> list[str]:
    """[[slug]] or [[slug|label]] -> slug, deduped, order-preserved."""
    seen: dict[str, None] = {}
    for m in WIKILINK_RE.finditer(body):
        slug = m.group(1).strip()
        if slug:
            seen.setdefault(slug, None)
    return list(seen.keys())
