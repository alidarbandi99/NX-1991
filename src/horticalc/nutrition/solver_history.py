from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from uuid import uuid4
from .. import __version__

from hashlib import sha256
import json
import logging
import os
import tempfile
import threading
from pathlib import Path
from typing import Any, TypeVar

from ..snapshot_identity import snapshot_fingerprint as snapshot_fingerprint

logger = logging.getLogger(__name__)

DEFAULT_SOLVER_HISTORY_LIMIT = 1000
MAX_SOLVER_HISTORY_LIMIT = 10000
SOLVER_HISTORY_SCHEMA_VERSION = 1

_history_lock = threading.RLock()


class SolverHistoryReadError(ValueError):
    """Existing history cannot be safely rewritten."""


# Retention needs only the pin flag. Cache no measurements or personal data.
_validated_pins: dict[bytes, bool] = {}


@dataclass(frozen=True)
class _UnchangedRow:
    line: str
    pinned: bool


_HistoryRow = TypeVar("_HistoryRow", bound=dict[str, Any] | _UnchangedRow)


def _atomic_write_entries(path: Path, entries: list[_HistoryRow]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            newline="\n",
            delete=False,
            dir=path.parent,
            prefix=f".{path.name}.tmp-",
        ) as temp_file:
            temp_path = Path(temp_file.name)
            for entry in entries:
                temp_file.write(
                    entry.line if isinstance(entry, _UnchangedRow)
                    else json.dumps(entry, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
                )
                temp_file.write("\n")
            temp_file.flush()
            os.fsync(temp_file.fileno())
        os.replace(temp_path, path)
    finally:
        if temp_path is not None:
            temp_path.unlink(missing_ok=True)


def _replace_entries(path: Path, entries: list[_HistoryRow]) -> None:
    if entries:
        _atomic_write_entries(path, entries)
    else:
        path.unlink(missing_ok=True)


def _is_pinned(entry: dict[str, Any] | _UnchangedRow) -> bool:
    if isinstance(entry, _UnchangedRow):
        return entry.pinned
    return entry.get("pinned") is True


def _retain_history(entries: list[_HistoryRow], limit: int) -> list[_HistoryRow]:
    unpinned_count = sum(not _is_pinned(entry) for entry in entries)
    unpinned_to_drop = max(0, unpinned_count - limit)
    retained = []
    for entry in entries:
        if _is_pinned(entry):
            retained.append(entry)
        elif unpinned_to_drop:
            unpinned_to_drop -= 1
        else:
            retained.append(entry)
    return retained


def _valid_entry(value: Any) -> bool:
    return (
        isinstance(value, dict)
        and value.get("schema_version") == SOLVER_HISTORY_SCHEMA_VERSION
        and isinstance(value.get("id"), str)
        and bool(value["id"])
        and isinstance(value.get("created_at"), str)
    )


def _read_entries_unlocked(
    path: Path, *, for_write: bool = False, preserve_rows: bool = False,
):
    entries = []
    try:
        lines = path.read_text(encoding="utf-8").split("\n")
    except FileNotFoundError:
        return []
    except (OSError, UnicodeError) as exc:
        if for_write:
            raise SolverHistoryReadError("Solver history is unreadable; original file preserved") from exc
        logger.warning("Unable to read solver history %s: %s", path, exc)
        return []
    for line_number, line in enumerate(lines, start=1):
        if not line.strip():
            continue
        if preserve_rows:
            digest = sha256(line.encode("utf-8")).digest()
            if digest in _validated_pins:
                entries.append(_UnchangedRow(line, _validated_pins[digest]))
                continue
        try:
            entry = json.loads(line)
        except json.JSONDecodeError as exc:
            if for_write:
                raise SolverHistoryReadError(
                    f"Invalid solver history line {line_number}; original file preserved"
                ) from exc
            logger.warning("Skipping invalid solver history line %s:%s: %s", path, line_number, exc)
            continue
        if not _valid_entry(entry):
            if for_write:
                raise SolverHistoryReadError(f"Invalid solver history entry {line_number}; original file preserved")
            logger.warning("Skipping invalid solver history entry %s:%s", path, line_number)
            continue
        if preserve_rows:
            # Reject non-finite numbers on first read, just like the atomic writer.
            json.dumps(entry, allow_nan=False)
            if len(_validated_pins) >= MAX_SOLVER_HISTORY_LIMIT:
                _validated_pins.clear()
            _validated_pins[digest] = _is_pinned(entry)
            entry = _UnchangedRow(line, _validated_pins[digest])
        entries.append(entry)
    return entries


def load_solver_history(path: Path) -> list[dict[str, Any]]:
    with _history_lock:
        return _read_entries_unlocked(path)


def history_limit_out_of_range(limit: int) -> bool:
    return limit < 0 or limit > MAX_SOLVER_HISTORY_LIMIT


def _validate_history_limit(limit: int) -> None:
    if history_limit_out_of_range(limit):
        raise ValueError("Invalid solver history limit")


def append_solver_history(path: Path, entry: dict[str, Any], limit: int) -> None:
    if not _valid_entry(entry):
        raise ValueError("Invalid solver history entry")
    _validate_history_limit(limit)
    with _history_lock:
        # Never reuse raw rows when editing an existing snapshot or its pin.
        entries = _read_entries_unlocked(path, for_write=True, preserve_rows=True)
        if limit:
            entries.append({**entry, "pinned": False})
        retained = _retain_history(entries, limit)
        _replace_entries(path, retained)


def trim_solver_history(path: Path, limit: int) -> int:
    _validate_history_limit(limit)
    with _history_lock:
        entries = _read_entries_unlocked(path, for_write=True)
        retained = _retain_history(entries, limit)
        if retained != entries:
            _replace_entries(path, retained)
        return len(retained)


def clear_solver_history(path: Path) -> int:
    with _history_lock:
        retained = [entry for entry in _read_entries_unlocked(path, for_write=True) if _is_pinned(entry)]
        _replace_entries(path, retained)
        return len(retained)


def set_solver_history_pinned(path: Path, entry_id: str, pinned: bool, limit: int) -> bool:
    _validate_history_limit(limit)
    with _history_lock:
        entries = _read_entries_unlocked(path, for_write=True)
        updated = False
        for index in range(len(entries) - 1, -1, -1):
            if entries[index]["id"] == entry_id:
                entries[index] = {**entries[index], "pinned": bool(pinned)}
                updated = True
                break
        if not updated:
            return False
        _replace_entries(path, _retain_history(entries, limit))
        return True


def solver_history_summaries(path: Path) -> list[dict[str, Any]]:
    summaries: list[dict[str, Any]] = []
    entries = list(reversed(load_solver_history(path)))
    entries.sort(key=lambda entry: not _is_pinned(entry))
    for entry in entries:
        setup = entry.get("setup") if isinstance(entry.get("setup"), dict) else {}
        result = entry.get("result") if isinstance(entry.get("result"), dict) else {}
        targets = result.get("targets_mg_per_l") if isinstance(result.get("targets_mg_per_l"), dict) else {}
        nitrogen_target = targets.get("N_total")
        if nitrogen_target is None:
            nitrogen_target = sum(float(targets.get(key, 0) or 0) for key in ("N_NO3", "N_NH4", "N_UREA"))
        summaries.append(
            {
                "id": entry["id"],
                "created_at": entry["created_at"],
                "pinned": _is_pinned(entry),
                **({"fingerprint": entry["fingerprint"]} if entry.get("fingerprint") else {}),
                "liters": result.get("liters", setup.get("liters", 0)),
                "solver_model": result.get("solver_model", ""),
                "targets_mg_per_l": {
                    "N_total": nitrogen_target,
                    "P": targets.get("P", 0),
                    "K": targets.get("K", 0),
                },
                "fertilizer_count": len(result.get("fertilizers") or []),
            }
        )
    return summaries


def solver_history_entry(path: Path, entry_id: str) -> dict[str, Any] | None:
    entry = next((entry for entry in reversed(load_solver_history(path)) if entry["id"] == entry_id), None)
    return None if entry is None else {**entry, "pinned": _is_pinned(entry)}


def compare_solver_snapshots(before: dict, after: dict) -> list[dict[str, Any]]:
    changes: list[dict[str, Any]] = []

    def walk(left, right, path):
        if isinstance(left, dict) and isinstance(right, dict):
            for key in sorted(left.keys() | right.keys()):
                if key not in left or key not in right:
                    changes.append(
                        {
                            "path": [*path, key],
                            "before": left.get(key),
                            "after": right.get(key),
                            "before_present": key in left,
                            "after_present": key in right,
                        }
                    )
                else:
                    walk(left[key], right[key], [*path, key])
        elif left != right:
            changes.append({"path": path, "before": left, "after": right})

    walk(before, after, [])
    return changes


def accept_solver_snapshot(path: Path, entry_id: str, fingerprint: str, reason: str, accepted_at: str) -> dict | None:
    with _history_lock:
        entries = _read_entries_unlocked(path, for_write=True)
        for entry in entries:
            if entry["id"] != entry_id:
                continue
            snapshot = entry.get("snapshot")
            if not isinstance(snapshot, dict) or snapshot_fingerprint(snapshot) != fingerprint:
                raise ValueError("Snapshot fingerprint does not match the stored version")
            previous = entry.get("acceptance")
            if previous is not None:
                if previous["fingerprint"] != fingerprint or previous["reason"] != reason:
                    raise ValueError("Version already has a distinct acceptance")
                return previous
            acceptance = {"fingerprint": fingerprint, "reason": reason, "accepted_at": accepted_at}
            entry["acceptance"] = acceptance
            entry["pinned"] = True
            _replace_entries(path, entries)
            return acceptance
    return None


def _history_calculation_snapshot(
    result_data: dict[str, Any],
    water_profile: dict[str, Any],
    *,
    materials, masses, compute_solution,
    urea_as_nh4: bool,
    ph_adjuster_names: list[str] | None = None,
) -> dict[str, Any]:
    calculation = compute_solution(
        {
            "liters": result_data["liters"],
            "fertilizers": result_data.get("fertilizers") or [],
            "ph_adjuster_names": ph_adjuster_names or [],
            "urea_as_nh4": urea_as_nh4,
        },
        materials(),
        masses(),
        water_mg_l=dict(water_profile.get("mg_per_l") or {}),
        osmosis_percent=float(water_profile.get("osmosis_percent", 0)),
        ro_water_mg_l=water_profile.get("ro_mg_per_l"),
    ).to_dict()
    return {
        "npk_metrics": calculation.get("npk_metrics") or {},
        "ec": calculation.get("ec") or {},
        "elements_mg_per_l": calculation.get("elements_mg_per_l") or {},
        "final_elements_verified_mg_per_l": calculation.get("final_elements_verified_mg_per_l") or {},
        "water_calculation_provisional": calculation.get("water_calculation_provisional", True),
    }


def record_solver_history(
    *, materials, masses, compute_solution, resolve_water, effective_solver_history_limit, solver_history_path,
    recipe: dict[str, Any],
    result_data: dict[str, Any],
    water_profile_data: dict[str, Any] | None,
) -> None:
    if os.environ.get("HORTICALC_TEST_DISABLE_SOLVER_HISTORY") == "1":
        return None
    limit = effective_solver_history_limit()
    if limit == 0:
        return None
    water_profile = resolve_water(water_profile_data)
    try:
        calculation = (result_data.get("delivery_plan") or {}).get("final_solution") or _history_calculation_snapshot(
            result_data,
            water_profile,
            materials=materials, masses=masses, compute_solution=compute_solution,
            urea_as_nh4=bool(recipe.get("urea_as_nh4")),
            ph_adjuster_names=recipe.get("ph_adjuster_names"),
        )
    except Exception:
        logger.exception("Unable to build printable calculation snapshot for solver history")
        calculation = {}

    fertilizer_kinds = {}
    for fertilizer in result_data.get("fertilizers") or []:
        name = str(fertilizer.get("name") or "")
        definition = materials().get(name)
        fertilizer_kinds[name] = "liquid" if definition is not None and definition.liquid else "solid"

    entry = {
        "schema_version": SOLVER_HISTORY_SCHEMA_VERSION,
        "id": str(uuid4()),
        "created_at": datetime.now(timezone.utc).isoformat(),
        "setup": {
            "liters": float(recipe.get("liters", result_data.get("liters", 10))),
            "targets": dict(recipe.get("targets") or {}),
            "water_profile": water_profile,
            "fertilizers_allowed": list(recipe.get("fertilizers_allowed") or []),
            "fixed_grams": dict(recipe.get("fixed_grams") or {}),
            "urea_as_nh4": bool(recipe.get("urea_as_nh4")),
            "solver_config": dict(recipe.get("solver_config") or {}),
        },
        "result": result_data,
        "fertilizer_kinds": fertilizer_kinds,
        "calculation": calculation,
    }
    if recipe.get("ph_adjuster_names"):
        entry["setup"]["ph_adjuster_names"] = list(recipe["ph_adjuster_names"])
    if recipe.get("stock_settings") is not None:
        entry["setup"]["stock_settings"] = recipe["stock_settings"]
    if recipe.get("solution_chemistry") is not None:
        entry["setup"]["solution_chemistry"] = recipe["solution_chemistry"]
    if recipe.get("inventory_uncertainty") is not None:
        entry["setup"]["inventory_uncertainty"] = recipe["inventory_uncertainty"]
    if recipe.get("fertilizer_prices_per_kg") is not None:
        entry["setup"]["fertilizer_prices_per_kg"] = recipe["fertilizer_prices_per_kg"]
    if recipe.get("fertilizer_stock_kg") is not None:
        entry["setup"]["fertilizer_stock_kg"] = recipe["fertilizer_stock_kg"]
    if recipe.get("nutrient_bounds_mg_per_l"):
        entry["setup"]["nutrient_bounds_mg_per_l"] = recipe["nutrient_bounds_mg_per_l"]
    if recipe.get("advisory_nutrient_bounds"):
        entry["setup"]["advisory_nutrient_bounds"] = True
    snapshot = {
        "engine_version": __version__,
        "setup": entry["setup"],
        "fertilizer_assays": {
            name: asdict(materials()[name]) for name in sorted(entry["setup"]["fertilizers_allowed"])
        },
        "molar_masses": masses(),
        "doses": result_data.get("fertilizers") or [],
        "application_status": result_data["nutrient_diagnostics"].get("feasibility", {}).get("application_status"),
    }
    entry["snapshot"] = snapshot
    fingerprint = snapshot_fingerprint(snapshot)
    entry["fingerprint"] = fingerprint
    append_solver_history(solver_history_path(), entry, limit)
