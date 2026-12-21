# OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
"""Industrial equipment and transport API; no nutrient solver or lab state."""

import sys
import threading

from fastapi import APIRouter, HTTPException, Request
from horticalc.industrial.panel_simulation import PanelSimulation, review_panel_simulation
from horticalc.industrial.acid_simulation import AcidSimulation, replay

from horticalc.industrial.industrial_monitor import (
    ConnectionProbeConfig,
    WiredMonitorRequest,
    probe_connection,
    read_wired_monitor,
)
from horticalc.industrial.industrial_session import ObservationReview, review_manual_observations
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
    if not _wired_probe_lock.acquire(blocking=False):
        raise HTTPException(status_code=409, detail="Another wired operation is active")
    try:
        return read_wired_monitor(payload)
    except (OSError, ValueError, OverflowError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        _wired_probe_lock.release()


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


@router.post("/stock-solutions/acid-feedback/trace")
def acid_feedback_trace(payload: AcidSimulation) -> dict:
    """Replay explicit observations without actuator authorization."""
    return replay(payload)




@router.post('/stock-solutions/acid-feedback/manual-replay')
def acid_feedback_manual_replay(payload: AcidSimulation) -> dict:
    return replay(payload)


@router.get("/stock-solutions/industrial-runtime/capabilities")
def industrial_runtime_capabilities() -> dict:
    """Describe transport availability without opening a device or authorizing writes."""
    return {
        "schema_version": 1,
        "wired_native_runtime": sys.platform != "emscripten",
        "windows_ble_runtime": sys.platform == "win32",
        "acid_observation_replay": True,
        "hardware_command_api": False,
        "injection_rehearsal": True,
        "rehearsal_tank_limit": 12,
        "planning_tank_limit": 24,
    }

from horticalc.industrial.injection_execution import InjectionProject, execute_project
from horticalc.industrial.industrial_modbus import ModbusError

@router.post('/stock-solutions/industrial-runtime/injection-rehearsal')
def injection_rehearsal(payload: InjectionProject) -> dict:
    try:
        return execute_project(payload)
    except (ValueError, ModbusError) as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc

# Explicit numeric handoff; no nutrition imports, network calls or actuator authority.
from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator
from horticalc.industrial.industrial_control import IndustrialFiniteFloat
from horticalc.snapshot_identity import snapshot_fingerprint


class InjectionNumericHandoff(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)
    schema_id: Literal['agrinest.injection.numeric.v1'] = Field(alias='schema')
    values: dict[str, Annotated[IndustrialFiniteFloat, Field(ge=0)]]

    @model_validator(mode='after')
    def validate_channels(self):
        keys = set(self.values)
        channels = keys - {'carrier_liters'}
        allowed = {f'dose_{c}_liters' for c in 'ABCDEFGHIJKL'}
        if self.values.get('carrier_liters', 0) <= 0 or not channels:
            raise ValueError('Positive carrier volume and explicit channel doses required')
        if channels != {'dose_direct_liters'} and not channels <= allowed:
            raise ValueError('Invalid or mixed injection channels')
        return self


@router.post('/stock-solutions/industrial-runtime/numeric-handoff')
def accept_numeric_handoff(payload: InjectionNumericHandoff) -> dict:
    """Review a user-supplied numeric document without saving or executing it."""
    document = payload.model_dump(by_alias=True)
    return {'document': document, 'fingerprint': snapshot_fingerprint(document),
            'requires_operator_review': True, 'execution_authorized': False,
            'hardware_command': False, 'persisted': False}


@router.post("/stock-solutions/industrial-runtime/observation-review")
def manual_observation_review(payload: ObservationReview) -> dict:
    try:
        return review_manual_observations(payload)
    except (ValueError, OverflowError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


# Numeric diagnostic programs are owned by industry. No recipe, storage or transport.
from horticalc.industrial.volume_review import VolumeProgram, InjectionSettings, review_delivery, ExpansionReview, review_expansion
from horticalc.industrial.volume_session import SessionPreviewSettings, preview_injection_session
from horticalc.industrial.volume_trace import SessionTraceSettings, preview_session_trace


from typing import Annotated
from pydantic import Discriminator, Tag


def _volume_review_kind(value):
    # Select by the existing contract shape, not by a failed validation of
    # unrelated models. Extra fields remain forbidden in the selected model.
    if isinstance(value, SessionTraceSettings):
        return "trace"
    if isinstance(value, SessionPreviewSettings):
        return "session"
    if isinstance(value, InjectionSettings):
        return "delivery"
    if isinstance(value, dict):
        if "initial" in value:
            return "trace"
        if "session_id" in value:
            return "session"
        return "delivery"
    return None


class VolumeReviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    program: VolumeProgram
    review: Annotated[
        Annotated[InjectionSettings, Tag("delivery")]
        | Annotated[SessionPreviewSettings, Tag("session")]
        | Annotated[SessionTraceSettings, Tag("trace")],
        Discriminator(_volume_review_kind),
    ]


@router.post("/stock-solutions/industrial-runtime/volume-review")
def volume_review(payload: VolumeReviewRequest) -> dict:
    try:
        balance = payload.program.balance()
        if isinstance(payload.review, SessionTraceSettings):
            return preview_session_trace(balance, payload.review)
        if isinstance(payload.review, SessionPreviewSettings):
            return preview_injection_session(balance, payload.review)
        return review_delivery(balance, payload.review)
    except (ValueError, OverflowError, ZeroDivisionError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/stock-solutions/industrial-runtime/expansion-review")
def expansion_review(payload: ExpansionReview) -> dict:
    try:
        return review_expansion(payload)
    except (ValueError, OverflowError, ZeroDivisionError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

@router.post("/stock-solutions/industrial-runtime/panel-review")
def panel_review(payload: PanelSimulation) -> dict:
    """Review signed observations only. No transport or execution path."""
    try:
        report = review_panel_simulation(payload)
    except (ValueError, OverflowError, ZeroDivisionError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {
        **report, "schema_version": 1, "session_id": payload.session_id,
        "evaluated_at_s": payload.evaluated_at_s,
        "equipment_profile_fingerprint": payload.profile_fingerprint,
    }
