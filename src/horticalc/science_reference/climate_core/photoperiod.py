"""Local civil days. No inferred radiation, yield, dosing or actuator commands."""
from calendar import isleap
from datetime import date, datetime, timedelta
from math import acos, cos, degrees, pi, radians, sin, tan

from pydantic import Field, model_validator

from .climate_monitor import MAX_GAP_MINUTES_DEFAULT, _daily_group
from .light_planning import CROPS, StrictModel


class SolarDay(StrictModel):
    day: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    sunrise_min: int | None = Field(default=None, ge=0, lt=1440)
    sunset_min: int | None = Field(default=None, ge=0, lt=1440)

    @model_validator(mode="after")
    def validate_day(self):
        if not 1900 <= date.fromisoformat(self.day).year <= 2100:
            raise ValueError("Invalid solar year")
        if (self.sunrise_min is None) != (self.sunset_min is None):
            raise ValueError("Supply both local times")
        if self.sunrise_min is not None and self.sunrise_min >= self.sunset_min:
            raise ValueError("Sunset must follow sunrise")
        return self


class LeafResponse(StrictModel):
    # Measured for the same crop, CO2, leaf temperature and leaf area basis.
    alpha: float = Field(gt=0, le=1)
    gross_max: float = Field(gt=0, le=1000)
    dark_respiration: float = Field(ge=0, le=1000)
    reference: str = Field(min_length=1, max_length=300)

    @model_validator(mode="after")
    def validate_curve(self):
        if self.dark_respiration >= self.gross_max or not self.reference.strip():
            raise ValueError("Invalid leaf response calibration")
        return self


class SolarRequest(StrictModel):
    days: list[SolarDay] = Field(min_length=1, max_length=4)
    zone: str = Field(max_length=80)
    station: str = Field(default="", max_length=80)
    latitude: float | None = Field(default=None, gt=-90, lt=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    utc_minutes: int | None = Field(default=None, ge=-720, le=840)
    curve: LeafResponse | None = None
    crop: str | None = Field(default=None, max_length=80)

    @model_validator(mode="after")
    def validate_request(self):
        if len({row.day for row in self.days}) != len(self.days):
            raise ValueError("Duplicate day")
        if any(row.sunrise_min is None for row in self.days) and None in (
            self.latitude, self.longitude, self.utc_minutes
        ):
            raise ValueError("Position and UTC offset required for automatic mode")
        if self.station.strip() and not self.zone.strip():
            raise ValueError("Station requires a zone")
        return self


def sun_window(day, latitude, longitude, offset):
    """NOAA General Solar Position Calculations, local noon, east positive."""
    gamma = 2*pi*(day.timetuple().tm_yday-1)/(366 if isleap(day.year) else 365)
    eq = 229.18*(0.000075+0.001868*cos(gamma)-0.032077*sin(gamma)
                 -0.014615*cos(2*gamma)-0.040849*sin(2*gamma))
    dec = (0.006918-0.399912*cos(gamma)+0.070257*sin(gamma)
           -0.006758*cos(2*gamma)+0.000907*sin(2*gamma)
           -0.002697*cos(3*gamma)+0.00148*sin(3*gamma))
    lat = radians(latitude)
    x = cos(radians(90.833))/(cos(lat)*cos(dec))-tan(lat)*tan(dec)
    if abs(x) >= 1:
        return None, None, 1440 if x < 0 else 0
    half = 4*degrees(acos(x))
    noon = 720-4*longitude-eq+offset
    return round(noon-half) % 1440, round(noon+half) % 1440, round(2*half)


def annual_extremes(year, latitude):
    if latitude is None:
        return None
    start = date(year, 1, 1)
    series = [(sun_window(start+timedelta(days=i), latitude, 0, 0)[2], i)
              for i in range(365+isleap(year))]
    return {key: {"minutes": minutes, "date": (start+timedelta(days=i)).isoformat()}
            for key, (minutes, i) in (("short", min(series)), ("long", max(series)))}


def analyze_solar_day(request, row, entries):
    day = date.fromisoformat(row.day)
    manual = row.sunrise_min is not None
    if manual:
        rise, setting = row.sunrise_min, row.sunset_min
        duration = setting-rise
    else:
        rise, setting, duration = sun_window(day, request.latitude, request.longitude, request.utc_minutes)
    temperatures = {"night": [], "day": []}
    samples, response, offsets = [], [], set()
    for entry in entries:
        r = entry["reading"]
        stamp = datetime.fromisoformat(r["timestamp"].replace("Z", "+00:00"))
        offset = stamp.utcoffset()
        if stamp.date() != day or offset is None:
            raise ValueError("Journal day/offset mismatch")
        offsets.add(offset.total_seconds()/60)
        minute = stamp.hour*60 + stamp.minute + stamp.second/60
        lit = duration == 1440 or (duration > 0 and (
            rise <= minute < setting if rise < setting else minute >= rise or minute < setting))
        temperatures["day" if lit else "night"].append((r["air_temp_c"], r["timestamp"]))
        sample = {"_timestamp": stamp, "physics": entry["physics"]}
        intensity = r.get("ppfd_umol_m2_s")
        if intensity is not None:
            sample["ppfd_umol_m2_s"] = intensity
            point = {"minute": minute, "timestamp": r["timestamp"], "ppfd": intensity}
            if request.curve:
                # Rectangular hyperbola, Wu et al. 2016, Table 1. Light response only.
                curve = request.curve
                drive = curve.alpha * intensity
                fraction = drive / (curve.gross_max + drive)
                point.update(gross_percent=100*fraction, net_umol_co2_m2_s=(
                    curve.gross_max*fraction - curve.dark_respiration))
            response.append(point)
        samples.append(sample)
    if len(offsets) > 1 or (not manual and offsets and request.utc_minutes not in offsets):
        raise ValueError("Use the journal UTC offset")
    daily = _daily_group(samples, max_gap_s=MAX_GAP_MINUTES_DEFAULT*60,
                         min_coverage=0.97, bounds={}, source=None)
    light = daily[0] if daily else {}
    dli = light.get("dli_mol_m2_day")
    reference = CROPS.get(request.crop)
    return {"day": row.day, "source": "manual" if manual else "noaa",
            "sunrise_min": rise, "sunset_min": setting, "daylight_min": duration,
            "annual": annual_extremes(day.year, request.latitude),
            "day_max": max(temperatures["day"], default=None),
            "night_min": min(temperatures["night"], default=None),
            "counts": {key: len(values) for key, values in temperatures.items()},
            "light": light, "points": response, "crop_reference": reference,
            "minimum_percent": 100*dli/reference["min"] if dli is not None and reference and reference["min"] > 0 else None}
