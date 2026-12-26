"""Manual climate snapshot. No device, network, nutrition or actuator integration."""
from datetime import datetime, date
from pydantic import BaseModel, ConfigDict, Field, model_validator
from .climate_monitor import climate_reading
from .vpd_chart import build_vpd_chart
from .manual_advice import moisture_advice
from .expert import diagnose
from .farmer_advice import farmer_advice_fa
from .light_planning import LUX_PER_FOOT_CANDLE, LUX_PER_PPFD, APOGEE, convert_lux
from typing import Literal, Any
from math import isfinite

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


from pydantic import BaseModel as _MorphologyBase
from pydantic import Field as _MorphologyField
from pydantic import ConfigDict as _MorphologyConfig


class PlantMorphologyInput(_MorphologyBase):
    model_config = _MorphologyConfig(
        extra="forbid",
        strict=True,
        allow_inf_nan=False
    )

    plants_per_m2: float | None = _MorphologyField(
        default=None, gt=0
    )

    plant_height_cm: float | None = _MorphologyField(
        default=None, gt=0
    )

    stems_per_plant: float | None = _MorphologyField(
        default=None, gt=0
    )

    leaves_per_plant: float | None = _MorphologyField(
        default=None, ge=0
    )

    mean_leaf_area_cm2: float | None = _MorphologyField(
        default=None, ge=0
    )

    measured_leaf_area_m2_per_plant: float | None = _MorphologyField(
        default=None, ge=0
    )

    fruits_per_plant: float | None = _MorphologyField(
        default=None, ge=0
    )

    mean_fruit_fresh_mass_g: float | None = _MorphologyField(
        default=None, ge=0
    )

    fruit_dry_matter_fraction: float | None = _MorphologyField(
        default=None, ge=0, le=1
    )

    fruit_carbon_fraction_dm: float | None = _MorphologyField(
        default=None, ge=0, le=1
    )

    canopy_extinction_coefficient: float | None = _MorphologyField(
        default=None, ge=0
    )

    incident_ppfd: float | None = _MorphologyField(
        default=None, ge=0
    )


class DynamicPhysiologyParameters(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    parameter_reference: str = Field(min_length=8, max_length=1000)
    gm: float | None = Field(default=None, gt=0, le=5)
    retention_theta_residual: float | None = Field(default=None, ge=0, lt=1)
    retention_theta_saturated: float | None = Field(default=None, gt=0, le=1)
    retention_alpha_per_m: float | None = Field(default=None, gt=0, le=10000)
    retention_n: float | None = Field(default=None, gt=1, le=20)
    retention_osmotic_potential_mpa: float | None = Field(default=None, ge=-10, le=0)
    sink_feedback_half_saturation_g_c: float | None = Field(default=None, gt=0, le=100000.0)
    sink_feedback_min_fraction: float | None = Field(default=None, gt=0, le=1)
    memory_tau_s: float | None = Field(default=None, gt=0, le=100000000.0)
    damage_rate_s: float | None = Field(default=None, ge=0, le=1)
    repair_rate_s: float | None = Field(default=None, ge=0, le=1)
    light_threshold: float | None = Field(default=None, gt=0, le=10000)
    root_width_c: float | None = Field(default=None, gt=0, le=100)
    root_optimum_c: float | None = Field(default=None, gt=0, le=60)
    extinction_k: float | None = Field(default=None, gt=0, le=5)
    heat_scale: float | None = Field(default=None, gt=0, le=10)
    boundary_scale: float | None = Field(default=None, gt=0, le=10)
    conductivity_scale: float | None = Field(default=None, gt=0, le=100)
    vegetative_demand: float | None = Field(default=None, gt=0, le=10000)
    fruit_demand: float | None = Field(default=None, ge=0, le=10000)
    transport_g_c_day: float | None = Field(default=None, ge=0, le=100000.0)
    storage_g_c_day: float | None = Field(default=None, ge=0, le=100000.0)
    release_g_c_day: float | None = Field(default=None, ge=0, le=100000.0)
    capacity_g_c: float | None = Field(default=None, gt=0, le=100000.0)
    leaf_expansion_m2_g_c: float | None = Field(default=None, gt=0, le=5)
    vcmax25: float | None = None
    jmax25: float | None = None
    kc25: float | None = None
    ko25: float | None = None
    gamma25: float | None = None
    rd25: float | None = None
    tpu: float | None = None
    ha_vcmax: float | None = None
    ha_jmax: float | None = None
    ha_kc: float | None = None
    ha_ko: float | None = None
    ha_gamma: float | None = None
    ha_rd: float | None = None
    oxygen: float | None = None
    alpha: float | None = None
    theta: float | None = None
    g0: float | None = None
    g1: float | None = None
    gs_max: float | None = None
    psi50_stomata: float | None = None
    psi_slope: float | None = None
    tau_open_s: float | None = None
    tau_close_s: float | None = None
    leaf_area_m2_plant: float | None = None
    leaf_temp_min_c: float | None = None
    leaf_temp_max_c: float | None = None
    psi_min: float | None = None
    psi_max: float | None = None
    ci_upper_ppm: float | None = None
    max_step_s: float | None = None
    max_interval_s: float | None = None
    initial_gs: float | None = None
    hydraulic_k: tuple[float, float, float] | list[float] | None = None
    hydraulic_c: tuple[float, float, float] | list[float] | None = None
    heights_m: tuple[float, float, float] | list[float] | None = None
    initial_psi: tuple[float, float, float] | list[float] | None = None


class DynamicPhysiologyForcing(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    forcing_reference: str = Field(min_length=8, max_length=1000)
    start_time_s: float
    duration_s: float
    air_temp_c: float
    rh_percent: float
    co2_ppm: float
    ppfd: float
    pressure_kpa: float
    gbw: float
    soil_psi_mpa: float | None = None
    rootzone_vwc_percent: float | None = Field(default=None, ge=0, le=100)
    rootzone_temp_c: float | None = Field(default=None, ge=-40, le=70)
    emissivity: float
    heat_transfer_w_m2_k: float
    absorbed_shortwave_w_m2: float
    incident_longwave_w_m2: float



from pydantic import BaseModel, ConfigDict, Field

class HydraulicStomatalInput(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        allow_inf_nan=False,
        strict=True,
    )

    atmospheric_pressure_kpa: float | None = Field(
        default=None, ge=30, le=120
    )

    stomatal_water_conductance_mol_m2_s: float | None = Field(
        default=None, ge=0, le=10
    )

    boundary_water_conductance_mol_m2_s: float | None = Field(
        default=None, ge=1e-8, le=100
    )

    hydraulic_conductance_mmol_m2_s_mpa: float | None = Field(
        default=None, ge=0, le=10000
    )

    root_water_potential_mpa: float | None = Field(
        default=None, ge=-20, le=2
    )

    leaf_water_potential_mpa: float | None = Field(
        default=None, ge=-20, le=2
    )

    minimum_leaf_water_potential_mpa: float | None = Field(
        default=None, ge=-20, le=2
    )

    net_assimilation_umol_m2_s: float | None = Field(
        default=None, ge=-200, le=200
    )


class CanopyPhotosynthesisParameters(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    amax: float = Field(gt=0, le=200)
    alpha: float = Field(gt=0, le=1)
    theta: float = Field(gt=0, le=1)
    rd: float = Field(ge=0, le=100)


class CanopyLightInput(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    incident_ppfd: float | None = Field(default=None, ge=0, le=10000)
    extinction_coefficient: float | None = Field(default=None, gt=0, le=10)
    extinction_reference: str | None = Field(default=None, min_length=8, max_length=1000)
    photosynthesis_parameters: CanopyPhotosynthesisParameters | None = None
    photosynthesis_reference: str | None = Field(default=None, min_length=8, max_length=1000)

    @model_validator(mode="after")
    def check_references(self):
        for value, reference in (
            (self.extinction_coefficient, self.extinction_reference),
            (self.photosynthesis_parameters, self.photosynthesis_reference),
        ):
            if value is not None and (not reference or len(reference.strip()) < 8):
                raise ValueError("Canopy parameters require documented provenance")
        return self


class DailyCanopyLightPoint(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    elapsed_seconds: float = Field(ge=0, le=86400)
    ppfd_umol_m2_s: float = Field(ge=0, le=10000)


class CanopyCarbonInput(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    history_scope: Literal["complete_local_day"] | None = None
    history_local_date: str | None = Field(default=None, min_length=10, max_length=10)
    history_reference: str | None = Field(default=None, min_length=8, max_length=1000)
    day_length_seconds: Literal[86400] | None = None
    maximum_gap_seconds: float | None = Field(default=None, gt=0, le=86400)
    daily_light_history: list[DailyCanopyLightPoint] | None = Field(default=None, min_length=2, max_length=1441)
    demand_reference: str | None = Field(default=None, min_length=8, max_length=1000)
    additional_cost_excludes_leaf_respiration: bool | None = None
    fruit_dry_growth_g_per_fruit_day: float | None = Field(default=None, ge=0)
    fruit_carbon_fraction: float | None = Field(default=None, ge=0, le=1)
    vegetative_dry_growth_g_per_plant_day: float | None = Field(default=None, ge=0)
    vegetative_carbon_fraction: float | None = Field(default=None, ge=0, le=1)
    additional_carbon_cost_g_m2_day: float | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def check_history(self):
        if self.daily_light_history is not None:
            rows = self.daily_light_history
            if (self.history_scope != "complete_local_day"
                or self.day_length_seconds != 86400
                or self.maximum_gap_seconds is None
                or not self.history_local_date
                or not self.history_reference
                or len(self.history_reference.strip()) < 8):
                raise ValueError("Daily history requires date, provenance and coverage contract")
            date.fromisoformat(self.history_local_date)
            if rows[0].elapsed_seconds != 0 or rows[-1].elapsed_seconds != 86400:
                raise ValueError("Complete daily light history must span 0 to 86400 seconds")
            if any(not 0 < b.elapsed_seconds-a.elapsed_seconds <= self.maximum_gap_seconds
                   for a,b in zip(rows, rows[1:])):
                raise ValueError("Daily light history contains invalid order or gap")
        if self.demand_reference is not None and len(self.demand_reference.strip()) < 8:
            raise ValueError("Demand provenance must not be blank")
        return self


class LeafTemperatureParameter(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    reference: str = Field(min_length=8,max_length=1000)
    model: Literal["arrhenius","peaked_arrhenius"]
    valid_min_c: float = Field(ge=-40,le=70)
    valid_max_c: float = Field(ge=-40,le=70)
    value_25c: float = Field(ge=0)
    activation_energy_j_mol: float = Field(ge=0)
    deactivation_energy_j_mol: float | None = Field(default=None,gt=0)
    entropy_j_mol_k: float | None = None

    @model_validator(mode="after")
    def check(self):
        if self.valid_min_c >= self.valid_max_c or len(self.reference.strip())<8:
            raise ValueError("Invalid temperature calibration scope")
        if self.model=="peaked_arrhenius" and (self.deactivation_energy_j_mol is None or self.entropy_j_mol_k is None):
            raise ValueError("Peaked Arrhenius requires deactivation and entropy")
        return self


class LeafCouplingInput(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    photosynthetic_pathway: Literal["C3"] | None = None
    parameter_reference: str | None = Field(default=None,min_length=8,max_length=2000)
    air_pressure_kpa: float | None = Field(default=None,ge=30,le=120)
    oxygen_mmol_mol: float | None = Field(default=None,gt=0,le=1000)
    effective_quantum_yield: float | None = Field(default=None,ge=0,le=1)
    electron_transport_curvature: float | None = Field(default=None,gt=0,le=1)
    medlyn_g0: float | None = Field(default=None,gt=0,le=10)
    medlyn_g1: float | None = Field(default=None,ge=0)
    boundary_conductance_water_mol_m2_s: float | None = Field(default=None,gt=0,le=100)
    boundary_conductance_co2_mol_m2_s: float | None = Field(default=None,gt=0,le=100)
    root_water_potential_mpa: float | None = Field(default=None,ge=-20,le=2)
    hydraulic_conductance_mmol_m2_s_mpa: float | None = Field(default=None,gt=0,le=10000)
    stomatal_psi50_mpa: float | None = Field(default=None,ge=-20,lt=0)
    stomatal_psi_slope_per_mpa: float | None = Field(default=None,gt=0)
    air_density_kg_m3: float | None = Field(default=None,gt=0)
    heat_transfer_resistance_s_m: float | None = Field(default=None,gt=0)
    absorbed_shortwave_w_m2: float | None = Field(default=None,ge=0)
    incident_longwave_w_m2: float | None = Field(default=None,ge=0)
    leaf_emissivity: float | None = Field(default=None,gt=0,le=1)
    energy_storage_w_m2: float | None = None
    leaf_solver_min_c: float | None = Field(default=None,ge=-40,le=70)
    leaf_solver_max_c: float | None = Field(default=None,ge=-40,le=70)
    energy_area_basis: Literal["one_sided_leaf"] | None = None
    temperature_parameter_bank: dict[Literal["vcmax","jmax","kc","ko","gamma_star","rd","tpu"],LeafTemperatureParameter] | None = None

    @model_validator(mode="after")
    def check(self):
        if self.parameter_reference is not None and len(self.parameter_reference.strip())<8:
            raise ValueError("Parameter provenance must not be blank")
        if self.leaf_solver_min_c is not None and self.leaf_solver_max_c is not None and self.leaf_solver_min_c>=self.leaf_solver_max_c:
            raise ValueError("Invalid leaf solver domain")
        return self


class CropCalibrationParameter(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    value: float | list[float]
    unit: str = Field(min_length=1,max_length=100)
    reference: str = Field(min_length=8,max_length=1000)
    origin: Literal["measured","fitted","published"]
    absolute_error: float | None = Field(default=None,ge=0)


class CropCalibrationInput(BaseModel):
    zone_id: str | None = Field(default=None,min_length=1,max_length=80)
    station_id: str | None = Field(default=None,min_length=1,max_length=80)
    cultivation_environment: Literal["field","greenhouse"] | None = None
    rootzone_substrate: str | None = Field(default=None,min_length=1,max_length=80)
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    crop: str = Field(min_length=1,max_length=80)
    cultivar: str = Field(min_length=1,max_length=100)
    growth_stage: str = Field(min_length=1,max_length=100)
    temperature_valid_min_c: float | None = Field(default=None,ge=-40,le=70)
    temperature_valid_max_c: float | None = Field(default=None,ge=-40,le=70)
    parameters: dict[str,CropCalibrationParameter] = Field(max_length=80)

    @model_validator(mode="after")
    def check(self):
        lo,hi=self.temperature_valid_min_c,self.temperature_valid_max_c
        if (lo is None)!=(hi is None) or lo is not None and lo>=hi:
            raise ValueError("Calibration temperature domain requires both bounds")
        return self


# Existing advanced private models have their own scientific validators. This
# transport allowlist excludes snapshot identity, actuator data and other domains.
ADVANCED_OBJECTS=frozenset(("carbon_balance_inputs","carbon_capacity_inputs","mesophyll_parameters",
    "photoprotection_parameters","phloem_reserve_inputs","physiological_memory_inputs",
    "sensitivity_config","source_sink_inputs","coupled_uncertainty_inputs"))
ADVANCED_ARRAYS=frozenset(("hydraulic_time_series","stomatal_time_series","leaf_carbon_history",
    "canopy_layer_parameters","physiology_scenarios","canopy_scenarios","thermal_scenarios","mass_balance_scenarios","canopy_flux_layers"))
ADVANCED_TEXT=frozenset(("hydraulic_parameter_reference","hydraulic_flux_basis","stomatal_parameter_reference",
    "canopy_optical_reference","canopy_profile_reference","photosynthesis_ppfd_basis",
    "air_exchange_basis","thermal_accounting_basis","co2_measurement_basis","energy_surface_scope"))
ADVANCED_NUMBERS=frozenset(("air_pressure_kpa","max_history_gap_seconds","leaf_area_index","canopy_ground_area_m2",
    "direct_ppfd_horizontal","diffuse_ppfd_horizontal","direct_extinction_coefficient","diffuse_extinction_coefficient",
    "leaf_par_absorptance","canopy_layer_count","initial_root_psi_mpa","initial_stem_psi_mpa","initial_leaf_psi_mpa",
    "soil_root_k_mmol_s_mpa","root_stem_k_mmol_s_mpa","stem_leaf_k_mmol_s_mpa",
    "root_capacitance_mmol_mpa","stem_capacitance_mmol_mpa","leaf_capacitance_mmol_mpa",
    "root_height_m","stem_height_m","leaf_height_m","hydraulic_max_step_s","hydraulic_max_interval_s",
    "hydraulic_valid_psi_min_mpa","hydraulic_valid_psi_max_mpa","initial_gs_water_mol_m2_s",
    "stomatal_opening_tau_s","stomatal_closing_tau_s","stomatal_max_interval_s",
    "greenhouse_volume_m3","greenhouse_air_exchange_m3_s","crop_net_co2_uptake_mol_s","co2_injection_kg_h",
    "crop_transpiration_kg_h","substrate_evaporation_kg_h","fog_evaporation_kg_h","condensation_kg_h",
    "dehumidification_kg_h","prediction_seconds","greenhouse_thermal_capacity_j_k","cover_heat_transfer_w_k",
    "floor_heat_transfer_w_k","floor_temp_c","net_absorbed_solar_w","net_longwave_loss_w",
    "heating_delivered_w","sensible_cooling_w","dehumidifier_sensible_heat_w","condensation_heat_return_fraction",
    "target_air_temp_c","target_co2_ppm","target_rh_percent","ci_umol_mol","measured_transpiration_mmol_m2_s",
    "leaf_surface_co2_umol_mol","leaf_surface_vpd_kpa","leaf_surface_rh_fraction","ball_berry_g0","ball_berry_m",
    "reference_respiration_umol_m2_s","respiration_reference_temp_c","respiration_q10",
    "net_radiation_w_m2","aerodynamic_resistance_s_m","surface_resistance_s_m",
    "electron_transport_umol_m2_s","vcmax_at_leaf_temp_umol_m2_s","jmax_at_leaf_temp_umol_m2_s",
    "kc_at_leaf_temp_umol_mol","ko_at_leaf_temp_mmol_mol","gamma_star_at_leaf_temp_umol_mol",
    "rd_at_leaf_temp_umol_m2_s","tpu_at_leaf_temp_umol_m2_s"))

def validate_advanced_models(values):
    allowed=ADVANCED_OBJECTS|ADVANCED_ARRAYS|ADVANCED_TEXT|ADVANCED_NUMBERS
    count=0
    def check(v,depth=0):
        nonlocal count
        count+=1
        if depth>8 or count>30000:raise ValueError("Advanced climate structure exceeds budget")
        if isinstance(v,dict):
            if len(v)>128 or any(not isinstance(k,str) or len(k)>120 for k in v):raise ValueError("Invalid advanced field map")
            for x in v.values():check(x,depth+1)
        elif isinstance(v,list):
            if len(v)>1441:raise ValueError("Advanced history exceeds sample budget")
            for x in v:check(x,depth+1)
        elif isinstance(v,str):
            if len(v)>2000:raise ValueError("Advanced field text too long")
        elif isinstance(v,(float,int)) and not isinstance(v,bool):
            if not isfinite(v):raise ValueError("Nonfinite advanced data")
        elif v is not None and not isinstance(v,bool):
            raise ValueError("Invalid advanced climate value")
    for k,v in values.items():
        if k not in allowed:raise ValueError("Unknown private climate model input: "+k)
        if v is None:continue
        if k in ADVANCED_OBJECTS and not isinstance(v,dict):raise ValueError(k+" requires an object")
        if k in ADVANCED_ARRAYS and not isinstance(v,list):raise ValueError(k+" requires an array")
        if k in ADVANCED_TEXT and not isinstance(v,str):raise ValueError(k+" requires text")
        if k in ADVANCED_NUMBERS and (not isinstance(v,(float,int)) or isinstance(v,bool)):raise ValueError(k+" requires a number")
        check(v)
    return values


from .private_expert.field_calibration import Campaign, LeafValidation, DynamicFit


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
    outside_temp_c: float | None = Field(default=None, ge=-40, le=70)
    outside_rh_percent: float | None = Field(default=None, ge=0, le=100)
    outside_radiation_w_m2: float | None = Field(default=None, ge=0, le=2000)
    wind_m_s: float | None = Field(default=None, ge=0, le=150)
    rootzone_substrate: str | None = Field(default=None, min_length=1, max_length=80)
    rootzone_temp_c: float | None = Field(default=None, ge=-40, le=70)
    rootzone_vwc_percent: float | None = Field(default=None, ge=0, le=100)
    crop: str | None = Field(default=None, max_length=80)
    period: str | None = Field(default=None, max_length=10)
    sensor_error_bounds: dict[Literal["air_temp_c", "rh_percent", "leaf_temp_c"], float] | None = None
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
        validate_advanced_models(self.advanced_model_inputs or {})
        campaigns=self.field_calibration_campaigns or []
        if len({c.model for c in campaigns})!=len(campaigns):
            raise ValueError("Only one calibration campaign per model per reading")
        if any(v<0 for v in (self.physiology_error_bounds or {}).values()):
            raise ValueError("Negative physiological error bound")
        if any(not 0 <= v <= 100 for v in (self.sensor_error_bounds or {}).values()):
            raise ValueError("Invalid absolute sensor error bound")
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
        if self.canopy_carbon_inputs and self.canopy_carbon_inputs.daily_light_history:
            if date.fromisoformat(self.canopy_carbon_inputs.history_local_date) >= t.date():
                raise ValueError("Complete observed light history must predate the current snapshot local day")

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

    cultivation_environment: Literal["field","greenhouse"] | None = None
    radiation_basis: Literal["above_canopy","leaf"] | None = None
    fruit_count: int | None = Field(default=None,ge=0,le=100000)
    plant_age_days: int | None = Field(default=None,ge=0,le=100000)
    represented_plants: int | None = Field(default=None,gt=0,le=10000000)
    initial_starch_g_c: float | None = Field(default=None,ge=0,le=100000)
    initial_sugar_g_c: float | None = Field(default=None,ge=0,le=100000)
    plant_morphology: PlantMorphologyInput | None = None
    coupled_dynamic_parameters: DynamicPhysiologyParameters | None = None
    coupled_dynamic_history: list[DynamicPhysiologyForcing] | None = Field(default=None, max_length=288)
    hydraulic_stomatal_inputs: HydraulicStomatalInput | None = None
    canopy_light_inputs: CanopyLightInput | None = None
    canopy_carbon_inputs: CanopyCarbonInput | None = None
    leaf_coupling_inputs: LeafCouplingInput | None = None
    cultivar: str | None = Field(default=None,min_length=1,max_length=100)
    growth_stage: str | None = Field(default=None,min_length=1,max_length=100)
    crop_calibration: CropCalibrationInput | None = None
    analysis_goal: Literal["balanced","carbon","water","stress"] = "balanced"
    dynamic_fit: DynamicFit | None = None
    field_calibration_campaigns: list[Campaign] | None = Field(default=None,max_length=2)
    leaf_field_validation: LeafValidation | None = None
    advanced_model_inputs: dict[str,Any] | None = None
    physiology_error_bounds: dict[Literal["air_pressure_kpa","stomatal_water_conductance_mol_m2_s","boundary_water_conductance_mol_m2_s","hydraulic_conductance_mmol_m2_s_mpa","root_water_potential_mpa","leaf_water_potential_mpa","net_assimilation_umol_m2_s","co2_ppm","ppfd_umol_m2_s"],float] | None = None
    coupled_future_forcing: list[DynamicPhysiologyForcing] | None = Field(default=None,min_length=1,max_length=12)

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


def analyze_manual(r: ManualClimateReading, *, history=(), analysis_topics=()) -> dict:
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
    result = {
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

    from .private_expert.production_report import production_report
    from .private_expert.advanced_advisor import enrich
    if analysis_topics:
        result["analysis_topics"] = tuple(analysis_topics)
    result["scientific_report"] = enrich(result, production_report(result), history)
    return result

