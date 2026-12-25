"""PAR photon accounting for declared interval averages, not an inferred spectrum."""
from math import sqrt
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

from .reference_bank import reference_bank

_BANK = reference_bank()
APOGEE = _BANK["sources"]["apogee"]
VTECH = _BANK["sources"]["virginia_tech"]
LUX_PER_PPFD = _BANK["lux_per_ppfd"]
CROPS = _BANK["crop_dli"]

class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)

LUX_PER_FOOT_CANDLE = 1 / (0.3048 ** 2)


class LeafResponse(StrictModel):
    """Marshall & Biscoe non-rectangular hyperbola, at calibration conditions."""
    alpha: float = Field(gt=0, le=1)
    gross_capacity: float = Field(gt=0, le=500)
    curvature: float = Field(gt=0, le=1)
    dark_respiration: float = Field(ge=0, le=500)
    reference: str = Field(min_length=8, max_length=500)

    @model_validator(mode="after")
    def check_curve(self):
        if self.dark_respiration >= self.gross_capacity or len(self.reference.strip()) < 8:
            raise ValueError("Provide a calibrated leaf curve with positive net capacity")
        return self

    def net(self, ppfd):
        # Rationalized lower root avoids cancellation close to darkness.
        x, y = self.alpha * ppfd, self.gross_capacity
        root = sqrt((x-y)**2 + 4*(1-self.curvature)*x*y)
        return 2*x*y/(x+y+root) - self.dark_respiration


class LightInterval(StrictModel):
    start_minute: int = Field(ge=0, lt=1440)
    end_minute: int = Field(gt=0, le=1440)
    value: float = Field(ge=0, le=500000)
    unit: Literal["ppfd","lux","fc","mmol_m2_s","mol_m2_s"]
    spectrum: str | None = None
    measured_lux_per_ppfd: float | None = Field(default=None, gt=0, le=10000)
    calibration_reference: str | None = Field(default=None, min_length=8, max_length=500)

    @model_validator(mode="after")
    def check(self):
        if self.end_minute <= self.start_minute:
            raise ValueError("Interval end must be after start")
        if self.unit in PHOTON_UNITS:
            if self.value * PHOTON_UNITS[self.unit] > 10000 or self.spectrum is not None or self.measured_lux_per_ppfd is not None or self.calibration_reference is not None:
                raise ValueError("PPFD needs no spectral conversion; range 0..10000")
        elif self.spectrum == "calibrated":
            if self.measured_lux_per_ppfd is None or not self.calibration_reference or len(self.calibration_reference.strip()) < 8:
                raise ValueError("A measured spectral factor and calibration reference are required")
        elif self.spectrum not in LUX_PER_PPFD or self.measured_lux_per_ppfd is not None or self.calibration_reference is not None:
            raise ValueError("Lux requires a listed source or a measured spectral calibration")
        return self

PHOTON_UNITS = {"ppfd": 1, "mmol_m2_s": 1000, "mol_m2_s": 1000000}


class LightPlan(StrictModel):
    leaf_response: LeafResponse | None = None
    intervals: list[LightInterval] = Field(min_length=1, max_length=1440)
    measurement_location: Literal["canopy","outdoor"]
    crop: str | None = None
    target_dli: float | None = Field(default=None, gt=0, le=100)
    target_reference: str | None = Field(default=None, min_length=8, max_length=500)
    greenhouse_transmission_percent: float | None = Field(default=None, gt=0, le=100)
    supplemental_ppfd: float | None = Field(default=None, gt=0, le=10000)
    available_lighting_hours: float | None = Field(default=None, ge=0, le=24)

    @model_validator(mode="after")
    def check(self):
        if self.crop is not None and self.crop not in CROPS:
            raise ValueError("Unknown crop light reference")
        if self.target_dli is not None and (not self.target_reference or len(self.target_reference.strip()) < 8):
            raise ValueError("A documented DLI target is required")
        if self.target_dli is None and self.target_reference is not None:
            raise ValueError("Target reference needs target DLI")
        if self.measurement_location == "outdoor" and self.greenhouse_transmission_percent is None:
            raise ValueError("Outdoor light requires measured greenhouse PAR transmission")
        if self.measurement_location == "canopy" and self.greenhouse_transmission_percent is not None:
            raise ValueError("Canopy light must not be reduced by glazing a second time")
        if self.available_lighting_hours is not None and self.supplemental_ppfd is None:
            raise ValueError("Available lighting hours require lamp PPFD")
        return self

def light_capabilities():
    return {"photon_units_to_umol": PHOTON_UNITS, "lux_per_fc": LUX_PER_FOOT_CANDLE, "lux_per_ppfd":LUX_PER_PPFD, "conversion_source":APOGEE, "crop_ranges":CROPS,
            "units":{"ppfd":"umol/m2/s","dli":"mol/m2/day"},
            "interval_basis":"user supplied interval mean; missing intervals are unknown"}

def convert_lux(value, spectrum, measured_factor=None):
    factor = measured_factor if spectrum == "calibrated" else LUX_PER_PPFD[spectrum]

    from math import isfinite

    if isinstance(value, bool) or isinstance(factor, bool):
        raise ValueError("Invalid light input")

    if value is None or factor is None:
        raise ValueError("Missing light input or factor")

    if not isfinite(value) or value < 0:
        raise ValueError("Invalid illuminance")

    if not isfinite(factor) or factor <= 0:
        raise ValueError("Invalid spectral factor")

    ppfd = value / factor
    if ppfd > 10000:
        raise ValueError("Converted PPFD outside 0..10000")
    return ppfd, factor


def calculate_light(plan: LightPlan):
    rows = []
    coverage = total = carbon = 0.0
    prev_end = 0
    transmission = (plan.greenhouse_transmission_percent or 100)/100
    for row in sorted(plan.intervals, key=lambda x:x.start_minute):
        if row.start_minute < prev_end:
            raise ValueError("Overlapping light intervals")
        prev_end = row.end_minute
        if row.unit in PHOTON_UNITS:
            ppfd, factor = row.value * PHOTON_UNITS[row.unit], None
        else:
            lux = row.value * LUX_PER_FOOT_CANDLE if row.unit == "fc" else row.value
            ppfd, factor = convert_lux(lux, row.spectrum, row.measured_lux_per_ppfd)
        minutes = row.end_minute-row.start_minute
        canopy = ppfd*transmission
        integrated = canopy*minutes*60/1e6
        net = plan.leaf_response.net(canopy) if plan.leaf_response else None
        if net is not None:
            carbon += net * minutes * 60 / 1e6
        total += integrated
        coverage += minutes
        rows.append({"start_minute":row.start_minute,"end_minute":row.end_minute,
                     "input_value":row.value,"unit":row.unit,"spectrum":row.spectrum,
                     "lux_per_ppfd":factor,"conversion_reference":row.calibration_reference if row.spectrum=="calibrated" else APOGEE if factor else None,
                     "net_leaf_co2_umol_m2_s": net,
                     "integrated_umol_m2": canopy * minutes * 60,
                     "input_ppfd":ppfd,"canopy_ppfd":canopy,"integrated_mol_m2":integrated})
    full = coverage == 1440
    target = plan.target_dli
    reference = CROPS.get(plan.crop)
    # Use the nearest acceptable boundary for a corrective plan, not an arbitrary average.
    if target is None and reference and full:
        target = min(reference['max'],max(reference['min'],total))
    deficit = max(0.0,target-total) if full and target is not None else None
    shade = max(0.0,100*(1-target/total)) if full and target is not None and total>0 else None
    hours = deficit/(plan.supplemental_ppfd*0.0036) if deficit is not None and plan.supplemental_ppfd is not None else None
    remaining = max(0.0,deficit-plan.supplemental_ppfd*0.0036*plan.available_lighting_hours) if hours is not None and plan.available_lighting_hours is not None else None
    status = None
    if full and reference:
        status = "below" if total < reference["min"] else "above" if total > reference["max"] else "within"
    return {"leaf_photosynthesis": {
                "basis": "Marshall-Biscoe 1980; representative leaf at interval-average PPFD and calibrated conditions",
                "calibration": plan.leaf_response.model_dump(),
                "net_co2_observed_mol_per_m2_leaf": carbon,
                "net_co2_daily_mol_per_m2_leaf": carbon if full else None,
                "net_carbon_g_per_m2_leaf_day": carbon * 12.011 if full else None,
                "canopy_yield_prediction": False,
            } if plan.leaf_response else None,
            "intervals":rows,"coverage_percent":coverage/14.4,"missing_minutes":1440-coverage,
            "integrated_partial_mol_m2":total,"dli_mol_m2_day":total if full else None,
            "mean_ppfd_over_recorded_intervals":total*1e6/(coverage*60),
            "crop_reference":reference,"crop_reference_status":status,"target_dli":target,
            "target_reference":plan.target_reference or (reference["source"] if reference and target is not None else None),
            "crop_minimum_met_percent":100*total/reference["min"] if full and reference else None,
            "crop_excess_mol_m2_day":max(0,total-reference["max"]) if full and reference else None,
            "target_met_percent":100*total/target if full and target is not None else None,
            "deficit_mol_m2_day":deficit,"optical_shade_required_percent":shade,
            "supplemental_hours_required":hours,"remaining_deficit_at_available_hours":remaining,
            "within_available_lighting_hours":hours <= plan.available_lighting_hours if hours is not None and plan.available_lighting_hours is not None else None,
            "conversion_is_spectral_estimate":any(row.unit in ("lux","fc") for row in plan.intervals),
            "method":"interval mean PPFD times seconds / 1e6; no extrapolation of gaps",
            "source":VTECH,"field_use_approved":False,"automatic_actuator_commands":[]}
