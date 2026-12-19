"""Independent local PLC mailbox and transport safety primitives."""
import math
import threading
import time
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, model_validator

from .industrial_modbus import ModbusError, read_budget, read_registers, write_registers
from .injection_equipment import Channel

Register = Annotated[int, Field(ge=0, le=65535)]


class SetpointEncoding(BaseModel):
    model_config = ConfigDict(extra="forbid")
    unit: Literal["Hz", "rpm", "percent", "mA"] | None = None
    units_per_register: FiniteFloat = Field(gt=0)
    minimum: FiniteFloat = Field(ge=0)
    maximum: FiniteFloat = Field(gt=0)
    maximum_rounding_error: FiniteFloat = Field(ge=0)

    @model_validator(mode="after")
    def check_limits(self):
        if self.minimum > self.maximum:
            raise ValueError("Reversed setpoint encoding limits")
        if self.unit == "percent" and self.maximum > 100:
            raise ValueError("Percentage encoding exceeds 100")
        return self

    def encode(self, value):
        if type(value) not in (int, float) or not math.isfinite(value):
            raise ValueError("Setpoint must be a finite numeric value")
        if not self.minimum <= value <= self.maximum or (self.unit == "percent" and value > 100):
            raise ValueError("Setpoint outside approved limits")
        raw = round(value / self.units_per_register)
        if not 0 <= raw <= 65535 or abs(raw * self.units_per_register - value) > self.maximum_rounding_error:
            raise ValueError("Setpoint cannot be represented within approved accuracy")
        rounded = raw * self.units_per_register
        if not self.minimum <= rounded <= self.maximum or (self.unit == "percent" and rounded > 100):
            raise ValueError("Rounded setpoint outside approved limits")
        return raw


class Mailbox(BaseModel):
    """Installation-specific PLC contract; no factory addresses or implicit start command."""

    model_config = ConfigDict(extra="forbid")
    status_address: Register
    command_address: Register
    acknowledgement_address: Register
    lease_ms: int = Field(gt=0, le=10000)
    acknowledgement_timeout_s: FiniteFloat = Field(gt=0, le=10)
    channel_order: list[Channel] = Field(min_length=1, max_length=13)
    encodings: dict[Channel, SetpointEncoding]

    @model_validator(mode="after")
    def check_layout(self):
        channels = set(self.channel_order)
        if len(channels) != len(self.channel_order) or channels != set(self.encodings):
            raise ValueError("Mailbox channels must be unique and fully encoded")
        size = len(channels) + 2
        ranges = [
            set(range(self.status_address, self.status_address + 3)),
            set(range(self.command_address, self.command_address + size)),
            set(range(self.acknowledgement_address, self.acknowledgement_address + size)),
        ]
        if max(set.union(*ranges)) > 65535 or any(
            left & right for index, left in enumerate(ranges) for right in ranges[index + 1 :]
        ):
            raise ValueError("Mailbox ranges overlap or exceed register space")
        if self.acknowledgement_timeout_s * 1000 >= self.lease_ms:
            raise ValueError("Acknowledgement timeout must be shorter than PLC lease")
        return self

    def validate_measurements(self, profile, instruments):
        """The command mailbox must never alias holding-register sensor evidence."""
        instruments.validate_profile(profile)
        size = len(self.channel_order) + 2
        mailbox = set(range(self.status_address, self.status_address + 3))
        mailbox.update(range(self.command_address, self.command_address + size))
        mailbox.update(range(self.acknowledgement_address, self.acknowledgement_address + size))
        mappings = [
            (instruments.flow_headers[channel], mapping) for channel, mapping in profile.modbus_read.meters.items()
        ] + [(instruments.process_headers[name], mapping) for name, mapping in instruments.process.items()]
        for address, mapping in mappings:
            if mapping.function == 3 and mailbox.intersection(range(address, mapping.address + mapping.quantity)):
                raise ValueError("PLC mailbox overlaps measurement registers")
        for address in instruments.counters.values():
            if mailbox.intersection(range(address, address + (9 if instruments.timestamped else 3))):
                raise ValueError("PLC mailbox overlaps counter registers")

    def encode_setpoints(self, setpoints, *, require_declared_units=False):
        if not isinstance(setpoints, dict) or set(setpoints) != set(self.channel_order):
            raise ValueError("Setpoints do not match approved mailbox channels")
        values = []
        for channel in self.channel_order:
            encoding = self.encodings[channel]
            point = setpoints[channel]
            if not isinstance(point, dict) or "value" not in point:
                raise ValueError("Setpoint requires a declared numeric value")
            if require_declared_units and encoding.unit is None:
                raise ValueError("Register encoding must declare a calibrated pump unit")
            if encoding.unit is not None and point.get("unit") != encoding.unit:
                raise ValueError("Setpoint unit differs from approved register encoding")
            values.append(encoding.encode(point["value"]))
        return values


class LocalDispatcher:
    """Single local owner. A failed transaction latches; no automatic retry or rearm."""

    def __init__(self, transport, mailbox: Mailbox):
        self.transport = transport
        self.mailbox = mailbox
        self.latched = False
        self._dispatch_lock = threading.Lock()

    def send(self, setpoints, *, local_operator_approved: bool):
        if not self._dispatch_lock.acquire(blocking=False):
            raise ValueError("Another dispatch is active")
        try:
            return self._send_exclusive(setpoints, local_operator_approved=local_operator_approved)
        finally:
            self._dispatch_lock.release()

    def _send_exclusive(self, setpoints, *, local_operator_approved: bool):
        if self.latched or local_operator_approved is not True:
            raise ValueError("Explicit local approval required; latched dispatcher cannot restart")
        mailbox = self.mailbox
        try:
            values = mailbox.encode_setpoints(setpoints, require_declared_units=True)
            permit, fault, last_sequence = read_registers(self.transport, 3, mailbox.status_address, 3)
            if permit != 1 or fault != 0 or last_sequence >= 65535:
                raise ModbusError("PLC local permit, fault or sequence prevents dispatch")
            sequence = last_sequence + 1
            deadline = time.monotonic() + mailbox.acknowledgement_timeout_s
            with read_budget(self.transport, mailbox.acknowledgement_timeout_s):
                write_registers(self.transport, mailbox.command_address, [sequence, mailbox.lease_ms, *values])
                while time.monotonic() < deadline:
                    ack = read_registers(self.transport, 3, mailbox.acknowledgement_address, len(values) + 2)
                    if ack[0] == sequence:
                        if ack[1] != 1 or list(ack[2:]) != values or time.monotonic() >= deadline:
                            raise ModbusError("PLC rejected, altered or expired command")
                        permit, fault, applied = read_registers(self.transport, 3, mailbox.status_address, 3)
                        if permit != 1 or fault != 0 or applied != sequence or time.monotonic() >= deadline:
                            raise ModbusError("PLC state changed before verification")
                        return {
                            "sequence": sequence,
                            "acknowledged": True,
                            "readback_registers": values,
                            "verified_at_s": time.time(),
                        }
                    if ack[0] != last_sequence:
                        raise ModbusError("Unexpected PLC acknowledgement sequence")
                    time.sleep(min(0.01, max(0, deadline - time.monotonic())))
                raise ModbusError("PLC acknowledgement timed out")
        except BaseException:
            # Even interruption or an unexpected transport failure leaves command state uncertain.
            self.latched = True
            raise


class PLCPanelIntent(BaseModel):
    """HMI request metadata; declared identity is not authentication."""

    model_config = ConfigDict(extra="forbid")
    route: Literal["wired", "ble", "local"]
    action: Literal["claim", "release", "apply_recipe", "stop"]
    operator_id: str = Field(min_length=1, max_length=80, pattern=r"^[a-zA-Z0-9_-]+$")
    request_id: str = Field(min_length=1, max_length=120, pattern=r"^[a-zA-Z0-9_-]+$")
    expected_revision: int = Field(strict=True, ge=0, le=2**53 - 1)
