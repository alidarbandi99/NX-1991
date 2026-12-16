"""Explicit local operator session; no server or browser write endpoint."""

import argparse
import csv
import json
import math
import shutil
import sys
import tempfile
import time
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, model_validator

from .industrial_control import Mailbox
from .industrial_measurements import LiveInstrumentation
from .industrial_measurements import read_instrumentation as read_instrumentation
from .industrial_modbus import ModbusRTU as ModbusRTU
from .industrial_modbus import read_budget as read_budget
from .industrial_session import LocalInjectionSession
from .industrial_session import read_flow_observations as read_flow_observations
from .industrial_monitor import ConnectionProbeConfig as ConnectionProbeConfig
from .industrial_monitor import WiredMonitorRequest as WiredMonitorRequest
from .industrial_monitor import WiredMonitorState as WiredMonitorState
from .industrial_monitor import _endpoint_matches as _endpoint_matches
from .industrial_monitor import _validate_monitor_counter_history as _validate_monitor_counter_history
from .industrial_monitor import _write_monitor_state as _write_monitor_state
from .industrial_monitor import local_transport as _local_transport
from .industrial_monitor import probe_connection as _probe_connection
from .industrial_monitor import read_wired_monitor as _read_wired_monitor
from .industrial_monitor import wired_exclusive as _wired_exclusive
from .injection_control import ModeSettings as ModeSettings
from .injection_control import process_observations as process_observations
from .injection_equipment import EquipmentProfile as EquipmentProfile
from .injection_equipment import MeterChannel as MeterChannel
from .injection_equipment import RTUEndpoint, TCPEndpoint
from .injection_acid_review import acid_sensor_evidence as acid_sensor_evidence
from .injection_gateway import Fingerprint
from .injection_observations import CounterCheckpoint as CounterCheckpoint
from .injection_observations import review_meter_observations as review_meter_observations
from .injection_session import SessionPreviewSettings
from ..paths import user_dir
from ..snapshot_identity import snapshot_fingerprint


# Keep the existing CLI entrypoints as adapters to the one wired owner.
# Passing the directory provider preserves the caller's installation scope.
def wired_exclusive():
    return _wired_exclusive(directory_provider=user_dir)


def local_transport(endpoint, *, on_open_error=None):
    return _local_transport(endpoint, on_open_error=on_open_error, directory_provider=user_dir)


def probe_connection(config: ConnectionProbeConfig) -> dict:
    return _probe_connection(config, directory_provider=user_dir)


def read_wired_monitor(config: WiredMonitorRequest) -> dict:
    return _read_wired_monitor(config, directory_provider=user_dir)


def probe_cli(argv):
    parser = argparse.ArgumentParser(prog="horticalc industrial probe")
    parser.add_argument("config", type=Path, help="Local endpoint and explicit read-only profile JSON")
    args = parser.parse_args(argv)
    try:
        config = ConnectionProbeConfig.model_validate_json(args.config.read_text(encoding="utf-8"))
        print(json.dumps(probe_connection(config), ensure_ascii=False, allow_nan=False))
    except (OSError, ValueError, OverflowError) as exc:
        parser.error(str(exc))


class LocalRunConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")
    schema_version: Literal[1]
    endpoint: TCPEndpoint | RTUEndpoint
    stock_request: dict
    settings: SessionPreviewSettings
    preparation_fingerprint: Fingerprint
    instrumentation: LiveInstrumentation
    mailbox: Mailbox
    journal: Path
    interval_s: FiniteFloat = Field(gt=0)
    maximum_steps: Annotated[int, Field(ge=1, le=1000000)]

    @model_validator(mode="after")
    def timing_and_profile(self):
        if self.settings.panel_intent is not None or self.settings.panel_receipt_reference is not None:
            raise ValueError("Panel requests and receipt review are not local observation runner settings")
        profile = self.settings.profile
        if not _endpoint_matches(profile, self.endpoint) or profile.wired_endpoint != self.endpoint:
            raise ValueError("Endpoint must match the bound wired profile")
        if self.interval_s * 1000 >= self.mailbox.lease_ms:
            raise ValueError("Polling interval must be shorter than the PLC lease")
        if self.interval_s >= (self.settings.max_observation_gap_s or self.settings.max_sample_age_s):
            raise ValueError("Polling interval must be shorter than the observation watchdog")
        self.instrumentation.validate_profile(profile)
        if profile.live_instrumentation is not None and profile.live_instrumentation != self.instrumentation:
            raise ValueError("Instrumentation differs from the saved profile revision")
        return self


def run_session(config, *, dispatch=False, emit=print):
    """Use the existing application service to rebuild the approved preparation."""
    from api.app import StockPlanRequest, build_stock_plan

    request = StockPlanRequest.model_validate(config.stock_request)
    if any(item is not None for item in (request.injection, request.session_preview, request.session_trace)):
        raise ValueError("Local session requires only the stock preparation request")
    plan = build_stock_plan(request)
    if not plan["complete"] or not plan["exportable"]:
        raise ValueError("Stock preparation is not ready")
    if dispatch:
        raise ValueError("Wired session is observation-only until independent PLC command safety acceptance")
    session = LocalInjectionSession(
        None,
        config.mailbox,
        config.preparation_fingerprint,
        config.settings.profile_fingerprint,
        instrumentation=config.instrumentation,
        journal=config.journal,
    )
    with local_transport(
        config.endpoint, on_open_error=lambda error: session.record_interruption(config.settings, error)
    ) as transport:
        session.dispatcher.transport = transport
        try:
            for index in range(config.maximum_steps):
                started = time.monotonic()
                result = session.step(plan, config.settings, local_operator_approved=False)
                try:
                    emit(json.dumps(result, ensure_ascii=False, allow_nan=False))
                except Exception as exc:
                    session.record_interruption(config.settings, exc)
                    raise
                if index + 1 == config.maximum_steps:
                    break
                elapsed = time.monotonic() - started
                time.sleep(max(0.0, config.interval_s - elapsed))
        except KeyboardInterrupt as exc:
            session.record_interruption(config.settings, exc)
            raise


def export_session_csv(journal, output, day=None, *, daily=False, include_process=False):
    if daily and include_process:
        raise ValueError("Process evidence is available in observation reports, not daily volume totals")
    # Validate the entire chain before publishing even the header to the caller.
    with tempfile.TemporaryFile(mode="w+", encoding="utf-8", newline="") as verified:
        _write_session_csv(journal, verified, day, daily, include_process=include_process)
        verified.seek(0)
        shutil.copyfileobj(verified, output)


def _process_csv_values(record):
    review = record.get("report", {}).get("mode_review", {})
    sensors = review.get("process_observations", {})
    result = []
    stamp = record["evaluated_at_s"]
    for name in ("ec_inlet", "ec", "ph_inlet", "ph"):
        observation = sensors.get(name, {})
        valid = observation.get("status") == "valid"
        value = observation.get("value")
        sampled = observation.get("sampled_at_s")
        if valid and (
            type(value) not in (int, float)
            or not math.isfinite(value)
            or value < 0
            or (name.startswith("ph") and value > 14)
            or type(sampled) not in (int, float)
            or not math.isfinite(sampled)
            or not 0 <= sampled <= stamp
        ):
            raise ValueError("Invalid process observation in journal")
        result.extend((value if valid else None, sampled if valid else None, "valid" if valid else "unavailable"))
    ec = review.get("ec") or {}
    adjustment = review.get("ec_adjustment") or {}
    for value in (ec.get("target_mS_cm"), ec.get("expected_estimate_mS_cm"), adjustment.get("multiplier")):
        if value is not None and (type(value) not in (int, float) or not math.isfinite(value) or value < 0):
            raise ValueError("Invalid EC control evidence in journal")
        result.append(value)
    return tuple(result)


def _write_session_csv(journal, output, day, daily, *, include_process=False):
    """One verified journal, cumulative volumes and changes between consecutive observations."""
    writer = csv.writer(output)
    if daily:
        writer.writerow(
            (
                "utc_date",
                "session_id",
                "profile",
                "preparation",
                "channel",
                "observed_m3",
                "intervals",
                "unallocated_intervals",
            )
        )
    else:
        writer.writerow(
            (
                "utc_date",
                "session_id",
                "event",
                "evaluated_at_s",
                "profile",
                "preparation",
                "channel",
                "cumulative_m3",
                "interval_m3",
                "same_utc_day_interval_m3",
                "remaining_liters",
                "status",
                *(
                    tuple(
                        name + suffix
                        for name in ("ec_inlet", "ec_outlet", "ph_inlet", "ph_outlet")
                        for suffix in ("_value", "_sampled_at_s", "_status")
                    )
                    + ("ec_target_mS_cm", "ec_estimated_mS_cm", "ec_multiplier_candidate")
                    if include_process
                    else ()
                ),
            )
        )
    digest = identity = None
    last_stamp = None
    channel_scope = None
    previous = {}
    daily_totals = {}
    terminal = False
    pending = None
    candidate = None
    last_command_sequence = None
    with Path(journal).open(encoding="utf-8") as stream:
        for line in stream:
            if terminal or not line.endswith("\n"):
                raise ValueError("Unexpected record after stop or incomplete journal line")
            record = json.loads(line)
            supplied = record.pop("record_fingerprint", None)
            if (
                supplied is None
                or record.get("previous_record_fingerprint") != digest
                or snapshot_fingerprint(record) != supplied
            ):
                raise ValueError("Unverified journal record")
            digest = supplied
            event = record["event"]
            if event not in {
                "observed",
                "stop_required",
                "observation_interrupted",
                "dispatch_pending",
                "acknowledged",
            }:
                raise ValueError("Unsupported observation event")
            stamp = record["evaluated_at_s"]
            if (
                type(stamp) not in (int, float)
                or not math.isfinite(stamp)
                or stamp < 0
                or (last_stamp is not None and stamp < last_stamp)
            ):
                raise ValueError("Invalid journal evaluation time")
            last_stamp = stamp
            current_day = datetime.fromtimestamp(stamp, timezone.utc).date()
            binding = (record["session_id"], record["profile_fingerprint"], record["preparation_fingerprint"])
            if identity is not None and binding != identity:
                raise ValueError("Journal identity changed")
            identity = binding
            selected = day is None or current_day == day
            session_id, profile, preparation = binding
            if session_id.lstrip().startswith(("=", "+", "-", "@")):
                session_id = "'" + session_id
            prefix = (current_day, session_id, event, stamp, profile, preparation)
            process_values = _process_csv_values(record) if include_process else ()
            if event == "dispatch_pending":
                values = record["register_estimates"]
                if pending is not None or not isinstance(values, list) or not values or values != candidate:
                    raise ValueError("Invalid pending PLC request")
                candidate = None
                if any(type(value) is not int or not 0 <= value <= 65535 for value in values):
                    raise ValueError("Invalid pending PLC register values")
                pending = values
                if selected and not daily:
                    writer.writerow((*prefix, "", "", "", "", "", "request pending / outcome unknown", *process_values))
                continue
            if event == "acknowledged":
                reply = record["dispatch"]
                sequence = reply.get("sequence")
                if (
                    pending is None
                    or reply.get("acknowledged") is not True
                    or reply.get("readback_registers") != pending
                    or reply.get("verified_at_s") != stamp
                    or type(sequence) is not int
                    or not 1 <= sequence <= 65535
                    or (last_command_sequence is not None and sequence <= last_command_sequence)
                ):
                    raise ValueError("Unverified PLC acknowledgement")
                pending = None
                last_command_sequence = sequence
                if selected and not daily:
                    writer.writerow(
                        (*prefix, "", "", "", "", "", "request acknowledged / not actuator proof", *process_values)
                    )
                continue
            if pending is not None and event == "observed":
                raise ValueError("Unresolved PLC request before next observation")
            terminal = event != "observed"
            if terminal:
                if selected and not daily:
                    reasons = record.get("report", {}).get("stop_reasons", [])
                    detail = ", ".join(reasons) or record.get("detail", "")
                    writer.writerow((*prefix, "", "", "", "", "", "stopped " + detail, *process_values))
                continue
            review = record.get("local_setpoint_review") or {}
            candidate = (
                review.get("register_estimates") if review.get("status") == "encoding_and_inventory_reviewed" else None
            )
            volumes = record["report"]["feedback"]["session_volumes"]
            if not volumes or (channel_scope is not None and set(volumes) != channel_scope):
                raise ValueError("Journal volume channel scope changed")
            channel_scope = set(volumes)
            for channel, row in volumes.items():
                value = row["volume_m3"]
                if value is not None and (
                    type(value) not in (int, float)
                    or not math.isfinite(value)
                    or value < 0
                    or row["counter_status"] != "calculated_from_counter"
                ):
                    raise ValueError("Invalid journal counter volume evidence")
                sampled = row.get("counter_sampled_at_s")
                if sampled is None:
                    sampled = row.get("sampled_at_s")
                if sampled is None:
                    sampled = stamp
                if type(sampled) not in (int, float) or not math.isfinite(sampled) or not 0 <= sampled <= stamp:
                    raise ValueError("Invalid journal counter observation time")
                reading_day = datetime.fromtimestamp(sampled, timezone.utc).date()
                selected = day is None or reading_day == day
                previous_day, before, before_time = previous.get(channel, (None, None, None))
                if value is not None and before is not None and sampled <= before_time:
                    raise ValueError("Journal counter observation time did not advance")
                delta = value - before if value is not None and before is not None else None
                if delta is not None and delta < 0:
                    raise ValueError("Cumulative session volume regressed")
                if selected and daily:
                    totals = daily_totals.setdefault(
                        (reading_day, session_id, profile, preparation, channel), [0.0, 0, 0]
                    )
                    if delta is not None and previous_day == reading_day:
                        totals[0] += delta
                        totals[1] += 1
                    elif previous_day is not None:
                        totals[2] += 1
                elif selected:
                    writer.writerow(
                        (
                            reading_day,
                            *prefix[1:],
                            channel,
                            value,
                            delta,
                            delta if previous_day == reading_day else None,
                            row.get("remaining_inventory_liters"),
                            row["counter_status"],
                            *process_values,
                        )
                    )
                previous[channel] = (reading_day, value, sampled)
    for key, (volume, count, gaps) in sorted(daily_totals.items()):
        writer.writerow((*key, volume if count else None, count, gaps))


def industrial_cli(argv):
    if argv and argv[0] == "report":
        parser = argparse.ArgumentParser(prog="horticalc industrial report")
        parser.add_argument("journal", type=Path)
        parser.add_argument("--daily", action="store_true", help="Summarize measured intervals by UTC date and channel")
        parser.add_argument("--day", type=date.fromisoformat, help="Restrict to UTC calendar date (YYYY-MM-DD)")
        parser.add_argument("--process", action="store_true", help="Include EC/pH observation and control evidence")
        args = parser.parse_args(argv[1:])
        try:
            export_session_csv(args.journal, sys.stdout, args.day, daily=args.daily, include_process=args.process)
        except (OSError, ValueError, OverflowError, TypeError, KeyError) as exc:
            parser.error(str(exc))
        return
    if argv and argv[0] == "probe":
        probe_cli(argv[1:])
        return
    parser = argparse.ArgumentParser(prog="horticalc industrial")
    parser.add_argument("config", type=Path, help="Local installation JSON configuration")
    parser.add_argument(
        "--dispatch", action="store_true", help="Disabled until independent PLC command safety acceptance"
    )
    args = parser.parse_args(argv)
    try:
        config = LocalRunConfig.model_validate_json(args.config.read_text(encoding="utf-8"))
        if args.dispatch:
            raise ValueError("Wired session is observation-only until independent PLC command safety acceptance")
        run_session(config, dispatch=args.dispatch)
    except KeyboardInterrupt:
        print("Local session stopped; no further lease renewal.")
    except (OSError, ValueError, OverflowError) as exc:
        parser.error(str(exc))
