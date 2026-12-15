"""Shared canonical fingerprint for nutrition, preparation and industrial evidence."""

import hashlib
import json


def snapshot_fingerprint(snapshot: dict) -> str:
    payload = json.dumps(snapshot, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def material_fingerprint(material) -> str:
    definition = {
        "name": material.name,
        "liquid": material.liquid,
        "weight_factor": float(material.weight_factor),
        "comp": {key: float(value) for key, value in material.comp.items() if value},
    }
    if material.chemistry_identity is not None:
        definition["chemistry_identity"] = material.chemistry_identity
    return hashlib.sha256(json.dumps(definition, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()
