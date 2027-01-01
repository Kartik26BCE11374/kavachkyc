"""Live ingestion simulator + event bus.

A background thread keeps feeding tokenised transactions into the store the way
a bank's core system would push them. Every ingest triggers an incremental risk
recompute, and anything it detects is published to subscribed consoles over SSE.
"""

from __future__ import annotations

import json
import queue
import random
import threading
import time
from datetime import datetime

from . import crypto
from .db import rows, session
from .risk import rebuild_alerts
from .seed import MERCHANT_VPAS, NUR_VPAS, PERSON_VPAS

INTERVAL_SECONDS = 3.5
_rand = random.Random(9151)


class LiveBus:
    def __init__(self) -> None:
        self._subs: list[queue.Queue] = []
        self._lock = threading.Lock()
        self.stats = {"published": 0, "dropped": 0}

    def subscribe(self) -> queue.Queue:
        q: queue.Queue = queue.Queue(maxsize=200)
        with self._lock:
            self._subs.append(q)
        return q

    def unsubscribe(self, q: queue.Queue) -> None:
        with self._lock:
            if q in self._subs:
                self._subs.remove(q)

    def publish(self, event: dict) -> None:
        event.setdefault("at", datetime.utcnow().isoformat(timespec="seconds"))
        with self._lock:
            subs = list(self._subs)
        for q in subs:
            try:
                q.put_nowait(event)
            except queue.Full:
                self.stats["dropped"] += 1
        self.stats["published"] += 1

    @property
    def subscriber_count(self) -> int:
        return len(self._subs)


bus = LiveBus()


def _is_running() -> bool:
    with session() as conn:
        r = conn.execute("SELECT value FROM live_state WHERE key = 'running'").fetchone()
    return (r["value"] == "1") if r else True


def set_running(flag: bool) -> None:
    with session() as conn:
        conn.execute(
            "INSERT INTO live_state (key, value) VALUES ('running', ?) "
            "ON CONFLICT (key) DO UPDATE SET value = excluded.value",
            ("1" if flag else "0",),
        )


def _cp(vpa: str) -> tuple[str, str]:
    return crypto.vpa_token(vpa), crypto.mask_vpa(vpa)


def _ingest(
    conn,
    bank_id: int,
    customer_id: int,
    direction: str,
    amount: float,
    channel: str,
    vpa: str,
    purpose: str,
    country: str = "IN",
    cross_border: bool = False,
) -> dict:
    token, masked = _cp(vpa)
    seq = conn.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM transactions").fetchone()[0]
    ts = datetime.utcnow().isoformat(timespec="seconds")
    cur = conn.execute(
        "INSERT INTO transactions (bank_id, customer_id, direction, amount, channel, counterparty_token, "
        "counterparty_vpa_token, counterparty_vpa_masked, purpose_code, origin_country, is_cross_border, ts, ref) "
        "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (bank_id, customer_id, direction, round(amount, 2), channel, token, token, masked, purpose,
         country, 1 if cross_border else 0, ts, f"LIVE{seq:07d}"),
    )
    return {
        "id": cur.lastrowid,
        "bank_id": bank_id,
        "customer_id": customer_id,
        "direction": direction,
        "amount": round(amount, 2),
        "channel": channel,
        "counterparty": masked,
        "purpose": purpose,
        "country": country,
        "ts": ts,
        "ref": f"LIVE{seq:07d}",
    }


NORMAL_PURPOSES = ["P2P", "UTILITY", "RENT", "TRADE", "SALARY", "INVESTMENT"]


def _scenario(conn, bank_id: int, customer_id: int, links: list[dict]) -> list[dict]:
    """One plausible burst of activity for a customer at a bank."""
    kind = _rand.choices(
        ["routine", "structuring", "fan_in", "nur", "remit", "velocity"],
        weights=[70, 7, 7, 5, 4, 7],
    )[0]
    out: list[dict] = []
    clean_pool = PERSON_VPAS + MERCHANT_VPAS

    if kind == "routine":
        for _ in range(_rand.randint(1, 3)):
            direction = _rand.choices(["OUT", "IN"], weights=[75, 25])[0]
            amount = round(_rand.uniform(120, 9_500), 2) if direction == "OUT" else round(_rand.uniform(2_000, 60_000), 2)
            out.append(
                _ingest(conn, bank_id, customer_id, direction, amount,
                        _rand.choice(["UPI", "IMPS", "NEFT"]), _rand.choice(clean_pool),
                        _rand.choice(NORMAL_PURPOSES))
            )
    elif kind == "structuring":
        for _ in range(_rand.randint(3, 5)):
            out.append(
                _ingest(conn, bank_id, customer_id, "OUT", _rand.randint(46_000, 49_800),
                        "UPI", _rand.choice(clean_pool), "P2P")
            )
    elif kind == "fan_in":
        for _ in range(_rand.randint(4, 6)):
            out.append(
                _ingest(conn, bank_id, customer_id, "IN", _rand.randint(38_000, 52_000),
                        "IMPS", _rand.choice(clean_pool), "P2P")
            )
    elif kind == "nur":
        out.append(
            _ingest(conn, bank_id, customer_id, "OUT", _rand.randint(9_000, 42_000),
                    "UPI", _rand.choice(NUR_VPAS), "P2P")
        )
    elif kind == "remit":
        out.append(
            _ingest(conn, bank_id, customer_id, "OUT", _rand.randint(640_000, 698_000),
                    "SWIFT", "gulf.exchange@ae", "GIFT", "AE", True)
        )
    elif kind == "velocity":
        for _ in range(_rand.randint(6, 9)):
            out.append(
                _ingest(conn, bank_id, customer_id, "OUT", _rand.randint(4_000, 18_000),
                        "UPI", _rand.choice(clean_pool), "P2P")
            )
    return out


def _loop() -> None:
    time.sleep(2.0)
    while True:
        try:
            if not _is_running():
                time.sleep(1.5)
                continue
            with session() as conn:
                targets = rows(
                    conn.execute(
                        "SELECT v.bank_id, v.customer_id, c.display_name, b.code AS bank_code "
                        "FROM vault_kyc v JOIN customers c ON c.id = v.customer_id "
                        "JOIN banks b ON b.id = v.bank_id ORDER BY RANDOM() LIMIT 1"
                    )
                )
                if not targets:
                    time.sleep(INTERVAL_SECONDS)
                    continue
                target = targets[0]
                before = conn.execute("SELECT COALESCE(MAX(id),0) m FROM alerts").fetchone()["m"]
                events = _scenario(conn, target["bank_id"], target["customer_id"], [target])
                for ev in events:
                    ev["customer_name"] = target["display_name"]
                    ev["bank_code"] = target["bank_code"]
                    conn.execute(
                        "INSERT INTO ingest_events (at, bank_id, customer_id, kind, amount, channel, detail) "
                        "VALUES (?,?,?,?,?,?,?)",
                        (ev["ts"], ev["bank_id"], ev["customer_id"], "txn.ingested", ev["amount"],
                         ev["channel"], json.dumps(ev)),
                    )
                conn.commit()

            for ev in events:
                bus.publish({"type": "txn", **ev})

            stats = rebuild_alerts(target["bank_id"])

            with session() as conn:
                fresh = rows(
                    conn.execute(
                        "SELECT a.id, a.rule_code, a.title, a.severity, a.score, a.customer_id, b.code AS bank_code "
                        "FROM alerts a JOIN banks b ON b.id = a.bank_id WHERE a.id > ? AND a.status = 'open'",
                        (before,),
                    )
                )
                for a in fresh:
                    a["customer_name"] = target["display_name"]
                    conn.execute(
                        "INSERT INTO ingest_events (at, bank_id, customer_id, kind, amount, channel, detail) "
                        "VALUES (?,?,?,?,?,?,?)",
                        (datetime.utcnow().isoformat(timespec="seconds"), target["bank_id"],
                         a["customer_id"], "alert.raised", None, None, json.dumps(a)),
                    )
                    bus.publish({"type": "alert", **a})
            bus.publish({"type": "engine", **stats, "bank_code": target["bank_code"]})
        except Exception as exc:  # keep the simulator alive
            bus.publish({"type": "error", "message": str(exc)})
        time.sleep(INTERVAL_SECONDS + _rand.uniform(-0.8, 1.2))


def start() -> None:
    thread = threading.Thread(target=_loop, name="kavach-live-ingest", daemon=True)
    thread.start()


def inject(customer_id: int, bank_id: int, scenario: str) -> list[dict]:
    """Force a named scenario — used by the demo control panel."""
    with session() as conn:
        cust = conn.execute("SELECT display_name FROM customers WHERE id = ?", (customer_id,)).fetchone()
        bank = conn.execute("SELECT code FROM banks WHERE id = ?", (bank_id,)).fetchone()
        before = conn.execute("SELECT COALESCE(MAX(id),0) m FROM alerts").fetchone()["m"]
        if scenario == "routine":
            events = [
                _ingest(conn, bank_id, customer_id, "OUT", round(_rand.uniform(400, 8_000), 2), "UPI",
                        _rand.choice(PERSON_VPAS + MERCHANT_VPAS), "P2P")
            ]
        elif scenario == "structuring":
            events = [
                _ingest(conn, bank_id, customer_id, "OUT", _rand.randint(47_000, 49_800), "UPI",
                        _rand.choice(PERSON_VPAS), "P2P")
                for _ in range(4)
            ]
        elif scenario == "fan_in":
            events = [
                _ingest(conn, bank_id, customer_id, "IN", _rand.randint(40_000, 52_000), "IMPS",
                        _rand.choice(PERSON_VPAS), "P2P")
                for _ in range(6)
            ]
        elif scenario == "nur":
            events = [
                _ingest(conn, bank_id, customer_id, "OUT", _rand.randint(12_000, 44_000), "UPI",
                        _rand.choice(NUR_VPAS), "P2P")
            ]
        elif scenario == "remit":
            events = [
                _ingest(conn, bank_id, customer_id, "OUT", _rand.randint(645_000, 698_000), "SWIFT",
                        "gulf.exchange@ae", "GIFT", "AE", True)
            ]
        else:
            events = [
                _ingest(conn, bank_id, customer_id, "OUT", _rand.randint(3_000, 15_000), "UPI",
                        _rand.choice(PERSON_VPAS), "P2P")
                for _ in range(8)
            ]
        conn.commit()

    for ev in events:
        ev["customer_name"] = cust["display_name"]
        ev["bank_code"] = bank["code"]
        bus.publish({"type": "txn", **ev})

    stats = rebuild_alerts(bank_id)
    with session() as conn:
        fresh = rows(
            conn.execute(
                "SELECT a.id, a.rule_code, a.title, a.severity, a.score, a.customer_id, b.code AS bank_code "
                "FROM alerts a JOIN banks b ON b.id = a.bank_id WHERE a.id > ? AND a.status = 'open'",
                (before,),
            )
        )
    for a in fresh:
        a["customer_name"] = cust["display_name"]
        bus.publish({"type": "alert", **a})
    bus.publish({"type": "engine", **stats, "bank_code": bank["code"]})
    return events
