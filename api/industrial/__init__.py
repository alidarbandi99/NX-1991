"""Industrial equipment and transport API; no nutrient solver or lab state."""

import sys
import threading

from fastapi import APIRouter, HTTPException, Request

from api.industrial.payload_v1 import StockSettingsMigrationRequest
from horticalc.industrial.industrial_monitor import (
    ConnectionProbeConfig,
    WiredMonitorRequest,
    probe_connection,
    read_wired_monitor,
)
from horticalc.industrial.injection_equipment import EquipmentProfile, FlowmeterSample
from horticalc.industrial.injection_gateway import (
    GatewayAcceptRequest,
    GatewayReviewRequest,
    SimulationRequestTransfer,
    WindowsBLEProbeRequest,
    accept_gateway_frame,
    review_gateway_frame,
    simulation_request_transfer,
)
from horticalc.industrial.modbus_read import ModbusReadRequest, review_modbus_read
from horticalc.industrial.stock_acid import IrrigationAcidAdvice, WaterAcidAdvice
from horticalc.industrial.stock_models import StockSettings, migrate_stock_settings

router = APIRouter()


def _require_local_client(request: Request, detail: str) -> None:
    if request.client is None or request.client.host not in {"127.0.0.1", "::1"}:
        raise HTTPException(status_code=403, detail=detail)


@router.post("/stock-solutions/equipment-profile/validate")
def validate_equipment_profile(payload: EquipmentProfile) -> dict:
    return payload.descriptor()


_wired_probe_lock = threading.Lock()


@router.post("/stock-solutions/modbus/connection-probe")
def modbus_connection_probe(payload: ConnectionProbeConfig, request: Request) -> dict:
    if sys.platform == "emscripten":
        raise HTTPException(status_code=501, detail="Wired diagnostics require the local desktop runtime")
    _require_local_client(request, "Local desktop connection probe only")
    if not _wired_probe_lock.acquire(blocking=False):
        raise HTTPException(status_code=409, detail="Another wired connection probe is active")
    try:
        return probe_connection(payload)
    except (OSError, ValueError, OverflowError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        _wired_probe_lock.release()


@router.post("/stock-solutions/modbus/monitor")
def modbus_monitor(payload: WiredMonitorRequest, request: Request) -> dict:
    if sys.platform == "emscripten":
        raise HTTPException(status_code=501, detail="Wired monitoring requires the local desktop runtime")
    _require_local_client(request, "Local desktop monitoring only")
    try:
        return read_wired_monitor(payload)
    except (OSError, ValueError, OverflowError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/stock-solutions/modbus/read-preview")
def modbus_read_preview(payload: ModbusReadRequest) -> dict:
    try:
        return review_modbus_read(payload)
    except (ValueError, OverflowError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


_windows_ble_lock = threading.Lock()


@router.post("/stock-solutions/gateway/windows-receipt-probe")
def windows_ble_receipt_probe(payload: WindowsBLEProbeRequest, request: Request) -> dict:
    if sys.platform != "win32":
        raise HTTPException(status_code=501, detail="Native BLE receipt transport requires Windows")
    _require_local_client(request, "Local desktop BLE only")
    from horticalc.industrial.windows_ble import exchange_windows_receipt_probe

    if not _windows_ble_lock.acquire(blocking=False):
        raise HTTPException(status_code=409, detail="Another Windows BLE transaction is active")
    try:
        return exchange_windows_receipt_probe(payload)
    except (OSError, ValueError, OverflowError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        _windows_ble_lock.release()


@router.post("/stock-solutions/gateway/simulation-request")
def prepare_simulation_request(payload: SimulationRequestTransfer) -> dict:
    try:
        return simulation_request_transfer(payload)
    except (ValueError, OverflowError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/stock-solutions/gateway/review")
def review_ble_gateway(payload: GatewayReviewRequest) -> dict:
    return review_gateway_frame(payload)


@router.post("/stock-solutions/gateway/accept")
def accept_ble_gateway(payload: GatewayAcceptRequest) -> dict:
    try:
        return accept_gateway_frame(payload)
    except (OSError, ValueError, OverflowError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/stock-solutions/flowmeter/convert")
def convert_flowmeter_sample(payload: FlowmeterSample) -> dict:
    try:
        return payload.convert()
    except (ValueError, OverflowError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/schema/acid-bank")
def acid_bank_schema() -> dict:
    """Expose the actual validated acid types for each use, not commercial assays."""
    return {
        "irrigation": IrrigationAcidAdvice.model_json_schema()["properties"]["chemical"]["enum"],
        "preparation": WaterAcidAdvice.model_json_schema()["properties"]["chemical"]["enum"],
    }



@router.post("/stock-solutions/migrate-settings", response_model=StockSettings)
def stock_settings_migration(payload: StockSettingsMigrationRequest) -> StockSettings:
    try:
        return migrate_stock_settings(payload.settings)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

