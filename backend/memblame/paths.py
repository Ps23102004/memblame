"""Path constants and traversal-safe resolution.

`~/.claude` is READ-ONLY input to this whole project — nothing here ever
writes there. All writes go to backend/data/, which is gitignored.
"""
from __future__ import annotations

import re
from pathlib import Path

CLAUDE_ROOT = Path.home() / ".claude" / "projects"
MEMORY_ROOT = CLAUDE_ROOT / "-Users-parthsingh" / "memory"

_BACKEND_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = _BACKEND_ROOT / "data"
DB_PATH = DATA_DIR / "memblame.sqlite3"

SLUG_RE = re.compile(r"^[A-Za-z0-9_-]+$")


class TraversalError(ValueError):
    pass


def safe_join(root: Path, name: str) -> Path:
    """Resolve `name` under `root`, rejecting any path that escapes it
    (traversal, symlink tricks, absolute-path smuggling)."""
    root = root.resolve()
    candidate = (root / name).resolve()
    if candidate != root and root not in candidate.parents:
        raise TraversalError(f"{name!r} resolves outside allowlisted root {root}")
    return candidate


def validate_slug(slug: str) -> str:
    if not slug or not SLUG_RE.match(slug):
        raise TraversalError(f"invalid slug: {slug!r}")
    return slug
