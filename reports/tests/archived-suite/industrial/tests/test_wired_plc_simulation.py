"""Test-only PLC peer; no physical equipment, no release/runtime adapter."""

import csv
import io
import json
import os
import select
import socket
import socketserver
import struct
import threading
import time
from contextlib import contextmanager

import pytest

from horticalc.industrial.industrial_control import Mailbox, LocalDispatcher
from horticalc.industrial.industrial_measurements import read_instrumentation
from horticalc.industrial.industrial_runner import industrial_cli
from horticalc.industrial.wired_review import WiredObservation, review_wired_snapshot
from horticalc.snapshot_identity import snapshot_fingerprint
from horticalc.industrial.industrial_modbus import ModbusError, ModbusRTU, ModbusTCP, read_registers
from horticalc.industrial.industrial_runner import export_session_csv
from horticalc.industrial.injection_equipment import EquipmentProfile, LiveInstrumentation
from horticalc.industrial.modbus_read import crc16
from tests.test_injection_session import _payload


class _PLC:
    """Independent register peer with explicit permit, fault, sequence and ACK behavior."""

    def __init__(self, fault):
        self.fault = fault
        self.sequence = 4
        self.writes = []
        self.values = []
        self.requests = []
        self.stamp = int(time.time() * 1000)
        self.errors = []
        self.empty_connections = 0

    def exchange(self, pdu):
        function, address, count = struct.unpack(">BHH", pdu[:5])
        self.requests.append((function, address))
        if function == 16:
            assert address == 110 and count == 4 and len(pdu) == 14 and pdu[5] == 8
            sequence, lease, *values = struct.unpack(">HHHH", pdu[6:])
            assert self.fault not in ("permit", "fault", "sensor", "no_flow", "low_level", "pressure")
            assert sequence == self.sequence + 1 and 0 < lease <= 1000
            self.writes.append(values)
            self.sequence, self.values = sequence, values
            return pdu[:5]
        assert function == 3 and len(pdu) == 5
        if address == 100:
            words = [int(self.fault != "permit"), int(self.fault == "fault"), self.sequence]
        elif address == 120:
            words = [self.sequence, int(self.fault != "rejected"), *self.values]
            if self.fault == "altered":
                words[-1] += 1
            if self.fault == "timeout":
                words = [self.sequence - 1, 0, 0, 0]
        else:
            samples = {
                10: [98],
                20: [1],
                30: [1],
                40: [1, 0, 1000],
                50: [1, 0, 1000],
                60: [1, 0, 1000],
                70: [20],
                80: [100],
            }
            if self.fault == "no_flow":
                samples[10] = [0]
            if self.fault == "low_level":
                samples[80] = [0]
            if self.fault == "pressure":
                samples[70] = [40]
            quality = int(not (self.fault == "sensor" and address == 70))
            stamp = struct.unpack(">HHHH", self.stamp.to_bytes(8, "big"))
            words = [quality, 1, *stamp, *samples[address]]
        assert len(words) == count
        return bytes([3, count * 2]) + struct.pack(">" + "H" * count, *words)


@contextmanager
def _peer(fault):
    plc = _PLC(fault)

    class Handler(socketserver.StreamRequestHandler):
        def handle(self):
            try:
                self.connection.settimeout(1)
                header = self.rfile.read(7)
                # A bounded client can close after connecting but before sending any request.
                # Clean EOF is not a Modbus transaction; partial headers remain errors.
                if not header:
                    plc.empty_connections += 1
                    return
                assert len(header) == 7, "Incomplete Modbus TCP request header"
                transaction, protocol, length, unit = struct.unpack(">HHHB", header)
                assert protocol == 0 and unit == 7
                pdu = self.rfile.read(length - 1)
                assert len(pdu) == length - 1
                reply = plc.exchange(pdu)
                self.wfile.write(struct.pack(">HHHB", transaction, 0, len(reply) + 1, unit) + reply)
            except (OSError, ValueError, AssertionError, struct.error, KeyError) as exc:
                plc.errors.append(exc)

    with socketserver.TCPServer(("127.0.0.1", 0), Handler) as server:
        worker = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True)
        worker.start()
        try:
            yield plc, server.server_address[1]
        finally:
            server.shutdown()
            worker.join(timeout=2)
    assert not worker.is_alive()
    assert not plc.errors


def test_virtual_tcp_peer_accepts_clean_eof_without_a_request():
    with _peer("none") as (plc, port):
        with socket.create_connection(("127.0.0.1", port), timeout=1):
            pass
        transport = ModbusTCP("127.0.0.1", port, 7, 1)
        assert read_registers(transport, 3, 100, 3) == (1, 0, 4)
        assert plc.empty_connections == 1
        assert plc.requests == [(3, 100)]
        assert not plc.writes


def test_virtual_tcp_peer_rejects_partial_request_header():
    with pytest.raises(AssertionError, match="Incomplete Modbus TCP request header"), _peer("none") as (plc, port):
        with socket.create_connection(("127.0.0.1", port), timeout=1) as connection:
            connection.sendall(b"\x00")
        # Synchronize with the single-threaded peer before checking teardown.
        transport = ModbusTCP("127.0.0.1", port, 7, 1)
        assert read_registers(transport, 3, 100, 3) == (1, 0, 4)
        assert plc.empty_connections == 0
        assert plc.requests == [(3, 100)]
        assert not plc.writes


class _LoopbackTrial:
    """Archived peer harness only. No product command path."""
    def __init__(self, transport, mailbox, fingerprint, profile_fingerprint, *, instrumentation, journal):
        self.dispatcher = LocalDispatcher(transport, mailbox)
        self.preparation_fingerprint = fingerprint
        self.profile_fingerprint = profile_fingerprint
        self.instrumentation = instrumentation
        self.journal = journal

    def _step(self, plan, settings, approved):
        if self.journal.exists():
            raise ValueError("Existing session cannot be resumed")
        transport, mailbox = self.dispatcher.transport, self.dispatcher.mailbox
        profile = settings.profile
        endpoint = profile.wired_endpoint
        assert endpoint.matches_transport(transport)
        if isinstance(transport, ModbusTCP):
            assert transport.host == "127.0.0.1"
        else:
            assert isinstance(transport, ModbusRTU) and endpoint.device.startswith("/dev/pts/")
        mailbox.validate_measurements(profile, self.instrumentation)
        flows, process, _ = read_instrumentation(
            transport, profile, self.instrumentation, {}, max_age=settings.max_sample_age_s
        )
        counters = {k: v.counter for k, v in flows.items()}
        snapshot = settings.model_copy(update=dict(
            evaluated_at_s=time.time(), samples=flows, previous_counters=counters, counter_baselines=counters,
            mode_settings=settings.mode_settings.model_copy(update=process),
        ))
        review = review_wired_snapshot(snapshot, mailbox, plan["inventory"], self.journal)
        if review["report"]["stop_required"]:
            raise ModbusError(str(review["report"]["stop_reasons"]))
        points = review["estimates"]
        registers = mailbox.encode_setpoints(points, require_declared_units=True)
        volumes = {k: {"volume_m3": m["session_volume_m3"], "counter_status": m["counter_status"]}
                   for k, m in review["report"]["meters"].items()}
        digest = None
        with self.journal.open("x", encoding="utf-8") as stream:
            def record(event, stamp, **data):
                nonlocal digest
                row = dict(event=event, evaluated_at_s=stamp, session_id=settings.session_id,
                           profile_fingerprint=self.profile_fingerprint, previous_record_fingerprint=digest,
                           preparation_fingerprint=self.preparation_fingerprint, **data)
                digest = snapshot_fingerprint(row)
                stream.write(json.dumps(dict(row, record_fingerprint=digest)) + "\n")
                stream.flush()
            record("observed", snapshot.evaluated_at_s, report={"feedback": {"session_volumes": volumes}},
                   local_setpoint_review=dict(status="encoding_and_inventory_reviewed", register_estimates=registers))
            record("dispatch_pending", time.time(), register_estimates=registers)
            reply = self.dispatcher.send(points, local_operator_approved=approved)
            record("acknowledged", reply["verified_at_s"], dispatch=reply)
        return {"dispatch": reply, "command_prerequisite_review": review}


def _session(api_client, tmp_path, port=None, *, serial_device=None, browser_recipe=None):
    settings = _payload(api_client)["session_preview"]
    review = settings.copy()
    inventory = {k: pump["available_liters"] for k, pump in settings.pop("pumps").items()}
    assert settings.pop("main_flow_basis") == "carrier"
    document = (browser_recipe["document"] if browser_recipe is not None else {
        "schema": "agrinest.injection.numeric.v1",
        "values": {"carrier_liters": 980, "dose_A_liters": 10, "dose_B_liters": 10},
    })
    response = api_client.post("/stock-solutions/industrial-runtime/numeric-handoff", json=document)
    assert response.status_code in (404, 405)
    values = document["values"]
    program = {"carrier_liters": values["carrier_liters"],
               "doses": {k: values[f"dose_{k}_liters"] for k in ("A", "B")}}
    response = api_client.post("/stock-solutions/industrial-runtime/volume-review",
                               json={"program": program, "review": review})
    assert response.status_code == 200, response.text
    plan = response.json()
    assert not plan["hardware_command"] and not plan["automatic_restart_allowed"]
    assert plan["authorization"] == "not_authorized"
    fingerprint = snapshot_fingerprint(document)
    if browser_recipe is not None:
        assert browser_recipe["fingerprint"] == fingerprint
    plan["inventory"] = inventory
    # Explicit one-hour trial at the virtual peer.
    settings["channel_targets_l_per_h"] = {k: document["values"][f"dose_{k}_liters"] for k in ("A", "B")}
    settings.update(samples={}, counter_baselines={}, previous_counters={})
    profile = settings["profile"]
    profile["transport"] = "modbus_rtu" if serial_device else "modbus_tcp"
    headers = {"main": 10, "A": 20, "B": 30}
    mapping = {"function": 3, "encoding": "uint16", "scale": 0.01}
    profile["modbus_read"] = {
        "unit_id": 7,
        "meters": {name: {**mapping, "address": address + 6} for name, address in headers.items()},
    }
    if serial_device:
        profile["wired_endpoint"] = {
            "device": serial_device,
            "baud_rate": 9600,
            "parity": "none",
            "stop_bits": 1,
            "unit_id": 7,
            "timeout_s": 1,
        }
    else:
        profile["wired_endpoint"] = {"host": "127.0.0.1", "port": port, "unit_id": 7, "timeout_s": 1}
    profile["pump_curves"] = {
        name: {
            "unit": "Hz",
            "pressure_bar": 2,
            "points": [{"flow_l_per_h": 0, "setpoint": 0}, {"flow_l_per_h": 100, "setpoint": 50}],
        }
        for name in ("A", "B")
    }
    profile["live_instrumentation"] = {
        "flow_headers": headers,
        "process_headers": {"pressure": 70, "level": 80},
        "process": {
            "pressure": {**mapping, "address": 76, "scale": 0.1},
            "level": {**mapping, "address": 86, "scale": 1},
        },
        "counters": {"main": 40, "A": 50, "B": 60},
        "timestamped": True,
    }
    settings["mode_settings"] = {
        "pressure_limit": {"minimum": 1, "maximum": 3},
        "level_limit": {"minimum": 1, "maximum": 500},
    }
    settings["max_channel_skew_s"] = 1
    settings["profile_fingerprint"] = EquipmentProfile.model_validate(profile).descriptor()["fingerprint"]
    settings = WiredObservation.model_validate(settings)
    encoding = {"unit": "Hz", "units_per_register": 0.1, "minimum": 0, "maximum": 50, "maximum_rounding_error": 0.01}
    mailbox = Mailbox(
        status_address=100,
        command_address=110,
        acknowledgement_address=120,
        lease_ms=1000,
        acknowledgement_timeout_s=0.5,
        channel_order=["A", "B"],
        encodings={"A": encoding, "B": encoding},
    )
    journal = tmp_path / "simulation.jsonl"
    session = _LoopbackTrial(
        None if serial_device else settings.profile.wired_endpoint.open(),
        mailbox,
        fingerprint,
        settings.profile_fingerprint,
        instrumentation=LiveInstrumentation.model_validate(profile["live_instrumentation"]),
        journal=journal,
    )
    return plan, settings, session, journal


@pytest.mark.parametrize("repeat", range(5))
@pytest.mark.parametrize(
    "fault", ["none", "permit", "fault", "rejected", "altered", "sensor", "timeout", "no_flow", "low_level", "pressure"]
)
def test_wired_command_session_against_isolated_plc(api_client, tmp_path, fault, repeat):
    with _peer(fault) as (plc, port):
        plan, settings, session, journal = _session(api_client, tmp_path, port)
        plc.stamp = int(time.time() * 1000)
        # Exercise the actual internal prepared transaction on this test-owned
        # loopback peer only. The public production entry point stays blocked.
        if fault == "none":
            result = session._step(plan, settings, True)
            assert result["dispatch"]["acknowledged"] is True
            assert result["command_prerequisite_review"]["status"] == "software_prerequisites_reviewed"
            assert result["command_prerequisite_review"]["physical_dispatch_authorized"] is False
            assert result["dispatch"]["readback_registers"] == [50, 50]
            assert plc.writes == [[50, 50]]
            records = [json.loads(line) for line in journal.read_text(encoding="utf-8").splitlines()]
            assert [record["event"] for record in records] == ["observed", "dispatch_pending", "acknowledged"]
            export = io.StringIO()
            export_session_csv(journal, export)
            rows = list(csv.DictReader(io.StringIO(export.getvalue())))
            assert rows[-1]["event"] == "acknowledged"
            assert "not actuator proof" in rows[-1]["status"]
        else:
            with pytest.raises(ModbusError):
                session._step(plan, settings, True)
            assert len(plc.writes) == int(fault in ("rejected", "altered", "timeout"))
            if fault in ("permit", "fault", "rejected", "altered", "timeout"):
                assert session.dispatcher.latched
                records = [json.loads(line) for line in journal.read_text(encoding="utf-8").splitlines()]
                assert records[-1]["event"] == "dispatch_pending"
                export = io.StringIO()
                export_session_csv(journal, export)
                assert "outcome unknown" in export.getvalue()
                restarted = _LoopbackTrial(
                    session.dispatcher.transport,
                    session.dispatcher.mailbox,
                    session.preparation_fingerprint,
                    session.profile_fingerprint,
                    instrumentation=session.instrumentation,
                    journal=journal,
                )
                requests_before = list(plc.requests)
                with pytest.raises(ValueError, match="cannot be resumed"):
                    review_wired_snapshot(settings, restarted.dispatcher.mailbox, plan["inventory"], journal)
                assert plc.requests == requests_before


def assert_browser_recipe_reaches_virtual_plc(api_client, tmp_path, browser_recipe):
    """Replay the independent numeric browser document through the existing test-owned loopback peer."""
    with _peer("none") as (plc, port):
        plan, settings, session, journal = _session(api_client, tmp_path, port, browser_recipe=browser_recipe)
        assert session.preparation_fingerprint == browser_recipe["fingerprint"]
        plc.stamp = int(time.time() * 1000)
        result = session._step(plan, settings, True)
        assert result["dispatch"]["acknowledged"] is True
        assert result["command_prerequisite_review"]["physical_dispatch_authorized"] is False
        assert result["dispatch"]["readback_registers"] == [50, 50]
        assert plc.writes == [[50, 50]]
        export = io.StringIO()
        export_session_csv(journal, export)
        last = list(csv.DictReader(export.getvalue().splitlines()))[-1]
        assert last["event"] == "acknowledged"
        assert "not actuator proof" in last["status"]
        print("Numeric browser document → isolated Modbus TCP peer → numbered ACK/readback → CSV.")


def test_public_wired_guard_does_not_send_to_test_peer(api_client, tmp_path):
    with _peer("none") as (plc, port):
        plan, settings, session, _ = _session(api_client, tmp_path, port)
        with pytest.raises(SystemExit, match="execution unavailable"):
            industrial_cli(["execute", str(settings.profile.wired_endpoint.port)])
        assert not api_client.get("/stock-solutions/industrial-runtime/capabilities").json()["hardware_command_api"]
        with pytest.raises(ValueError, match="Explicit local approval"):
            session.dispatcher.send({}, local_operator_approved=False)
        assert not plc.requests
        with pytest.raises(ValueError, match="approved mailbox channels"):
            session.dispatcher.send({}, local_operator_approved=True)
        assert session.dispatcher.latched
        with pytest.raises(ValueError, match="latched"):
            session.dispatcher.send({"A": {"value": 5, "unit": "Hz"}, "B": {"value": 5, "unit": "Hz"}},
                                    local_operator_approved=True)
        assert not plc.requests and not plc.writes


def test_command_mailbox_cannot_overlap_plc_sensor(api_client, tmp_path):
    with _peer("none") as (plc, port):
        plan, settings, session, _ = _session(api_client, tmp_path, port)
        session.dispatcher.mailbox.command_address = 70
        with pytest.raises(ValueError, match="mailbox overlaps"):
            session._step(plan, settings, True)
        assert not plc.requests


@pytest.mark.skipif(os.name != "posix", reason="PTY requires POSIX")
@pytest.mark.parametrize("fault", ["none", "rejected"])
def test_wired_rtu_full_transaction_on_virtual_serial(api_client, tmp_path, fault):
    """Use a fresh OS pseudoterminal; no physical serial port or mock adapter."""
    plc = _PLC(fault)
    master, slave = os.openpty()
    stopped = threading.Event()

    def read_exact(size):
        data = bytearray()
        while len(data) < size and not stopped.is_set():
            readable, _, _ = select.select([master], [], [], 0.1)
            if readable:
                data.extend(os.read(master, size - len(data)))
        return bytes(data)

    def serve():
        try:
            while not stopped.is_set():
                header = read_exact(2)
                if not header:
                    break
                assert len(header) == 2 and header[0] == 7
                if header[1] == 16:
                    fields = read_exact(5)
                    assert len(fields) == 5
                    frame = header + fields + read_exact(fields[-1] + 2)
                else:
                    frame = header + read_exact(6)
                assert crc16(frame[:-2]) == int.from_bytes(frame[-2:], "little")
                reply = bytes([7]) + plc.exchange(frame[1:-2])
                os.write(master, reply + struct.pack("<H", crc16(reply)))
        except (OSError, ValueError, AssertionError, struct.error, KeyError) as exc:
            plc.errors.append(exc)

    worker = threading.Thread(target=serve, daemon=True)
    try:
        plan, settings, session, journal = _session(api_client, tmp_path, serial_device=os.ttyname(slave))
        with settings.profile.wired_endpoint.open() as stream:
            session.dispatcher.transport = ModbusRTU(stream, 7)
            plc.stamp = int(time.time() * 1000)
            worker.start()
            if fault == "none":
                result = session._step(plan, settings, True)
                assert result["dispatch"]["readback_registers"] == [50, 50]
                assert result["dispatch"]["acknowledged"] is True
            else:
                with pytest.raises(ModbusError, match="rejected"):
                    session._step(plan, settings, True)
                assert session.dispatcher.latched
            assert plc.writes == [[50, 50]]
            records = [json.loads(line) for line in journal.read_text(encoding="utf-8").splitlines()]
            assert records[-1]["event"] == ("acknowledged" if fault == "none" else "dispatch_pending")
    finally:
        stopped.set()
        if worker.ident is not None:
            worker.join(timeout=2)
        os.close(master)
        os.close(slave)
    assert not worker.is_alive()
    assert not plc.errors
