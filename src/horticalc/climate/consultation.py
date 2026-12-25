"""Private, read-only climate consultation. Estimates never enter the measurement journal."""
from datetime import datetime, timedelta
from statistics import median

from pydantic import Field

from .climate import vapor_pressure_deficits
from .journal import load_day
from .light_planning import StrictModel
from .manual_entry import ManualClimateReading, snapshot_light
from .photoperiod import LeafResponse, sun_window, annual_extremes


class Consultation(StrictModel):
    reading: ManualClimateReading
    latitude: float | None = Field(default=None, gt=-90, lt=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    curve: LeafResponse | None = None
    hypothetical: bool = False


def _solar(stamp, lat, lon):
    if lat is None:
        return None
    day = stamp.date()
    offset = int(stamp.utcoffset().total_seconds() / 60)
    rise, sunset, minutes = sun_window(day, lat, lon or 0, offset)
    minute = stamp.hour * 60 + stamp.minute
    sunlit = None
    if lon is not None:
        sunlit = minutes == 1440 or (minutes > 0 and (
            rise <= minute < sunset if rise < sunset else minute >= rise or minute < sunset))
    week = day - timedelta(days=7)
    return {"daylight_min": minutes, "night_min": 1440 - minutes, "sunlit": sunlit,
            "week_delta_min": minutes - sun_window(week, lat, 0, 0)[2],
            "annual": annual_extremes(day.year, lat)}


def _leaf_band(root, reading, stamp, light):
    # Heuristic similarity filters, not physiological limits or a confidence interval.
    # Require actual paired leaf/air samples from separate times at this same station.
    flux = light["ppfd_umol_m2_s"]
    if reading.leaf_temp_c is not None or not reading.crop or flux is None:
        return None
    modes = ("ventilation_on", "heating_on", "shading_on", "cooling_on", "supplemental_light_on")
    candidates = []
    for days in range(4):
        day = stamp.date() - timedelta(days=days)
        for sample in load_day(root, day, reading.zone_id, reading.station_id):
            r = sample["reading"]
            if r.get("leaf_temp_c") is None or r.get("crop") != reading.crop or r.get("period") != reading.period:
                continue
            if any(r.get(key) != getattr(reading, key) for key in modes):
                continue
            instant = datetime.fromisoformat(r["timestamp"].replace("Z", "+00:00"))
            if not 0 < (stamp - instant).total_seconds() <= 72 * 3600:
                continue
            previous = sample["light_snapshot"]["inside"]
            other = previous["ppfd_umol_m2_s"]
            if other is None or previous.get("spectrum") != light.get("spectrum") or previous["method"] != light["method"]:
                continue
            dt = abs(r["air_temp_c"] - reading.air_temp_c) / 2
            dh = abs(r["rh_percent"] - reading.rh_percent) / 6
            dl = abs(other - flux) / max(20, flux * .2)
            if max(dt, dh, dl) <= 1 and (flux == 0) == (other == 0):
                candidates.append((dt + dh + dl, -instant.timestamp(), r["leaf_temp_c"] - r["air_temp_c"]))
    offsets, times = [], []
    for _, instant, delta in sorted(candidates):
        if all(abs(instant - other) >= 300 for other in times):
            times.append(instant)
            offsets.append(delta)
        if len(times) == 12:
            break
    if len(offsets) < 3:
        return None
    temps = [reading.air_temp_c + d for d in (min(offsets), median(offsets), max(offsets))]
    if not -40 <= temps[0] <= temps[-1] <= 70:
        return None
    values = [vapor_pressure_deficits(reading.air_temp_c, reading.rh_percent, t)[2] for t in temps]
    return {"source": "historical_leaf_air_offsets", "samples": len(offsets),
            "leaf_temp_c": temps, "leaf_vpd_kpa": values}


def consult(payload, root):
    reading = payload.reading
    stamp = datetime.fromisoformat(reading.timestamp.replace("Z", "+00:00"))
    light = snapshot_light(reading)["inside"]
    flux = light["ppfd_umol_m2_s"]
    answer = {"solar": None, "leaf_estimate": None, "leaf_response": None,
              "history_available": True, "automatic_actuator_commands": []}
    if not payload.hypothetical and 1900 <= stamp.year <= 2100:
        answer["solar"] = _solar(stamp, payload.latitude, payload.longitude)
        try:
            answer["leaf_estimate"] = _leaf_band(root, reading, stamp, light)
        except (OSError, ValueError):
            answer["history_available"] = False
    if payload.curve and flux is not None and reading.crop and reading.crop != "pineapple":
        answer["leaf_response"] = payload.curve.response_at(flux)
    return answer
