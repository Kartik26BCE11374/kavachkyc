"""Face templates: enrolment and matching.

The browser captures frames, reduces them to a 9x8 grayscale grid and sends a
64-bit difference hash (dHash). A dHash keeps coarse facial geometry and
discards everything else, so the server never receives — and never stores — a
photograph. Matching is a Hamming distance against the enrolled template.

Liveness is measured on the client (frame-to-frame motion across three captures)
and asserted to the server, which records the score with the attempt. This is a
deliberate, documented trade-off: it stops a static print-out, not a determined
attacker with a replayed video.
"""

from __future__ import annotations

import os
import re
from datetime import datetime

from . import audit
from .db import session
from .security import record_event

MAX_DISTANCE = int(os.environ.get("KAVACH_FACE_MAX_DISTANCE", "12"))
MIN_MOTION = float(os.environ.get("KAVACH_FACE_MIN_MOTION", "1.5"))
TEMPLATE_RE = re.compile(r"^[0-9a-f]{16}$")


def _now() -> str:
    return datetime.utcnow().isoformat(timespec="seconds")


def valid_template(template: str | None) -> str:
    tpl = (template or "").strip().lower()
    if not TEMPLATE_RE.match(tpl):
        raise ValueError("Face template must be a 16-character hex dHash")
    return tpl


def hamming(a: str, b: str) -> int:
    return bin(int(a, 16) ^ int(b, 16)).count("1")


def _to_int32(value: float) -> int:
    n = int(value) & 0xFFFFFFFF
    return n - 0x100000000 if n >= 0x80000000 else n


def demo_template(seed: str) -> str:
    """Mirror of demoHash() in frontend/src/lib/face.ts, for camera-less demo captures.

    JavaScript bitwise operators work on int32 and the FNV multiply overflows into a
    float64, so the arithmetic has to be reproduced exactly — a plain modulo-2^32
    version yields a different template and the demo capture never matches.
    """
    h1 = float(0x811C9DC5)
    h2 = 0x1000193
    for i, ch in enumerate(seed):
        code = ord(ch)
        h1 = float(_to_int32(h1) ^ code) * 0x01000193
        h2 = (h2 + code * (i + 7)) & 0xFFFFFFFF
    return f"{int(h1) & 0xFFFFFFFF:08x}{h2:08x}"[:16]


def enrolled(subject_type: str, subject_id: int) -> dict | None:
    with session() as conn:
        rec = conn.execute(
            "SELECT * FROM face_templates WHERE subject_type = ? AND subject_id = ? AND active = 1",
            (subject_type, subject_id),
        ).fetchone()
    return dict(rec) if rec else None


def _check_liveness(motion: float | None) -> float:
    """A still photograph has (almost) no frame-to-frame motion, so this is required.

    It used to be optional: a caller that simply omitted the field skipped the check.
    """
    if motion is None:
        raise ValueError("Liveness measurement missing — capture from a live camera")
    if motion < MIN_MOTION:
        raise ValueError("Liveness check failed — hold still, then move slightly during capture")
    return float(motion)


def enroll(subject_type: str, subject_id: int, template: str, actor: str, motion: float | None = None) -> dict:
    tpl = valid_template(template)
    _check_liveness(motion)
    with session() as conn:
        conn.execute(
            "INSERT INTO face_templates (subject_type, subject_id, template, algorithm, enrolled_at, verify_count, fail_count, active) "
            "VALUES (?,?,?,'dhash64',?,0,0,1) "
            "ON CONFLICT(subject_type, subject_id) DO UPDATE SET template = excluded.template, "
            "enrolled_at = excluded.enrolled_at, active = 1",
            (subject_type, subject_id, tpl, _now()),
        )
        rec = conn.execute(
            "SELECT * FROM face_templates WHERE subject_type = ? AND subject_id = ?",
            (subject_type, subject_id),
        ).fetchone()
    audit.log(actor, subject_type, "face.enrolled", f"{subject_type}:{subject_id}",
              {"algorithm": "dhash64", "motion": motion})
    record_event("face.enrolled", "medium", actor, None, {"subject": f"{subject_type}:{subject_id}"})
    return dict(rec)


def verify(subject_type: str, subject_id: int, template: str, actor: str, motion: float | None = None) -> dict:
    tpl = valid_template(template)
    _check_liveness(motion)
    rec = enrolled(subject_type, subject_id)
    if not rec:
        raise LookupError("No enrolled face for this account")
    distance = hamming(rec["template"], tpl)
    similarity = round(1 - distance / 64, 4)
    liveness_ok = motion is not None and motion >= MIN_MOTION
    ok = distance <= MAX_DISTANCE and liveness_ok
    with session() as conn:
        if ok:
            conn.execute(
                "UPDATE face_templates SET last_verified_at = ?, verify_count = verify_count + 1, fail_count = 0 WHERE id = ?",
                (_now(), rec["id"]),
            )
        else:
            conn.execute("UPDATE face_templates SET fail_count = fail_count + 1 WHERE id = ?", (rec["id"],))
    payload = {
        "ok": ok,
        "distance": distance,
        "similarity": similarity,
        "threshold": MAX_DISTANCE,
        "liveness": round(motion or 0, 2),
        "liveness_ok": liveness_ok,
    }
    if ok:
        audit.log(actor, subject_type, "face.verified", f"{subject_type}:{subject_id}",
                  {"distance": distance, "similarity": similarity})
    else:
        record_event("face.failed", "high", actor, None,
                     {"subject": f"{subject_type}:{subject_id}", "distance": distance, "liveness": payload["liveness"]})
    return payload


def status(subject_type: str, subject_id: int) -> dict:
    rec = enrolled(subject_type, subject_id)
    if not rec:
        return {"enrolled": False}
    return {
        "enrolled": True,
        "algorithm": rec["algorithm"],
        "enrolled_at": rec["enrolled_at"],
        "last_verified_at": rec["last_verified_at"],
        "verify_count": rec["verify_count"],
    }
