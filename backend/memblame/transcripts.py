"""Read-only access to ~/.claude session transcripts (.jsonl).

Never writes anything. Streams line-by-line — never loads a whole
transcript file into a single string (some are tens of MB).
"""
from __future__ import annotations

import json
import os
from dataclasses import dataclass, field

from .paths import CLAUDE_ROOT

TOOL_NAMES = {"Write", "Edit", "NotebookEdit"}
_TEXT_CAP = 4000  # per-event text cap, keeps the in-memory index bounded


@dataclass
class ToolUseRef:
    name: str
    file_path: str
    content: str  # full Write `content` or Edit `new_string` — used for matching, NOT capped


@dataclass
class Event:
    index: int
    uuid: str | None
    parent_uuid: str | None
    ts: str | None
    role: str | None
    text: str
    tool_uses: list[ToolUseRef] = field(default_factory=list)


def build_session_index() -> dict[str, str]:
    """sessionId -> absolute path to its .jsonl, across every project dir.

    Just a directory walk (filenames only) — cheap even at ~2000 files.
    """
    index: dict[str, str] = {}
    if not CLAUDE_ROOT.is_dir():
        return index
    for dirpath, _dirnames, filenames in os.walk(CLAUDE_ROOT):
        for fname in filenames:
            if fname.endswith(".jsonl"):
                index[fname[: -len(".jsonl")]] = os.path.join(dirpath, fname)
    return index


def _extract_text_and_tools(content) -> tuple[str, list[ToolUseRef]]:
    if isinstance(content, str):
        return content[:_TEXT_CAP], []
    if not isinstance(content, list):
        return "", []
    text_parts: list[str] = []
    tool_uses: list[ToolUseRef] = []
    for block in content:
        if not isinstance(block, dict):
            continue
        bt = block.get("type")
        if bt == "text":
            text_parts.append(str(block.get("text", "")))
        elif bt == "tool_use" and block.get("name") in TOOL_NAMES:
            inp = block.get("input") or {}
            fp = inp.get("file_path", "")
            payload = inp.get("content")
            if payload is None:
                payload = inp.get("new_string", "")
            tool_uses.append(ToolUseRef(name=block["name"], file_path=fp, content=str(payload)))
        # thinking / tool_result / image / document blocks: skipped, not
        # needed for provenance and keeps the index light.
    return " ".join(text_parts)[:_TEXT_CAP], tool_uses


def load_session_events(path: str) -> list[Event]:
    """Stream a session file into a lightweight in-memory event list.

    Every line that carries a `uuid` is kept — even non-message lines
    (hook attachments, summaries, etc.) — as a pass-through node with no
    text/tool_uses. Skipping them entirely would break the `parentUuid`
    chain: a real user turn can be several attachment hops away from the
    assistant turn that acted on it, and dropping those hops makes the
    chain walk dead-end (verified against a real transcript, where a
    PostToolUse hook's `attachment` line sat directly between a Write
    call and the user turn that prompted it).
    """
    events: list[Event] = []
    try:
        f = open(path, "r", errors="ignore")
    except OSError:
        return events
    with f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                obj = json.loads(line)
            except (json.JSONDecodeError, ValueError):
                continue
            if "uuid" not in obj:
                continue
            msg = obj.get("message")
            if isinstance(msg, dict):
                text, tool_uses = _extract_text_and_tools(msg.get("content"))
                role = msg.get("role")
            else:
                text, tool_uses, role = "", [], obj.get("type")
            events.append(
                Event(
                    # position in THIS list (not the raw file line number —
                    # callers index into `events` by this value)
                    index=len(events),
                    uuid=obj.get("uuid"),
                    parent_uuid=obj.get("parentUuid"),
                    ts=obj.get("timestamp"),
                    role=role,
                    text=text,
                    tool_uses=tool_uses,
                )
            )
    return events
