"""Reference physical climate equations; not an automatic climate-to-nutrition policy."""
from math import exp,isfinite,log

def _svp(t):
    if not isfinite(t) or not -40<=t<=70:raise ValueError("Temperature outside bounded domain")
    return .6108*exp(17.27*t/(t+237.3))

def _air_vapor_pressures(air_c, rh_percent):
    """Saturation and actual vapour pressure from the single FAO-56 equation."""
    if isinstance(rh_percent, bool) or not isfinite(rh_percent) or not 0 <= rh_percent <= 100:
        raise ValueError("RH must be in [0,100]")
    saturation = _svp(air_c)
    return saturation, saturation * rh_percent / 100


def actual_vapor_pressure_kpa(air_c, rh_percent):
    """Shared physical primitive; callers retain their validated measurement domains."""
    return _air_vapor_pressures(air_c, rh_percent)[1]


def _inverse_svp(pressure_kpa):
    """Inverse of the FAO-56 saturation relation for positive pressure."""
    z = log(pressure_kpa / 0.6108)
    return 237.3 * z / (17.27 - z)


def vapor_pressure_deficits(air_c, rh_percent, leaf_c=None):
    """Return actual pressure, air VPD and optional measured leaf VPD."""
    saturation, actual = _air_vapor_pressures(air_c, rh_percent)
    return actual, saturation - actual, None if leaf_c is None else _svp(leaf_c) - actual



WATER_DRY_MASS_RATIO = .621945


def _humidity_ratio_from_pressure(actual, pressure):
    if isinstance(pressure, bool) or not isfinite(pressure) or pressure <= actual:
        raise ValueError("Atmospheric pressure must exceed actual vapour pressure")
    return WATER_DRY_MASS_RATIO * actual / (pressure - actual)


def humidity_ratio(t, rh, p):
    """Water mass per unit dry-air mass at supplied total pressure."""
    return _humidity_ratio_from_pressure(actual_vapor_pressure_kpa(t, rh), p)


def moisture_state(air_c, rh_percent, leaf_c=None, *, atmospheric_pressure_kpa=None):
    """FAO-56 vapour pressure and ASHRAE perfect-gas moisture relationships.

    No assumed sea-level pressure: humidity ratio is unknown without supplied pressure.
    Absolute humidity is water vapour mass per volume of moist air (g/m³).
    """
    actual, air_vpd, leaf_vpd = vapor_pressure_deficits(air_c, rh_percent, leaf_c)
    ratio = None
    if atmospheric_pressure_kpa is not None:
        ratio = _humidity_ratio_from_pressure(actual, atmospheric_pressure_kpa)
    return {"saturation_vapor_pressure_kpa": actual + air_vpd,
            "actual_vapor_pressure_kpa": actual, "air_vpd_kpa": air_vpd,
            "leaf_vpd_kpa": leaf_vpd,
            "absolute_humidity_g_m3": actual * 1e6 / (461.5 * (air_c + 273.15)),
            "humidity_ratio_kg_kg_dry_air": ratio,
            "atmospheric_pressure_kpa": atmospheric_pressure_kpa,
            "moisture_reference": "FAO-56; ASHRAE Handbook Fundamentals, Psychrometrics (SI), perfect-gas approximation"}

def vpd(air_c:float,rh_percent:float,leaf_c:float|None=None):
    if not isfinite(rh_percent) or not 0<=rh_percent<=100:raise ValueError("RH must be in [0,100]")
    _, air_vpd, leaf_vpd = vapor_pressure_deficits(air_c, rh_percent, leaf_c)
    return {"vpd_kpa":air_vpd if leaf_vpd is None else leaf_vpd,"leaf_temperature_measured":leaf_c is not None,
            "source":"FAO-56 physical saturation vapor pressure approximation","field_use_approved":False}

def dli(ppfd_umol_m2_s:float,light_hours:float):
    if not isfinite(ppfd_umol_m2_s) or ppfd_umol_m2_s<0 or not isfinite(light_hours) or not 0<=light_hours<=24:raise ValueError("Invalid PPFD/hours")
    return ppfd_umol_m2_s*light_hours*3600/1e6

def fao56_et0(*,temperature_c:float, net_radiation_mj_m2_day:float,soil_heat_mj_m2_day:float,
              wind_2m_m_s:float,vpd_kpa:float,svp_slope_kpa_c:float,psychrometric_kpa_c:float):
    values=(temperature_c,net_radiation_mj_m2_day,soil_heat_mj_m2_day,wind_2m_m_s,vpd_kpa,svp_slope_kpa_c,psychrometric_kpa_c)
    if any(not isfinite(x) for x in values) or wind_2m_m_s<0 or vpd_kpa<0 or svp_slope_kpa_c<=0 or psychrometric_kpa_c<=0 or temperature_c<=-273:
        raise ValueError("Invalid FAO56 inputs")
    delta=svp_slope_kpa_c;gamma=psychrometric_kpa_c
    num=.408*delta*(net_radiation_mj_m2_day-soil_heat_mj_m2_day)+gamma*(900/(temperature_c+273))*wind_2m_m_s*vpd_kpa
    den=delta+gamma*(1+.34*wind_2m_m_s)
    return {"et0_mm_day":max(num/den,0),"method":"FAO-56 reference grass ET0 (daily)",
            "warning":"ET0 is not crop ETc; greenhouse wind and surface calibration are separate", "field_use_approved":False}
