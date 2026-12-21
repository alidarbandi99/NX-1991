"""Manual climate snapshot. No device, network, nutrition or actuator integration."""
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, model_validator
from .climate_monitor import climate_reading
from .vpd_chart import build_vpd_chart
from .manual_advice import moisture_advice
from .expert import diagnose
from .farmer_advice import farmer_advice_fa
from .light_planning import LUX_PER_FOOT_CANDLE, LUX_PER_PPFD, APOGEE, convert_lux
from typing import Literal

class DocumentedRange(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    min: float
    max: float
    reference: str = Field(min_length=8, max_length=500)

    @model_validator(mode="after")
    def check(self):
        if self.min >= self.max or len(self.reference.strip()) < 8:
            raise ValueError("Invalid documented range")
        return self

class ManualClimateReading(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    timestamp: str = Field(min_length=1, max_length=50)
    zone_id: str = Field(min_length=1, max_length=80)
    station_id: str | None = Field(default=None, min_length=1, max_length=80)
    air_temp_c: float = Field(ge=-40, le=70)
    rh_percent: float = Field(ge=0, le=100)
    leaf_temp_c: float | None = Field(default=None, ge=-40, le=70)
    ppfd_umol_m2_s: float | None = Field(default=None, ge=0, le=10000)
    illuminance_lux: float | None = Field(default=None, ge=0, le=300000)
    indoor_light_spectrum: str | None = None
    outdoor_light_spectrum: str | None = None
    outside_illuminance_lux: float | None = Field(default=None, ge=0, le=300000)
    outside_ppfd_umol_m2_s: float | None = Field(default=None, ge=0, le=10000)
    co2_ppm: float | None = Field(default=None, ge=0, le=10000)
    outside_co2_ppm: float | None = Field(default=None, ge=0, le=10000)
    reference_limits: dict[Literal["co2_ppm", "rootzone_temp_c", "rootzone_vwc_percent", "air_temp_c", "rh_percent", "dli"], DocumentedRange] | None = None
    outside_temp_c: float | None = Field(default=None, ge=-60, le=70)
    outside_rh_percent: float | None = Field(default=None, ge=0, le=100)
    outside_radiation_w_m2: float | None = Field(default=None, ge=0, le=2000)
    wind_m_s: float | None = Field(default=None, ge=0, le=150)
    rootzone_substrate: str | None = Field(default=None, min_length=1, max_length=80)
    rootzone_temp_c: float | None = Field(default=None, ge=-40, le=70)
    rootzone_vwc_percent: float | None = Field(default=None, ge=0, le=100)
    crop: str | None = Field(default=None, max_length=80)
    period: str | None = Field(default=None, max_length=10)
    heating_on: bool | None = None
    ventilation_on: bool | None = None
    cooling_on: bool | None = None
    shading_on: bool | None = None
    supplemental_light_on: bool | None = None

    leaf_vpd_target_min_kpa: float | None = Field(default=None, ge=0, le=10)
    leaf_vpd_target_max_kpa: float | None = Field(default=None, ge=0, le=10)
    leaf_vpd_target_reference: str | None = Field(default=None, min_length=8, max_length=500)

    @model_validator(mode="after")
    def check(self):
        if (self.crop is None) != (self.period is None):
            raise ValueError("Crop and day/night period must be selected together")
        if self.crop is not None:
            from .reference_bank import supports_crop

            if not supports_crop(self.crop):
                raise ValueError("Select a supported crop")
            if self.period not in ("day", "night"):
                raise ValueError("Select day or night")
        if self.station_id is not None and not self.station_id.strip():
            raise ValueError("Station cannot be blank")
        if not self.zone_id.strip():
            raise ValueError("Zone required")
        t = datetime.fromisoformat(self.timestamp.replace("Z", "+00:00"))
        if t.utcoffset() is None:
            raise ValueError("Timestamp must include UTC offset")
        for spectrum in (self.indoor_light_spectrum, self.outdoor_light_spectrum):
            if spectrum is not None and spectrum not in LUX_PER_PPFD:
                raise ValueError("Select a documented light spectrum")
        for key, limits in (self.reference_limits or {}).items():
            low, high = {"co2_ppm": (0, 10000), "rootzone_temp_c": (-40, 70), "rootzone_vwc_percent": (0, 100), "air_temp_c": (-40, 70), "rh_percent": (0, 100), "dli": (0, 864)}[key]
            if not low <= limits.min < limits.max <= high:
                raise ValueError("Reference range outside measurement domain")
        target = (self.leaf_vpd_target_min_kpa, self.leaf_vpd_target_max_kpa, self.leaf_vpd_target_reference)
        if any(v is not None for v in target):
            if any(v is None for v in target) or self.leaf_temp_c is None:
                raise ValueError("Leaf VPD target needs measured leaf temperature, both bounds and reference")
            if self.leaf_vpd_target_min_kpa >= self.leaf_vpd_target_max_kpa or len(self.leaf_vpd_target_reference.strip()) < 8:
                raise ValueError("Invalid or undocumented target")
        return self

def snapshot_light(r):
    def point(lux, spectrum, measured=None):
        if measured is not None:
            return {"ppfd_umol_m2_s": measured, "method": "measured"}
        if lux is None or spectrum is None:
            return {"ppfd_umol_m2_s": None, "method": "missing_lux_or_spectrum"}
        ppfd, factor = convert_lux(lux, spectrum)
        return {"ppfd_umol_m2_s": ppfd, "method": "spectral_estimate",
                "lux_per_ppfd": factor, "spectrum": spectrum, "reference": APOGEE}
    inside = point(r.illuminance_lux, r.indoor_light_spectrum, r.ppfd_umol_m2_s)
    outside = point(r.outside_illuminance_lux, r.outdoor_light_spectrum, r.outside_ppfd_umol_m2_s)
    for point_data, lux in ((inside, r.illuminance_lux), (outside, r.outside_illuminance_lux)):
        point_data["foot_candles"] = lux / LUX_PER_FOOT_CANDLE if lux is not None else None
        flux = point_data["ppfd_umol_m2_s"]
        point_data["ppfd_mol_m2_s"] = flux / 1e6 if flux is not None else None
    a, b = inside["ppfd_umol_m2_s"], outside["ppfd_umol_m2_s"]
    return {"inside": inside, "outside": outside,
            "inside_outside_ppfd_ratio_percent": 100*a/b if a is not None and b is not None and b > 0 else None,
            "dli_mol_m2_day": None}


def analyze_manual(r: ManualClimateReading) -> dict:
    data = r.model_dump()
    missing = [key for key, value in data.items() if value is None]
    physics = climate_reading(r.air_temp_c, r.rh_percent, r.leaf_temp_c)
    target = None if r.leaf_vpd_target_min_kpa is None else (r.leaf_vpd_target_min_kpa, r.leaf_vpd_target_max_kpa)
    chart = build_vpd_chart(r.air_temp_c, r.rh_percent, r.leaf_temp_c, target)
    light = snapshot_light(r)
    advice = moisture_advice(r, physics, target)
    expert = diagnose(r, physics, chart["conditional_target_rh"], light=light)
    status = {row["metric"]: row["status"] for row in expert["diagnoses"]}
    if physics["leaf_condensation_possible"] is True:
        for metric in ("leaf_temp_c", "leaf_vpd_kpa", "dewpoint_c"):
            status[metric] = "condensation"
    return {
        "dashboard_status": status,
        "farmer_advice_fa": farmer_advice_fa(r, physics, light, advice, expert),
        "light_snapshot": light,
        "inside_minus_outside_co2_ppm": r.co2_ppm-r.outside_co2_ppm if r.co2_ppm is not None and r.outside_co2_ppm is not None else None,
        "decision_support": advice,
        "vpd_chart": chart,
        "expert": expert,
        "source": "manual_entry", "reading": data, "physics": physics,
        "missing_optional_fields": missing,
        "inside_minus_outside_temp_c": (r.air_temp_c-r.outside_temp_c if r.outside_temp_c is not None else None),
        "dli_mol_m2_day": None, "forecast": None,
        "limitations": ["DLI requires time-integrated PPFD; lux is not converted without spectral evidence",
                         "Forecast requires adequate timestamped history; this snapshot alone is insufficient",
                         "Outside measurements and equipment states are recorded, not a calibrated simulation"],
        "stored": False, "field_use_approved": False, "automatic_actuator_commands": [],
    }
