"""Independent numeric volume and equipment review. No execution or device access."""

import math
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, model_validator

from ..snapshot_identity import snapshot_fingerprint
from .injection_equipment import Channel, EquipmentProfile, PumpRange, validate_pump_range


class NumericEvidence(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    version: Literal[1]
    water_verified: bool
    coverage_complete: bool
    water: dict[str, Annotated[FiniteFloat, Field(ge=0)]] = Field(min_length=1, max_length=128)
    fertilizer: dict[str, Annotated[FiniteFloat, Field(ge=0)]] = Field(min_length=1, max_length=128)


class AcidInventory(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    version: Literal[1]
    name: str = Field(min_length=1, max_length=120)
    dose_ml: FiniteFloat = Field(gt=0)
    expected_ml: FiniteFloat = Field(gt=0)
    balanced: bool
    contributions: dict[str, Annotated[FiniteFloat, Field(ge=0)]] = Field(min_length=1)


class AcidProduct(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    chemical: str = Field(min_length=1)
    concentration_wt_percent: FiniteFloat = Field(gt=0, le=100)
    density_g_ml: FiniteFloat = Field(gt=0)


class AcidReceipt(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    schema_version: Literal[1]
    preparation_fingerprint: str = Field(pattern=r"^[a-f0-9]{64}$")
    status: Literal["received"]
    product: AcidProduct
    product_name: str = Field(min_length=1, max_length=120)
    target_ph: FiniteFloat = Field(gt=0, lt=14)
    carrier_liters: FiniteFloat = Field(gt=0)
    final_liters: FiniteFloat = Field(gt=0)
    upstream_dose_liters: FiniteFloat = Field(gt=0)
    independent_dose_liters: FiniteFloat = Field(gt=0)
    route: Literal["independent"]
    hardware_command: Literal[False]
    execution_authorized: Literal[False]


class VolumeProgram(BaseModel):
    acid_inventory: AcidInventory | None = None
    acid_receipt: AcidReceipt | None = None
    temperature_estimates: dict[str, Annotated[FiniteFloat, Field(ge=0)]] = Field(default_factory=dict, max_length=100)
    evidence: NumericEvidence | None = None
    model_config = ConfigDict(extra="forbid", strict=True)
    reference_ec_at_25_mS_cm: FiniteFloat | None = Field(default=None, ge=0)
    carrier_liters: FiniteFloat = Field(ge=0)
    concentrations_g_per_l: dict[
        Channel, dict[Annotated[str, Field(min_length=1, max_length=120)], Annotated[FiniteFloat, Field(gt=0)]]
    ] = Field(default_factory=dict)
    acid_reconciliation_pending: bool = Field(default=False, strict=True)
    doses: dict[Channel, FiniteFloat] = Field(min_length=1, max_length=12)
    available_liters: dict[Channel, FiniteFloat] = Field(default_factory=dict)

    @model_validator(mode="after")
    def check_program(self):
        if self.acid_receipt:
            receipt = self.acid_receipt
            if (self.acid_inventory or self.acid_reconciliation_pending or "direct" in self.doses
                    or receipt.independent_dose_liters != receipt.upstream_dose_liters
                    or receipt.carrier_liters != self.carrier_liters
                    or not math.isclose(receipt.final_liters, self.carrier_liters + math.fsum(self.doses.values())
                                        + receipt.independent_dose_liters, rel_tol=1e-10)):
                raise ValueError("Inconsistent acid volumes")
        if self.acid_inventory and "direct" not in self.doses:
            raise ValueError("Included inventory requires direct delivery")
        if "direct" in self.doses:
            if len(self.doses) != 1 or self.carrier_liters != 0:
                raise ValueError("Direct delivery excludes carrier and other channels")
        elif self.carrier_liters <= 0:
            raise ValueError("Concentrate delivery requires carrier")
        if any(v <= 0 for v in self.doses.values()) or self.available_liters.keys() - self.doses.keys():
            raise ValueError("Invalid dose or inventory channel")
        if self.concentrations_g_per_l.keys() - self.doses.keys() or "direct" in self.concentrations_g_per_l:
            raise ValueError("Invalid prepared channel")
        if any(v < 0 for v in self.available_liters.values()):
            raise ValueError("Negative inventory")
        return self

    def balance(self):
        volume = positive_float(self.carrier_liters + math.fsum(self.doses.values()), "volume")
        receipt = self.acid_receipt.model_dump() if self.acid_receipt else None
        if receipt:
            receipt["fingerprint"] = snapshot_fingerprint(receipt)
            volume = receipt["final_liters"]
        direct = "direct" in self.doses
        tanks = [
            {
                "id": k,
                "dose_ml": positive_float(v * 1000, "milliliters"),
                "ingredients": [],
                **({"available_liters": self.available_liters[k]} if k in self.available_liters else {}),
            }
            for k, v in self.doses.items()
        ]
        for tank in tanks:
            amounts = self.concentrations_g_per_l.get(tank["id"])
            if amounts:
                tank["prepared"] = {"amounts_per_l": amounts}
                tank["ingredients"] = [{"name": name, "unit": "g"} for name in amounts]
        return {
            **({"evidence": self.evidence.model_dump()} if self.evidence else {}),
            **({"acid_inventory": self.acid_inventory.model_dump()} if self.acid_inventory else {}),
            **({"temperature_estimates": self.temperature_estimates} if self.temperature_estimates else {}),
            "acid_reconciliation_pending": self.acid_reconciliation_pending,
            "mode": "direct" if direct else "multi",
            "liters": volume,
            "tanks": tanks,
            "delivery": {"carrier_water_liters": self.carrier_liters, "direct_liquid_liters": receipt["independent_dose_liters"] if receipt else 0.0,
                         **({"acid_receipt": receipt} if receipt else {})},
            "ingredients": [],
            "findings": [],
            "reference_ec_at_25_mS_cm": self.reference_ec_at_25_mS_cm,
            "complete": True,
            "exportable": True,
        }


def positive_float(value, label):
    if not math.isfinite(value) or value <= 0:
        raise ValueError("Invalid " + label)
    return value


class PumpOperatingPoint(PumpRange):
    """Declared flow range at the calibrated operating pressure, not a pump curve."""

    operating_pressure_bar: FiniteFloat = Field(ge=0)
    available_liters: FiniteFloat | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def validate_flow_range(self):
        validate_pump_range(self)
        return self


class InjectionSettings(BaseModel):
    """Optional delivery planning inputs, never persisted as a recipe modification."""

    model_config = ConfigDict(extra="forbid", strict=True)
    flow_basis: Literal["carrier", "final"]
    flow_l_per_h: FiniteFloat = Field(gt=0)
    pumps: dict[Channel, PumpOperatingPoint] = Field(default_factory=dict, max_length=13)
    simultaneous_max_flow_l_per_h: FiniteFloat | None = Field(default=None, gt=0)
    equipment_profile: EquipmentProfile | None = None
    observed_l_per_h: dict[Channel, Annotated[FiniteFloat, Field(ge=0)]] = Field(default_factory=dict)


def _pump_target(channel, required_liters, duration, operating_point, stock_available_liters=None):
    required_flow = positive_float(required_liters / duration, "required pump flow")
    findings = []
    pump_inventory = operating_point.available_liters if operating_point is not None else None
    if (
        stock_available_liters is not None
        and pump_inventory is not None
        and not math.isclose(stock_available_liters, pump_inventory, rel_tol=1e-9, abs_tol=1e-9)
    ):
        raise ValueError(f"Pump inventory for channel {channel} disagrees with prepared stock inventory")
    available = stock_available_liters if stock_available_liters is not None else pump_inventory
    if operating_point is None:
        findings.append("equipment_not_declared")
    else:
        if not operating_point.min_flow_l_per_h <= required_flow <= operating_point.max_flow_l_per_h:
            findings.append("outside_declared_flow_range")
        if not math.isclose(
            operating_point.operating_pressure_bar, operating_point.calibrated_pressure_bar, rel_tol=1e-9, abs_tol=1e-9
        ):
            findings.append("pressure_not_at_calibrated_point")
        if available is None:
            findings.append("inventory_not_declared")
    if available is not None and available < required_liters:
        findings.append("insufficient_available_inventory")
    return {
        "channel_id": channel,
        "required_flow_l_per_h": required_flow,
        "required_liters": required_liters,
        "operating_point": operating_point.model_dump() if operating_point is not None else None,
        "available_liters": available,
        "available_runtime_h": available / required_flow if available is not None else None,
        "findings": findings,
    }


def _simultaneous_capacity(channels, settings, final_flow):
    """Check declared shared throughput and intersect calibrated channel ranges."""
    total = math.fsum(channel["required_flow_l_per_h"] for channel in channels)
    limit = settings.simultaneous_max_flow_l_per_h
    findings = []
    if len(channels) > 1 and limit is None:
        findings.append("simultaneous_capacity_not_declared")
    if limit is not None and total > limit:
        findings.append("simultaneous_capacity_exceeded")
    lower, upper = [], []
    for channel in channels:
        point = channel["operating_point"]
        if point is None or "pressure_not_at_calibrated_point" in channel["findings"]:
            break
        fraction = channel["required_flow_l_per_h"] / final_flow
        lower.append(point["min_flow_l_per_h"] / fraction)
        upper.append(point["max_flow_l_per_h"] / fraction)
    else:
        if upper and (len(channels) == 1 or limit is not None):
            if limit is not None:
                upper.append(limit / (total / final_flow))
            if max(lower) > min(upper):
                findings.append("no_common_calibrated_flow_range")
            else:
                return {
                    "total_target_flow_l_per_h": total,
                    "declared_max_flow_l_per_h": limit,
                    "min_final_flow_l_per_h": max(lower),
                    "max_final_flow_l_per_h": min(upper),
                }, findings
    return {
        "total_target_flow_l_per_h": total,
        "declared_max_flow_l_per_h": limit,
        "min_final_flow_l_per_h": None,
        "max_final_flow_l_per_h": None,
    }, findings


def _controller_draft(plan, injection, settings):
    """Bind the non-executable target data to its preparation and declared equipment."""
    preparation = plan
    preparation_id = snapshot_fingerprint(preparation)
    draft = {
        "schema": "agrinest.injection-targets",
        "schema_version": 1,
        "hardware_command": False,
        "authorization": "not_authorized",
        "requires_operator_review": True,
        "preparation_fingerprint": preparation_id,
        "preparation": preparation,
        "flow_basis": settings.flow_basis,
        "final_flow_l_per_h": injection["final_flow_l_per_h"],
        "carrier_flow_l_per_h": injection["carrier_flow_l_per_h"],
        "duration_h": injection["duration_h"],
        "channels": injection["channels"],
        "simultaneous_capacity": injection["simultaneous_capacity"],
        "status": injection["status"],
        "findings": injection["findings"],
        "separate_materials": injection["separate_materials"],
    }
    if settings.equipment_profile is not None:
        draft["equipment_profile"] = settings.equipment_profile.descriptor()
    draft["draft_fingerprint"] = snapshot_fingerprint(draft)
    return draft


def review_delivery(plan: dict, settings: InjectionSettings) -> dict:
    """Size a draft using the existing plan's volume balance; no hardware I/O."""
    if not plan["complete"]:
        return {"status": "incomplete_preparation", "hardware_command": False, "channels": []}
    direct = plan["mode"] == "direct"
    delivery = plan["delivery"]
    volume = plan["liters"]
    carrier_fraction = delivery["carrier_water_liters"] / volume
    if direct and settings.flow_basis != "final":
        raise ValueError("Direct transfer requires the flow of the finished nutrient solution")
    final_flow = settings.flow_l_per_h if settings.flow_basis == "final" else settings.flow_l_per_h / carrier_fraction
    final_flow = positive_float(final_flow, "final flow")
    duration = positive_float(volume / final_flow, "delivery duration")
    required = {"direct": volume} if direct else {tank["id"]: tank["dose_ml"] / 1000 for tank in plan["tanks"]}
    if set(settings.pumps) - set(required):
        raise ValueError("Pump details refer to an inactive delivery channel")
    profile = settings.equipment_profile
    if profile is not None:
        for channel, point in settings.pumps.items():
            calibration = profile.pumps.get(channel)
            if calibration is None or any(
                getattr(point, key) != value for key, value in calibration.model_dump().items()
            ):
                raise ValueError(f"Pump calibration for channel {channel} disagrees with equipment profile")
        if profile.simultaneous_max_flow_l_per_h is not None:
            if settings.simultaneous_max_flow_l_per_h not in (None, profile.simultaneous_max_flow_l_per_h):
                raise ValueError("Shared pump capacity disagrees with equipment profile")
            settings = settings.model_copy(
                update={"simultaneous_max_flow_l_per_h": profile.simultaneous_max_flow_l_per_h}
            )
    stock_inventory = {tank["id"]: tank["available_liters"] for tank in plan["tanks"] if "available_liters" in tank}
    channels = [
        _pump_target(channel, amount, duration, settings.pumps.get(channel), stock_inventory.get(channel))
        for channel, amount in required.items()
    ]
    if settings.observed_l_per_h.keys() - required.keys():
        raise ValueError("Observation for unknown channel")
    mismatch = any(
        not math.isclose(
            settings.observed_l_per_h[row["channel_id"]], row["required_flow_l_per_h"], rel_tol=1e-9, abs_tol=1e-9
        )
        for row in channels
        if row["channel_id"] in settings.observed_l_per_h
    )
    separate = [] if direct else [item["name"] for item in plan["ingredients"] if item["assignment"] == "separate"]
    findings = []
    if plan["acid_reconciliation_pending"]:
        findings.append("industrial_acid_requires_upstream_recipe_reconciliation")
    if mismatch:
        findings.append("injection_flow_mismatch")
    if not plan["exportable"]:
        findings.append("preparation_not_exportable")
    if separate:
        findings.append("separate_material_additions_not_in_pump_targets")
    if any(channel["findings"] for channel in channels):
        findings.append("equipment_or_inventory_review")
    capacity, capacity_findings = _simultaneous_capacity(channels, settings, final_flow)
    findings.extend(capacity_findings)
    report = {
        "schema_version": 1,
        "status": "review_required" if findings else "calculated_draft",
        "hardware_command": False,
        "mode": "direct_transfer" if direct else "concentrate_injection",
        "input_flow_basis": settings.flow_basis,
        "input_flow_l_per_h": settings.flow_l_per_h,
        "final_flow_l_per_h": final_flow,
        "carrier_flow_l_per_h": None if direct else final_flow * carrier_fraction,
        "direct_liquid_flow_l_per_h": None if direct else delivery["direct_liquid_liters"] / duration,
        "duration_h": duration,
        "channels": channels,
        "simultaneous_capacity": capacity,
        "separate_materials": separate,
        "findings": findings,
        "assumptions": ["constant_flow", "additive_volume", "no_hydraulic_or_hardware_approval"],
    }
    report["controller_draft"] = _controller_draft(plan, report, settings)
    return report


# Planning only. Never widen the PLC, meter, gateway or handoff contracts.
ExpansionChannel = Annotated[str, Field(pattern=r"^[A-X]$")]


class ExpansionProgram(VolumeProgram):
    doses: dict[ExpansionChannel, FiniteFloat] = Field(min_length=1, max_length=24)
    available_liters: dict[ExpansionChannel, FiniteFloat] = Field(default_factory=dict)
    acid_inventory: None = None
    acid_receipt: None = None
    concentrations_g_per_l: dict = Field(default_factory=dict, max_length=0)


class ExpansionSettings(InjectionSettings):
    equipment_profile: None = None
    pumps: dict = Field(default_factory=dict, max_length=0)
    observed_l_per_h: dict[ExpansionChannel, Annotated[FiniteFloat, Field(ge=0)]] = Field(default_factory=dict)


class ExpansionReview(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    program: ExpansionProgram
    review: ExpansionSettings


def review_expansion(payload: ExpansionReview) -> dict:
    report = review_delivery(payload.program.balance(), payload.review)
    # A capacity study must never be accepted as a controller draft.
    report.pop("controller_draft", None)
    report.update(planning_only=True, authorization="not_authorized", tank_limit=24)
    return report
