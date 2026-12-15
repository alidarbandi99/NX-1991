"""Canonical validated injection meter observations and counter continuity."""

import math
from types import SimpleNamespace
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat

from .injection_equipment import plc_sequence_advances


CounterValue = Annotated[int, Field(strict=True, ge=0, le=2**53 - 1)]


class CounterCheckpoint(BaseModel):
    model_config = ConfigDict(extra="forbid")
    epoch: str = Field(min_length=1, max_length=80)
    count: CounterValue
    sampled_at_s: FiniteFloat | None = Field(default=None, ge=0, exclude_if=lambda value: value is None)
    quality: Literal["good", "fault", "unknown"] | None = Field(default=None, exclude_if=lambda value: value is None)
    sequence: CounterValue | None = Field(default=None, exclude_if=lambda value: value is None)
    event: Literal["normal", "reset", "overflow"] | None = Field(default=None, exclude_if=lambda value: value is None)


class MeterObservation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sampled_at_s: FiniteFloat = Field(ge=0)
    quality: Literal["good", "fault", "unknown"]
    raw_unit: Literal["Hz", "mA", "V", "register"]
    raw: FiniteFloat | None = None
    counter: CounterCheckpoint | None = None
    sample_time_source: Literal["plc", "host_read"] | None = Field(default=None, exclude_if=lambda value: value is None)


def _counter_has_evidence(counter):
    return any(value is not None for value in (counter.sampled_at_s, counter.quality, counter.sequence, counter.event))


def _counter_evidence_complete(counter):
    return (
        counter.sampled_at_s is not None
        and counter.quality == "good"
        and counter.sequence is not None
        and counter.event == "normal"
    )


def _counter_volume(settings, channel, sample, calibration):
    start = settings.counter_baselines.get(channel)
    previous = settings.previous_counters.get(channel)
    current = sample.counter
    if start is None and previous is None and current is None:
        return None, "not_declared"
    if start is None or previous is None or current is None or calibration.pulses_per_liter is None:
        return None, "counter_evidence_incomplete"
    if current.event in ("reset", "overflow"):
        return None, "counter_discontinuity"
    if any(
        _counter_has_evidence(checkpoint) and not _counter_evidence_complete(checkpoint)
        for checkpoint in (start, previous)
    ):
        return None, "counter_evidence_invalid"
    if (
        start.sampled_at_s is not None
        and previous.sampled_at_s is not None
        and (
            start.sampled_at_s > previous.sampled_at_s
            or (start.sampled_at_s == previous.sampled_at_s and start != previous)
        )
    ):
        return None, "counter_discontinuity"
    has_evidence = _counter_has_evidence(current)
    had_evidence = _counter_has_evidence(previous) or _counter_has_evidence(start)
    if had_evidence and not has_evidence:
        return None, "counter_evidence_invalid"
    if has_evidence:
        if (
            current.sampled_at_s is None
            or current.quality != "good"
            or current.sequence is None
            or current.event is None
            or not 0 <= settings.evaluated_at_s - current.sampled_at_s <= settings.max_sample_age_s
        ):
            return None, "counter_evidence_invalid"
        if previous.sampled_at_s is not None and (
            current.sampled_at_s < previous.sampled_at_s
            or (current.sampled_at_s == previous.sampled_at_s and current != previous)
            or (
                previous.sequence is not None
                and current != previous
                and not plc_sequence_advances(
                    previous.sequence,
                    current.sequence,
                    previous.sampled_at_s,
                    current.sampled_at_s,
                    bool(
                        settings.profile.live_instrumentation
                        and settings.profile.live_instrumentation.timestamped
                        and settings.profile.live_instrumentation.sequence_wrap
                        and sample.sample_time_source == "plc"
                    ),
                )
            )
        ):
            return None, "counter_discontinuity"
    if not start.epoch == previous.epoch == current.epoch or not start.count <= previous.count <= current.count:
        return None, "counter_discontinuity"
    volume = (current.count - start.count) / calibration.pulses_per_liter / 1000
    if not math.isfinite(volume):
        return None, "counter_conversion_invalid"
    return volume, "calculated_from_counter"


def _counter_discontinuity_kind(settings, channel, sample):
    current = sample.counter
    previous = settings.previous_counters.get(channel)
    if current is None:
        return None
    if current.event in ("reset", "overflow"):
        return current.event
    if previous is not None and current.epoch != previous.epoch:
        return "epoch_changed"
    if previous is not None and current.count < previous.count:
        return "reset_or_overflow_unknown"
    return None


def _invalid_meter(reason, age=None, sample=None):
    return {
        "status": reason,
        "age_s": age,
        "sampled_at_s": sample.sampled_at_s if sample is not None else None,
        "sample_time_source": sample.sample_time_source if sample is not None else None,
        "quality": sample.quality if sample is not None else None,
        "raw_unit": sample.raw_unit if sample is not None else None,
        "flow_m3_h": None,
        "counter_volume_m3": None,
        "counter": None,
        "session_volume_m3": None,
        "counter_status": "unavailable",
        "counter_discontinuity_kind": None,
    }


def _meter(settings, channel):
    sample = settings.samples.get(channel)
    calibration = settings.profile.flowmeters.get(channel)
    if sample is None or calibration is None:
        return _invalid_meter("missing_meter_or_sample")
    age = settings.evaluated_at_s - sample.sampled_at_s
    if age < 0 or age > settings.max_sample_age_s:
        return _invalid_meter("invalid_sample_time", age, sample)
    if sample.quality != "good" or sample.raw is None or sample.raw_unit != calibration.raw_unit:
        return _invalid_meter("invalid_sample_quality_or_unit", age, sample)
    try:
        converted = calibration.convert(sample.raw)
    except (ValueError, OverflowError):
        return _invalid_meter("invalid_calibration_sample", age, sample)
    try:
        volume, counter_status = _counter_volume(settings, channel, sample, calibration)
        counter_total = (
            calibration.convert(sample.raw, sample.counter.count)["counter_volume_m3"]
            if counter_status == "calculated_from_counter"
            else None
        )
    except (ValueError, OverflowError):
        volume, counter_total, counter_status = None, None, "counter_conversion_invalid"
    return {
        "status": "valid",
        "age_s": age,
        "sampled_at_s": sample.sampled_at_s,
        "sample_time_source": sample.sample_time_source,
        "quality": sample.quality,
        "raw_unit": sample.raw_unit,
        "flow_m3_h": converted["flow_m3_h"],
        "counter_volume_m3": counter_total,
        "counter": sample.counter.model_dump(mode="json") if sample.counter is not None else None,
        "session_volume_m3": volume,
        "counter_status": counter_status,
        "counter_discontinuity_kind": _counter_discontinuity_kind(settings, channel, sample),
    }


def review_meter_observations(profile, samples, now, max_age, baseline, previous):
    """Reuse the session meter validator for recipe-independent observation."""
    context = SimpleNamespace(
        profile=profile,
        samples=samples,
        evaluated_at_s=now,
        max_sample_age_s=max_age,
        counter_baselines=baseline,
        previous_counters=previous,
    )
    result = {}
    for channel, calibration in profile.flowmeters.items():
        meter = _meter(context, channel)
        meter["channel_id"] = channel
        meter["meter_id"] = calibration.meter_id
        meter["meter_model"] = calibration.model
        meter["flow_unit"] = "m³/h"
        meter["volume_unit"] = "m³"
        result[channel] = meter
    return result
