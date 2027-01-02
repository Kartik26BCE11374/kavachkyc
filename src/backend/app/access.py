"""Network perimeter for the privileged portals.

Two rules, enforced server-side on every request:

  * the bank and FIU-IND portals only answer addresses on the allow list;
  * an address that is not listed can raise an access request, and FIU-IND
    approves or denies it from the oversight portal.

The allow list accepts single addresses (``203.0.113.7``) and CIDR blocks
(``203.0.113.0/24``). Loopback stays open for server-side operations and health
checks; set ``KAVACH_ALLOW_LOOPBACK=0`` to close that too.
"""

from __future__ import annotations

import ipaddress
import os
from datetime import datetime

from . import audit
from .db import rows, session
from .security import record_event

PRIVILEGED = ("bank", "admin")
ALLOW_LOOPBACK = os.environ.get("KAVACH_ALLOW_LOOPBACK", "1") != "0"
BOOTSTRAP = os.environ.get("KAVACH_IP_BOOTSTRAP", "1") != "0"


def _now() -> str:
    return datetime.utcnow().isoformat(timespec="seconds")


def parse_ip(raw: str | None) -> ipaddress._BaseAddress | None:
    try:
        addr = ipaddress.ip_address((raw or "").strip())
    except ValueError:
        return None
    if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped:
        return addr.ipv4_mapped
    return addr


def is_loopback(raw: str | None) -> bool:
    addr = parse_ip(raw)
    return bool(addr and addr.is_loopback)


def net_key(raw: str | None) -> str | None:
    """Address reduced to its network, used to bind a session to a client network.

    Exact-address binding breaks on carrier NAT and on proxies that rotate their egress
    address mid-session, which is exactly what this deployment's front end does. Binding to
    the /24 (IPv4) or /64 (IPv6) keeps the protection — a token lifted to another network
    still fails — without logging real users out on every NAT rebind.
    """
    addr = parse_ip(raw)
    if addr is None:
        return None
    prefix = 24 if addr.version == 4 else 64
    return str(ipaddress.ip_network(f"{addr}/{prefix}", strict=False))


def _matches(addr, cidr: str) -> bool:
    try:
        return addr in ipaddress.ip_network(cidr, strict=False)
    except ValueError:
        return False


def entries(active_only: bool = True) -> list[dict]:
    with session() as conn:
        sql = "SELECT * FROM ip_allowlist"
        if active_only:
            sql += " WHERE active = 1"
        return rows(conn.execute(sql + " ORDER BY id"))


def allowed(ip: str | None, portal: str) -> tuple[bool, str]:
    """(allowed, reason). Reason is a stable code the UI can act on."""
    addr = parse_ip(ip)
    if addr is None:
        return False, "unknown_address"
    if ALLOW_LOOPBACK and addr.is_loopback:
        return True, "loopback"
    for entry in entries():
        if entry["portal"] not in ("all", portal):
            continue
        if _matches(addr, entry["cidr"]):
            return True, "allowlist"
    return False, "not_listed"


def bootstrap_owner(ip: str) -> bool:
    """First non-loopback caller becomes the owner while the list has no real entries."""
    if not BOOTSTRAP:
        return False
    addr = parse_ip(ip)
    if addr is None or addr.is_loopback:
        return False
    existing = [e for e in entries() if not is_loopback(e["cidr"].split("/")[0])]
    if existing:
        return False
    with session() as conn:
        conn.execute(
            "INSERT INTO ip_allowlist (cidr, portal, label, added_by, added_at, active) VALUES (?,?,?,?,?,1)",
            (f"{addr}/32", "all", "Owner workstation (auto-enrolled)", "system:bootstrap", _now()),
        )
    record_event("ip.bootstrap", "high", "system:bootstrap", ip, {"entry": f"{addr}/32"})
    audit.log("system:bootstrap", "system", "ip.bootstrap", f"ip:{addr}",
              {"cidr": f"{addr}/32", "note": "first caller became owner"})
    return True


def add_entry(cidr: str, portal: str, label: str | None, actor: str) -> dict:
    cidr = (cidr or "").strip()
    try:
        network = ipaddress.ip_network(cidr, strict=False)
    except ValueError as exc:
        raise ValueError("Enter an address or CIDR block, for example 203.0.113.7 or 10.0.0.0/24") from exc
    if portal not in ("all", "bank", "admin"):
        raise ValueError("Portal must be bank, admin or all")
    canonical = str(network)
    with session() as conn:
        dupe = conn.execute(
            "SELECT id FROM ip_allowlist WHERE cidr = ? AND portal = ? AND active = 1", (canonical, portal)
        ).fetchone()
        if dupe:
            raise ValueError("That address is already allowed for this portal")
        conn.execute(
            "INSERT INTO ip_allowlist (cidr, portal, label, added_by, added_at, active) VALUES (?,?,?,?,?,1)",
            (canonical, portal, (label or "").strip() or None, actor, _now()),
        )
        entry = dict(conn.execute("SELECT * FROM ip_allowlist ORDER BY id DESC LIMIT 1").fetchone())
    audit.log(actor, "admin", "ip.allow", f"ip:{canonical}", {"portal": portal, "label": label})
    record_event("ip.allowed", "medium", actor, canonical, {"portal": portal})
    return entry


def revoke(entry_id: int, actor: str) -> dict:
    with session() as conn:
        rec = conn.execute("SELECT * FROM ip_allowlist WHERE id = ?", (entry_id,)).fetchone()
        if not rec:
            raise LookupError("Entry not found")
        conn.execute("UPDATE ip_allowlist SET active = 0 WHERE id = ?", (entry_id,))
    audit.log(actor, "admin", "ip.revoke", f"ip:{rec['cidr']}", {"portal": rec["portal"], "label": rec["label"]})
    record_event("ip.revoked", "high", actor, rec["cidr"], {"entry_id": entry_id})
    return dict(rec)


def request_access(ip: str, portal: str, name: str, email: str, bank_code: str | None, reason: str | None) -> dict:
    if portal not in PRIVILEGED:
        raise ValueError("Access requests are only for the bank and FIU-IND portals")
    name = (name or "").strip()
    email = (email or "").strip().lower()
    if len(name) < 2:
        raise ValueError("Tell us who is asking")
    if "@" not in email or "." not in email.split("@")[-1]:
        raise ValueError("Enter a work email address")
    with session() as conn:
        open_req = conn.execute(
            "SELECT * FROM access_requests WHERE ip = ? AND portal = ? AND status = 'pending'",
            (ip, portal),
        ).fetchone()
        if open_req:
            return dict(open_req)
        conn.execute(
            "INSERT INTO access_requests (ip, portal, bank_code, name, email, reason, status, created_at) "
            "VALUES (?,?,?,?,?,?,'pending',?)",
            (ip, portal, bank_code, name, email, (reason or "").strip() or None, _now()),
        )
        rec = dict(conn.execute("SELECT * FROM access_requests ORDER BY id DESC LIMIT 1").fetchone())
    record_event("access.requested", "medium", email, ip, {"portal": portal, "bank": bank_code})
    audit.log(email, "guest", "access.request", f"ip:{ip}", {"portal": portal, "bank": bank_code})
    return rec


def pending_for(ip: str) -> dict | None:
    with session() as conn:
        rec = conn.execute(
            "SELECT * FROM access_requests WHERE ip = ? AND status = 'pending' ORDER BY id DESC LIMIT 1", (ip,)
        ).fetchone()
    return dict(rec) if rec else None


def list_requests(status: str | None = None) -> list[dict]:
    with session() as conn:
        if status:
            return rows(
                conn.execute(
                    "SELECT * FROM access_requests WHERE status = ? ORDER BY id DESC", (status,)
                )
            )
        return rows(conn.execute("SELECT * FROM access_requests ORDER BY id DESC LIMIT 50"))


def decide(request_id: int, action: str, actor: str, note: str | None = None) -> dict:
    if action not in ("approve", "deny"):
        raise ValueError("Action must be approve or deny")
    with session() as conn:
        rec = conn.execute("SELECT * FROM access_requests WHERE id = ?", (request_id,)).fetchone()
        if not rec:
            raise LookupError("Access request not found")
        if rec["status"] != "pending":
            raise ValueError("That request has already been decided")
        conn.execute(
            "UPDATE access_requests SET status = ?, decided_by = ?, decided_at = ?, note = ? WHERE id = ?",
            ("approved" if action == "approve" else "denied", actor, _now(), note, request_id),
        )
    if action == "approve":
        try:
            add_entry(f"{rec['ip']}/32", rec["portal"], f"{rec['name']} · {rec['email']}", actor)
        except ValueError:
            pass  # already on the list — the approval still stands
    audit.log(actor, "admin", f"access.{action}", f"ip:{rec['ip']}",
              {"request_id": request_id, "portal": rec["portal"], "email": rec["email"]})
    record_event(f"access.{action}", "high", actor, rec["ip"], {"request_id": request_id})
    return {**dict(rec), "status": "approved" if action == "approve" else "denied"}


def policy(ip: str | None) -> dict:
    """Everything the gate screen needs to describe the current address."""
    addr = parse_ip(ip)
    result = {}
    for portal in PRIVILEGED:
        ok, reason = allowed(ip, portal)
        result[portal] = {"allowed": ok, "reason": reason}
    return {
        "ip": str(addr) if addr else (ip or "unknown"),
        "portals": result,
        "pending": pending_for(str(addr)) if addr else None,
        "entries": len(entries()),
    }
