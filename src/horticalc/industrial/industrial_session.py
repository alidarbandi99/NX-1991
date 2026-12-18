"""Read-only flow observations, independent of recipe preparation."""
import time

from .industrial_modbus import read_registers
from .injection_observations import MeterObservation


def read_flow_observations(transport, profile, clock=time.time):
    binding = profile.modbus_read
    if binding is None:
        raise ValueError("Explicit Modbus mapping required")
    observations = {}
    for channel, mapping in binding.meters.items():
        started = clock()
        words = read_registers(transport, mapping.function, mapping.address, mapping.quantity)
        value = mapping.decode(words)
        profile.flowmeters[channel].convert(value)
        observations[channel] = MeterObservation(
            sampled_at_s=started, quality="unknown", raw_unit="register", raw=value
        )
    return observations
