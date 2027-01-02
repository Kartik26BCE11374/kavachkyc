"""Portal identity and session-to-network binding.

There is no address allow list: the portals are reachable from anywhere, and the two things
that decide whether a privileged session is genuine are the face step and the network it was
opened from. A token minted on one network does not work on another.
"""

from __future__ import annotations

import ipaddress

PRIVILEGED = ("bank", "admin")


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
