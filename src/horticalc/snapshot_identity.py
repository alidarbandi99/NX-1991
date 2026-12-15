"""Shared canonical fingerprint for nutrition, preparation and industrial evidence."""

import hashlib
import json


def snapshot_fingerprint(snapshot: dict) -> str:
    payload = json.dumps(snapshot, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()
