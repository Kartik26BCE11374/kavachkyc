"""Network perimeter and session-to-network binding.

Two independent controls decide whether a privileged request is genuine:

  * the bank and FIU-IND portals only answer addresses on the allow list; an address that
    is not listed raises an access request that FIU-IND approves from the oversight portal;
  * a session is pinned to the network it was opened from, so a lifted token fails elsewhere.

The allow list accepts single addresses (``203.0.113.7``) and CIDR blocks
(``203.0.113.0/24``). Loopback stays open for server-side operations and health checks; set
``KAVACH_ALLOW_LOOPBACK=0`` to close that too, and ``KAVACH_IP_ALLOWLIST=0`` to run without
the perimeter at all.
"""

from __future__ import annotations

import ipaddress
import os
from datetime import datetime

from . import audit
from .db import rows, session
from .security import record_event

PRIVILEGED = ("bank", "admin")
ENFORCED = os.environ.get("KAVACH_IP_ALLOWLIST", "1") != "0"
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
    address mid-session. Binding to the /24 (IPv4) or /64 (IPv6) keeps the protection — a
    token lifted to another network still fails — without logging real users out on every
    NAT rebind.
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


_SITE_NETWORKS = tuple(
    ipaddress.ip_network(cidr) for cidr in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")
)


def entries(active_only: bool = True) -> list[dict]:
    with session() as conn:
        sql = "SELECT * FROM ip_allowlist"
        if active_only:
            sql += " WHERE active = 1"
        return rows(conn.execute(sql + " ORDER BY id"))


def allowed(ip: str | None, portal: str) -> tuple[bool, str]:
    """(allowed, reason). The reason is a stable code the UI acts on."""
    if not ENFORCED:
        return True, "not_enforced"
    if portal not in PRIVILEGED:
        return True, "not_privileged"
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


def bootstrap_block(addr) -> str:
    """The block an owner enrolment records.

    Behind this deployment's front end the app is reached from a private site network whose
    egress moves between subnets (10.1.x.x and 10.2.x.x both observed), so a private caller
    enrols its whole site network while a public caller enrols its /24.
    """
    if addr.version == 6:
        return str(ipaddress.ip_network(f"{addr}/64", strict=False))
    for net in _SITE_NETWORKS:
        if addr in net:
            return str(net)
    return str(ipaddress.ip_network(f"{addr}/24", strict=False))


def bootstrap_owner(ip: str) -> bool:
    """First non-loopback caller becomes the owner while the list has never had an entry.

    It enrols a block rather than the single address, because a proxy that rebinds would
    otherwise lock the operator out of the console they just opened. It never fires twice,
    so revoking every entry really does close the perimeter. Every enrolment is recorded as
    a high-severity event.
    """
    if not ENFORCED or not BOOTSTRAP:
        return False
    addr = parse_ip(ip)
    if addr is None or addr.is_loopback:
        return False
    if entries(active_only=False):
        return False
    block = bootstrap_block(addr)
    with session() as conn:
        conn.execute(
            "INSERT INTO ip_allowlist (cidr, portal, label, added_by, added_at, active) VALUES (?,?,?,?,?,1)",
            (block, "all", "Owner network (auto-enrolled)", "system:bootstrap", _now()),
        )
    record_event("ip.bootstrap", "high", "system:bootstrap", ip, {"entry": block})
    audit.log("system:bootstrap", "system", "ip.bootstrap", f"ip:{addr}",
              {"cidr": block, "note": "first caller became owner"})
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
            return rows(conn.execute("SELECT * FROM access_requests WHERE status = ? ORDER BY id DESC", (status,)))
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
    """Everything the gate screen and the admin console need about one address."""
    addr = parse_ip(ip)
    result = {}
    for portal in PRIVILEGED:
        ok, reason = allowed(ip, portal)
        result[portal] = {"allowed": ok, "reason": reason}
    return {
        "ip": str(addr) if addr else (ip or "unknown"),
        "enforced": ENFORCED,
        "loopback_open": ALLOW_LOOPBACK,
        "portals": result,
        "pending": pending_for(str(addr)) if addr else None,
        "entries": len(entries()),
    }
