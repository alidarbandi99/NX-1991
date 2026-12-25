"""Industrial-owned manual observation replay; never calculates or sends actuator commands."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .industrial_control import IndustrialFiniteFloat


class Observation(BaseModel):
    model_config = ConfigDict(extra='forbid')
    elapsed_s: IndustrialFiniteFloat = Field(ge=0)
    ph: IndustrialFiniteFloat = Field(ge=0, le=14)
    communication_ok: bool = Field(strict=True)


class AcidSimulation(BaseModel):
    model_config = ConfigDict(extra='forbid')
    session_id: str = Field(min_length=1, max_length=120, pattern=r'^[a-zA-Z0-9_-]+$')
    target_ph: IndustrialFiniteFloat = Field(ge=0, le=14)
    max_gap_s: IndustrialFiniteFloat = Field(gt=0, le=3600)
    steps: list[Observation] = Field(min_length=1, max_length=500)
    stop_requested: bool = Field(default=False, strict=True)
    hardware_command: Literal[False] = False

    @field_validator("hardware_command", mode="before")
    @classmethod
    def strict_no_command(cls, value):
        if value is not False:
            raise ValueError("Hardware commands are not supported by replay")
        return value


def replay(payload: AcidSimulation) -> dict:
    rows = []
    stopped = False
    previous = None
    for step in payload.steps:
        if stopped:
            break
        gap = None if previous is None else step.elapsed_s - previous
        reason = None
        if not step.communication_ok:
            reason = 'communication_lost'
        elif gap is not None and not 0 < gap <= payload.max_gap_s:
            reason = 'invalid_sample_interval'
        stopped = reason is not None
        rows.append({**step.model_dump(), 'ph_error': step.ph - payload.target_ph,
                     'accepted': not stopped, 'stop_reason': reason})
        previous = step.elapsed_s
    return {'session_trace': {'session_id': payload.session_id,
            'source': 'bounded_software_simulation', 'hardware_command': False,
            'execution_authorized': False, 'calibration_verified': False,
            'stop_latched': stopped or payload.stop_requested, 'rows': rows,
            'target_ph': payload.target_ph, 'processed_count': len(rows),
            'unprocessed_count': len(payload.steps) - len(rows)}}
