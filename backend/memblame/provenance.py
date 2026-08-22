"""The hard, valuable part: resolve a memory's origin by finding real
evidence in the session transcripts. Honest by construction — an
`unresolved` result (with a reason) is a legitimate answer, never papered
over with a guess.

Core signal (verified against the real corpus before writing this): a
memory file is created by a `Write` tool call whose `input.file_path` is
that file's path, inside the session named by its own
`metadata.originSessionId`. Later touches show up as `Write`/`Edit` calls
on the same path within that session.
"""
from __future__ import annotations

import hashlib
import os
from dataclasses import asdict, dataclass

from .transcripts import Event, build_session_index, load_session_events

QUOTE_CAP = 600  # citation display length, keeps quotes skimmable


def _sha(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8", "ignore")).hexdigest()


@dataclass
class Provenance:
    status: str  # "resolved" | "unresolved"
    method: str  # "write_tool_match" | "edit_tool_match" | "text_similarity" | "none"
    session_id: str | None = None
    session_file: str | None = None
    turn_uuid: str | None = None
    timestamp: str | None = None
    confidence: str | None = None  # "high" | "medium" | "low"
    citation_user: str | None = None
    citation_assistant: str | None = None
    reason: str | None = None

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class SessionActivity:
    ts: str | None
    tool: str
    uuid: str | None


def _unresolved(reason: str) -> Provenance:
    return Provenance(status="unresolved", method="none", reason=reason)


class ProvenanceResolver:
    """Caches the session index and per-session event streams so scanning
    208 memories that share a handful of sessions only reads each
    transcript file once."""

    def __init__(self) -> None:
        self._session_index: dict[str, str] | None = None
        self._event_cache: dict[str, list[Event]] = {}

    def _sessions(self) -> dict[str, str]:
        if self._session_index is None:
            self._session_index = build_session_index()
        return self._session_index

    def _events(self, path: str) -> list[Event]:
        if path not in self._event_cache:
            self._event_cache[path] = load_session_events(path)
        return self._event_cache[path]

    def _citation_for(self, events: list[Event], idx: int) -> tuple[str | None, str | None]:
        """The assistant text (if any) accompanying the matched tool call,
        plus the nearest real human message walking up parentUuid. In an
        agentic session a single human turn can spawn dozens of
        tool_use/tool_result round trips (each itself `role: user` in the
        Anthropic message format but with no text — a tool result, not a
        human), so the walk has to climb past all of them, not just a
        couple of hops, to reach genuine human text."""
        assistant_text = events[idx].text.strip() or None
        if assistant_text:
            assistant_text = assistant_text[:QUOTE_CAP]
        by_uuid = {e.uuid: e for e in events if e.uuid}
        cur = events[idx]
        hops = 0
        while cur.parent_uuid and hops < len(events):
            parent = by_uuid.get(cur.parent_uuid)
            if parent is None:
                break
            if parent.role == "user" and parent.text.strip():
                return parent.text.strip()[:QUOTE_CAP], assistant_text
            cur = parent
            hops += 1
        return None, assistant_text

    def resolve_origin(
        self,
        *,
        origin_session_id: str | None,
        filename: str,
        raw_text: str,
        body_text: str,
        name: str,
        description: str,
    ) -> tuple[Provenance, list[SessionActivity]]:
        """Resolve where a memory's first version came from."""
        if not origin_session_id:
            return _unresolved("no originSessionId in frontmatter"), []

        path = self._sessions().get(origin_session_id)
        if not path:
            return _unresolved(f"no transcript file found for session {origin_session_id}"), []

        events = self._events(path)
        if not events:
            return _unresolved("session transcript found but unreadable or empty"), []

        session_file = os.path.basename(path)
        touches = [(e, tu) for e in events for tu in e.tool_uses if tu.file_path.endswith(filename)]
        activity = [SessionActivity(ts=e.ts, tool=tu.name, uuid=e.uuid) for e, tu in touches]

        if not touches:
            keywords = [w.strip(".,:;!?()\"'") for w in (description or name).split() if len(w) > 5][:4]
            if len(keywords) >= 2:
                for e in events:
                    if e.role == "assistant" and all(k.lower() in e.text.lower() for k in keywords[:2]):
                        cu, ca = self._citation_for(events, e.index)
                        return (
                            Provenance(
                                status="resolved",
                                method="text_similarity",
                                session_id=origin_session_id,
                                session_file=session_file,
                                turn_uuid=e.uuid,
                                timestamp=e.ts,
                                confidence="low",
                                citation_user=cu,
                                citation_assistant=ca,
                            ),
                            activity,
                        )
            return (
                _unresolved("session found, but no Write/Edit call touched this file and no text match"),
                activity,
            )

        best = None
        method = confidence = None
        for e, tu in touches:
            if tu.name == "Write" and _sha(tu.content) == _sha(raw_text):
                best, method, confidence = (e, tu), "write_tool_match", "high"
                break
        if best is None:
            for e, tu in touches:
                if tu.name == "Edit" and len(tu.content.strip()) > 40 and tu.content.strip() in body_text:
                    best, method, confidence = (e, tu), "edit_tool_match", "high"
                    break
        if best is None:
            e, tu = touches[0]
            best = (e, tu)
            method = "write_tool_match" if tu.name == "Write" else "edit_tool_match"
            confidence = "medium"

        e, tu = best
        cu, ca = self._citation_for(events, e.index)
        return (
            Provenance(
                status="resolved",
                method=method,
                session_id=origin_session_id,
                session_file=session_file,
                turn_uuid=e.uuid,
                timestamp=e.ts,
                confidence=confidence,
                citation_user=cu,
                citation_assistant=ca,
            ),
            activity,
        )

    def resolve_version(
        self,
        *,
        origin_session_id: str | None,
        filename: str,
        body_text: str,
        after_index: int,
    ) -> Provenance:
        """For a version discovered by re-ingest diffing: look for a later
        Write/Edit in the same origin session whose payload matches."""
        if not origin_session_id:
            return _unresolved("no originSessionId in frontmatter")
        path = self._sessions().get(origin_session_id)
        if not path:
            return _unresolved(f"no transcript file found for session {origin_session_id}")
        events = self._events(path)
        session_file = os.path.basename(path)
        for e in events:
            if e.index <= after_index:
                continue
            for tu in e.tool_uses:
                if not tu.file_path.endswith(filename):
                    continue
                matched = (tu.name == "Write" and body_text.strip() in tu.content) or (
                    tu.name == "Edit" and len(tu.content.strip()) > 40 and tu.content.strip() in body_text
                )
                if matched:
                    cu, ca = self._citation_for(events, e.index)
                    return Provenance(
                        status="resolved",
                        method="write_tool_match" if tu.name == "Write" else "edit_tool_match",
                        session_id=origin_session_id,
                        session_file=session_file,
                        turn_uuid=e.uuid,
                        timestamp=e.ts,
                        confidence="high",
                        citation_user=cu,
                        citation_assistant=ca,
                    )
        return _unresolved("no later session event matched this version's content")
