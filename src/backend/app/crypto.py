"""Tokenisation, bank-local envelope encryption and session signing.

Nothing in the platform database stores a raw PAN, VPA, account number or
customer name.  Raw KYC lives in a per-bank vault blob that is only decryptable
with that bank's key, so a compromise of the platform store reveals tokens only.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time

_DEMO_KEY = "kavach-kyc::platform::demo::master::v1"
_DEMO_SEED = "bank-vault-seed-v1"
_DEMO_MODE = os.environ.get("KAVACH_DEMO_MODE", "1") != "0"

# In a real deployment the keys must arrive from the environment: refusing to start is
# better than silently signing sessions with the key that is published in this repo.
if not _DEMO_MODE and not os.environ.get("KAVACH_PLATFORM_KEY"):
    raise RuntimeError("KAVACH_PLATFORM_KEY must be set when KAVACH_DEMO_MODE=0")

_PLATFORM_KEY = os.environ.get("KAVACH_PLATFORM_KEY", _DEMO_KEY).encode()
_BANK_KEY_SEED = os.environ.get("KAVACH_BANK_KEY_SEED", _DEMO_SEED).encode()

SESSION_TTL_SECONDS = int(os.environ.get("KAVACH_SESSION_TTL", str(4 * 60 * 60)))


# --------------------------------------------------------------------------- #
# Tokenisation (deterministic, non-reversible, platform-wide so that banks can
# join on the same subject without ever exchanging the subject itself)
# --------------------------------------------------------------------------- #
def tokenize(value: str, namespace: str = "id") -> str:
    msg = f"{namespace}:{(value or '').strip().upper()}".encode()
    digest = hmac.new(_PLATFORM_KEY, msg, hashlib.sha256).hexdigest()
    return f"tok_{digest[:28]}"


def vpa_token(vpa: str) -> str:
    return tokenize(vpa, namespace="vpa")


# --------------------------------------------------------------------------- #
# Bank-local vault encryption: SHA-256 in counter mode as a keystream.
# --------------------------------------------------------------------------- #
def _bank_key(bank_code: str) -> bytes:
    return hashlib.sha256(_BANK_KEY_SEED + b"::" + bank_code.upper().encode()).digest()


def _keystream(key: bytes, nonce: bytes, length: int) -> bytes:
    out = bytearray()
    counter = 0
    while len(out) < length:
        out += hashlib.sha256(key + nonce + counter.to_bytes(4, "big")).digest()
        counter += 1
    return bytes(out[:length])


def encrypt_vault(bank_code: str, payload: dict) -> str:
    raw = json.dumps(payload, separators=(",", ":")).encode()
    nonce = secrets.token_bytes(12)
    ct = bytes(a ^ b for a, b in zip(raw, _keystream(_bank_key(bank_code), nonce, len(raw))))
    return base64.b64encode(nonce + ct).decode()


def decrypt_vault(bank_code: str, blob: str) -> dict:
    data = base64.b64decode(blob)
    nonce, ct = data[:12], data[12:]
    raw = bytes(a ^ b for a, b in zip(ct, _keystream(_bank_key(bank_code), nonce, len(ct))))
    return json.loads(raw.decode())


# --------------------------------------------------------------------------- #
# Masking helpers
# --------------------------------------------------------------------------- #
def mask_pan(pan: str) -> str:
    return f"XXXXXX{pan[-4:]}" if len(pan) >= 4 else "XXXXXX"


def mask_mobile(mobile: str) -> str:
    return f"XXXXXX{mobile[-4:]}" if len(mobile) >= 4 else "XXXXXX"


def mask_email(email: str) -> str:
    if "@" not in email:
        return "xxxx@xxxx"
    user, domain = email.split("@", 1)
    return f"{user[:2]}***@{domain}"


def mask_vpa(vpa: str) -> str:
    if "@" not in vpa:
        return vpa[:3] + "***"
    user, handle = vpa.split("@", 1)
    return f"{user[:2]}***@{handle}"


def mask_account(acct: str) -> str:
    return f"XXXXXXXX{acct[-4:]}" if len(acct) >= 4 else "XXXXXXXX"


# --------------------------------------------------------------------------- #
# Passwords + sessions
# --------------------------------------------------------------------------- #
def hash_password(password: str) -> str:
    salt = secrets.token_hex(8)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 60_000).hex()
    return f"pbkdf2${salt}${digest}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, salt, digest = stored.split("$")
    except ValueError:
        return False
    candidate = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 60_000).hex()
    return hmac.compare_digest(candidate, digest)


def _b64e(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def _b64d(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def issue_session(claims: dict, ttl: int | None = None) -> str:
    payload = dict(claims, exp=int(time.time()) + (ttl or SESSION_TTL_SECONDS))
    body = _b64e(json.dumps(payload, separators=(",", ":")).encode())
    sig = _b64e(hmac.new(_PLATFORM_KEY, body.encode(), hashlib.sha256).digest()[:24])
    return f"{body}.{sig}"


def read_session(token: str) -> dict | None:
    try:
        body, sig = token.split(".")
        expected = _b64e(hmac.new(_PLATFORM_KEY, body.encode(), hashlib.sha256).digest()[:24])
        if not hmac.compare_digest(sig, expected):
            return None
        claims = json.loads(_b64d(body))
    except Exception:
        return None
    if claims.get("exp", 0) < time.time():
        return None
    return claims


def sha256_hex(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()
