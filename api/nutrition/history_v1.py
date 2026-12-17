"""Nutrition history HTTP ownership; application supplies storage and current catalogue."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException

from api.nutrition.payload_v1 import SolverAcceptancePayload, SolverHistoryPinPayload
from horticalc.nutrition.chemistry import Fertilizer
from horticalc.nutrition.solver_history import (
    DEFAULT_SOLVER_HISTORY_LIMIT,
    SolverHistoryReadError,
    history_limit_out_of_range,
    accept_solver_snapshot,
    clear_solver_history,
    compare_solver_snapshots,
    set_solver_history_pinned,
    solver_history_entry,
    solver_history_summaries,
)
from horticalc.nutrition.paths import user_solver_history_path
from horticalc.nutrition.chemistry import material_fingerprint
from horticalc.snapshot_identity import snapshot_fingerprint


def create_history_router(*, history_path, history_limit, current_fertilizers):
    router = APIRouter()

    @router.get("/solver-history")
    def solver_history() -> dict[str, Any]:
        return {
            "entries": solver_history_summaries(history_path()),
            "limit": history_limit(),
        }


    def _solver_history_restore_evidence(entry: dict[str, Any]) -> dict[str, Any]:
        snapshot = entry.get("snapshot")
        if snapshot is None:
            return {"status": "legacy", "materials": []}
        try:
            if not isinstance(snapshot, dict) or snapshot_fingerprint(snapshot) != entry.get("fingerprint"):
                return {"status": "unverifiable", "materials": []}
            assays = snapshot["fertilizer_assays"]
            if set(assays) != set(entry["setup"]["fertilizers_allowed"]) or entry["setup"] != snapshot["setup"]:
                return {"status": "unverifiable", "materials": []}
            fertilizers = current_fertilizers()
            changed = []
            for name, definition in assays.items():
                current = fertilizers.get(name)
                archived = Fertilizer(**definition)
                if (
                    current is None
                    or material_fingerprint(current) != material_fingerprint(archived)
                    or current.solver_max_dose_per_l != archived.solver_max_dose_per_l
                ):
                    changed.append(name)
            return {"status": "changed" if changed else "matched", "materials": sorted(changed)}
        except (AttributeError, KeyError, TypeError, ValueError):
            return {"status": "unverifiable", "materials": []}


    @router.get("/solver-history/{entry_id}")
    def solver_history_detail(entry_id: str) -> dict[str, Any]:
        entry = solver_history_entry(history_path(), entry_id)
        if entry is None:
            raise HTTPException(status_code=404, detail="Solver history entry not found")
        return {**entry, "restore_evidence": _solver_history_restore_evidence(entry)}


    @router.put("/solver-history/{entry_id}")
    def put_solver_history_entry(entry_id: str, payload: SolverHistoryPinPayload) -> dict[str, Any]:
        try:
            updated = set_solver_history_pinned(
                history_path(),
                entry_id,
                payload.pinned,
                history_limit(),
            )
        except SolverHistoryReadError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        if not updated:
            raise HTTPException(status_code=404, detail="Solver history entry not found")
        return {"status": "ok", "pinned": payload.pinned}


    @router.post("/solver-history/{entry_id}/accept")
    def accept_solver_history(entry_id: str, payload: SolverAcceptancePayload) -> dict:
        reason = payload.reason.strip()
        if not reason:
            raise HTTPException(status_code=400, detail="Acceptance requires a reason")
        try:
            acceptance = accept_solver_snapshot(
                history_path(), entry_id, payload.fingerprint, reason, datetime.now(timezone.utc).isoformat()
            )
        except ValueError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        if acceptance is None:
            raise HTTPException(status_code=404, detail="Solver history entry not found")
        return acceptance


    @router.get("/solver-history/{entry_id}/compare/{other_id}")
    def compare_solver_history(entry_id: str, other_id: str) -> dict:
        path = history_path()
        before = solver_history_entry(path, entry_id)
        after = solver_history_entry(path, other_id)
        if before is None or after is None:
            raise HTTPException(status_code=404, detail="Solver history entry not found")
        if not isinstance(before.get("snapshot"), dict) or not isinstance(after.get("snapshot"), dict):
            raise HTTPException(status_code=409, detail="Both entries require a recorded snapshot")
        return {
            "before_fingerprint": snapshot_fingerprint(before["snapshot"]),
            "after_fingerprint": snapshot_fingerprint(after["snapshot"]),
            "changes": compare_solver_snapshots(before["snapshot"], after["snapshot"]),
        }


    @router.delete("/solver-history")
    def delete_solver_history() -> dict[str, str]:
        try:
            clear_solver_history(history_path())
        except SolverHistoryReadError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        return {"status": "ok"}

    return (
        router,
        solver_history,
        solver_history_detail,
        put_solver_history_entry,
        accept_solver_history,
        compare_solver_history,
        delete_solver_history,
        _solver_history_restore_evidence,
    )


def create_history_services(*, portable_layout, load_preferences, trim_history, history_path):
    def _solver_history_path() -> Path:
        return user_solver_history_path(portable_layout().root)


    def _effective_solver_history_limit(preferences_data: dict[str, Any] | None = None) -> int:
        values = preferences_data if preferences_data is not None else load_preferences()
        value = values.get("solver_history_limit", DEFAULT_SOLVER_HISTORY_LIMIT)
        if isinstance(value, bool) or not isinstance(value, int):
            return DEFAULT_SOLVER_HISTORY_LIMIT
        if history_limit_out_of_range(value):
            return DEFAULT_SOLVER_HISTORY_LIMIT
        return value


    def _trim_history_for_preferences(data: dict[str, Any]) -> None:
        try:
            trim_history(history_path(), _effective_solver_history_limit(data))
        except SolverHistoryReadError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc

    return _solver_history_path, _effective_solver_history_limit, _trim_history_for_preferences
