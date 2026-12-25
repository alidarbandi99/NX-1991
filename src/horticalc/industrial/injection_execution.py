"""Private injection execution rehearsal using the existing PLC dispatcher.
No network or physical actuator access is available through this transport.
"""
import struct
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, model_validator

from .industrial_control import LocalDispatcher, Mailbox, SetpointEncoding
from .industrial_modbus import ModbusError
from .injection_equipment import Channel


class InjectionStep(BaseModel):
    model_config = ConfigDict(extra='forbid')
    setpoints: dict[Channel, Annotated[FiniteFloat, Field(ge=0, le=100, strict=True)]]

class InjectionProject(BaseModel):
    model_config = ConfigDict(extra='forbid')
    steps: list[InjectionStep] = Field(min_length=1, max_length=100)

    @model_validator(mode='after')
    def channels_match(self):
        channels = set(self.steps[0].setpoints)
        if not channels or any(set(s.setpoints) != channels for s in self.steps):
            raise ValueError('All steps must specify the same nonempty channel set')
        if 'direct' in channels and len(channels) != 1:
            raise ValueError('Direct and independent tank channels cannot be mixed in one rehearsal')
        return self

class VirtualPLC:
    def __init__(self, mailbox):
        self.mailbox = mailbox
        self.sequence = 0
        self.values = [0] * len(mailbox.channel_order)
        self.scan_deadline = None

    def exchange(self, pdu):
        function, address, count = struct.unpack('>BHH', pdu[:5])
        m = self.mailbox
        if function == 3 and address == m.status_address and count == 3:
            values = [1, 0, self.sequence]
        elif function == 3 and address == m.acknowledgement_address and count == len(self.values)+2:
            values = [self.sequence, 1, *self.values]
        elif function == 16 and address == m.command_address and count == len(self.values)+2:
            if len(pdu) != 6+2*count or pdu[5] != 2*count:
                raise ModbusError('Invalid virtual write')
            seq, lease, *values = struct.unpack('>'+'H'*count, pdu[6:])
            if seq != self.sequence+1 or lease != m.lease_ms:
                raise ModbusError('Invalid virtual command sequence or lease')
            self.sequence, self.values = seq, values
            return pdu[:5]
        else:
            raise ModbusError('Unsupported virtual PLC operation')
        return bytes([3, count*2])+struct.pack('>'+'H'*count, *values)

def execute_project(project: InjectionProject):
    channels = sorted(project.steps[0].setpoints)
    mailbox = Mailbox(status_address=0, command_address=32, acknowledgement_address=64,
        lease_ms=2000, acknowledgement_timeout_s=1, channel_order=channels,
        encodings={c:SetpointEncoding(unit='percent', units_per_register=0.01,
            minimum=0, maximum=100, maximum_rounding_error=0.005001) for c in channels})
    plc = VirtualPLC(mailbox)
    dispatcher = LocalDispatcher(plc, mailbox)
    receipts = []
    for step in [*project.steps, InjectionStep(setpoints=dict.fromkeys(channels, 0))]:
        receipt = dispatcher.send({c:{'unit':'percent','value':v} for c,v in step.setpoints.items()}, local_operator_approved=True)
        receipts.append({'setpoints':step.setpoints, **receipt})
    return {'mode':'simulation','physical_actuation':False,'channels':channels,
        'receipts':receipts,'stopped':all(v == 0 for v in plc.values)}
