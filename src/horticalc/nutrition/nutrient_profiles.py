from __future__ import annotations

import math
from datetime import date
from collections.abc import Mapping
from ..snapshot_identity import snapshot_fingerprint
from .solution_equilibrium import DeliveryError
from typing import Any

from .validation import non_negative_float, percentage_float, positive_float, unique_strings
from .water_evidence import validate_water_values
from .chemistry import ALLOWED_TARGET_KEYS
from .inventory_uncertainty import validate_inventory_options
from .nutrient_diagnostics import normalize_nutrient_bounds
from .solution_chemistry import validate_solution_chemistry_schema
from .solver_config import validate_solver_config

NUTRIENT_SOLUTION_SETUP_FIELDS = frozenset(
    {
        "liters",
        "water_profile",
        "water_mg_l",
        "ro_mg_per_l",
        "osmosis_percent",
        "fertilizers_allowed",
        "fixed_grams",
        "ph_adjuster_names",
        "urea_as_nh4",
        "solver_config",
        "nutrient_bounds_mg_per_l",
        "inventory_uncertainty",
        "solution_chemistry",
        "fertilizer_prices_per_kg",
        "fertilizer_stock_kg",
        "stock_solution",
        "advisory_nutrient_bounds",
    }
)


def _field_location(location: str, field: str) -> str:
    return f"{location}: {field}" if location else field


def _non_negative_mapping(value: Any, *, location: str, allowed_keys: set[str] | None = None) -> dict[str, float]:
    if not isinstance(value, Mapping):
        raise ValueError(f"{location} must be a mapping")
    result: dict[str, float] = {}
    for raw_key, raw_value in value.items():
        key = str(raw_key).strip()
        if not key:
            raise ValueError(f"{location} must contain non-empty keys")
        if key in result:
            raise ValueError(f"{location} must not contain duplicate normalized keys: {key}")
        if allowed_keys is not None and key not in allowed_keys:
            raise ValueError(f"Invalid target key: {key}")
        result[key] = non_negative_float(raw_value, f"{location}.{key}")
    return result


def _fertilizer_names(value: Any, *, location: str) -> list[str]:
    if not isinstance(value, list):
        raise ValueError(f"{location} must be a list")
    names = [str(entry).strip() for entry in value]
    if any(not name for name in names):
        raise ValueError(f"{location} must contain non-empty names")
    return unique_strings(names, location)


def normalize_nutrient_solution_data(
    value: Mapping[str, Any],
    *,
    location: str = "",
    fallback_name: str | None = None,
) -> dict[str, Any]:
    if not isinstance(value, Mapping):
        raise ValueError(f"{location or 'Nutrient solution'} must be a mapping")

    raw_name = value.get("name") or fallback_name
    if not isinstance(raw_name, str) or not raw_name.strip():
        raise ValueError(f"{_field_location(location, 'name')} must be a non-empty string")
    raw_source = value.get("source")
    if raw_source is not None and not isinstance(raw_source, str):
        raise ValueError(f"{_field_location(location, 'source')} must be a string")

    targets_location = _field_location(location, "targets_mg_per_l")
    result: dict[str, Any] = {
        "name": raw_name.strip(),
        "source": raw_source or "",
        "targets_mg_per_l": _non_negative_mapping(
            value.get("targets_mg_per_l", {}),
            location=targets_location,
            allowed_keys=set(ALLOWED_TARGET_KEYS),
        ),
    }

    if "liters" in value:
        result["liters"] = positive_float(value["liters"], _field_location(location, "liters"))
    if "water_profile" in value:
        water_profile = value["water_profile"]
        if not isinstance(water_profile, str) or not water_profile.strip():
            raise ValueError(f"{_field_location(location, 'water_profile')} must be a non-empty string")
        result["water_profile"] = water_profile.strip()
    for field in ("water_mg_l", "ro_mg_per_l"):
        if field in value:
            result[field] = validate_water_values(value[field])
    if "ro_mg_per_l" in result and "water_mg_l" not in result:
        raise ValueError("A measured RO snapshot requires a well-water snapshot; use an empty mapping if unavailable")
    if "osmosis_percent" in value:
        result["osmosis_percent"] = percentage_float(
            value["osmosis_percent"],
            _field_location(location, "osmosis_percent"),
        )

    fertilizers_allowed: list[str] | None = None
    if "fertilizers_allowed" in value:
        fertilizers_allowed = _fertilizer_names(
            value["fertilizers_allowed"],
            location=_field_location(location, "fertilizers_allowed"),
        )
        result["fertilizers_allowed"] = fertilizers_allowed
    if "fertilizer_prices_per_kg" in value:
        field = "fertilizer_prices_per_kg"
        prices = _non_negative_mapping(value[field], location=_field_location(location, field))
        if fertilizers_allowed is None or set(prices) != set(fertilizers_allowed):
            raise ValueError("A price per kg is required for every allowed fertilizer")
        result[field] = prices
    if "fertilizer_stock_kg" in value:
        field = "fertilizer_stock_kg"
        result[field] = _non_negative_mapping(value[field], location=_field_location(location, field))
    if "fixed_grams" in value:
        fixed_grams = _non_negative_mapping(
            value["fixed_grams"],
            location=_field_location(location, "fixed_grams"),
        )
        outside_allowed = sorted(set(fixed_grams) - set(fertilizers_allowed or []))
        if outside_allowed:
            raise ValueError(
                f"{_field_location(location, 'fixed_grams')} not in fertilizers_allowed: {outside_allowed}"
            )
        result["fixed_grams"] = fixed_grams
    if "ph_adjuster_names" in value:
        adjusters = _fertilizer_names(
            value["ph_adjuster_names"], location=_field_location(location, "ph_adjuster_names")
        )
        if any(result.get("fixed_grams", {}).get(name, 0) <= 0 for name in adjusters):
            raise ValueError("ph_adjuster_names must identify positive fixed doses")
        result["ph_adjuster_names"] = adjusters
    if "urea_as_nh4" in value:
        if not isinstance(value["urea_as_nh4"], bool):
            raise ValueError(f"{_field_location(location, 'urea_as_nh4')} must be a boolean")
        result["urea_as_nh4"] = value["urea_as_nh4"]
    if "solver_config" in value:
        result["solver_config"] = validate_solver_config(value["solver_config"] or {})
    if "nutrient_bounds_mg_per_l" in value:
        result["nutrient_bounds_mg_per_l"] = normalize_nutrient_bounds(value["nutrient_bounds_mg_per_l"])
    if "advisory_nutrient_bounds" in value:
        advisory = value["advisory_nutrient_bounds"]
        if not isinstance(advisory, bool):
            raise ValueError(f"{_field_location(location, 'advisory_nutrient_bounds')} must be a boolean")
        result["advisory_nutrient_bounds"] = advisory
    if value.get("stock_solution") is not None:
        from .stock_models import migrate_stock_settings

        result["stock_solution"] = migrate_stock_settings(value["stock_solution"]).model_dump()
    if "solution_chemistry" in value:
        result["solution_chemistry"] = validate_solution_chemistry_schema(value["solution_chemistry"])
    if "inventory_uncertainty" in value:
        if "liters" not in result:
            raise ValueError("Inventory uncertainty requires the saved batch volume")
        result["inventory_uncertainty"] = validate_inventory_options(value["inventory_uncertainty"], result["liters"])
    return result


def nutrient_solution_has_setup(value: Mapping[str, Any]) -> bool:
    return any(field in value for field in NUTRIENT_SOLUTION_SETUP_FIELDS)


# Adapted from FlahaX sonneveld.py, Copyright 2026 Flaha, Rafat A. Al Khashan.
# Apache-2.0. Use the existing Nutrition masses and canonical snapshot identity.
# Charge magnitudes on the paper's analytical basis. P represents H2PO4.
CATIONS = {'N_NH4': 1, 'K': 1, 'Ca': 2, 'Mg': 2}
ANIONS = {'P': 1, 'N_NO3': 1, 'S': 2}
MACROS = CATIONS.keys() | ANIONS.keys()
NUTRIENTS = MACROS | {'Fe', 'Mn', 'Zn', 'B', 'Cu', 'Mo'}


def _profile(values, label, *, signed=False, keys=NUTRIENTS):
    if not isinstance(values, dict) or not values.keys() <= keys:
        raise DeliveryError('invalid_value', f'{label} must map supported nutrients to mmol/L')
    for name, amount in values.items():
        if type(amount) not in (int, float) or not math.isfinite(amount) or (not signed and amount < 0):
            raise DeliveryError('invalid_value', f'{label}.{name} has an invalid concentration')
    return dict(values)


def _charge(values, weights):
    return math.fsum(values[key] * valence for key, valence in weights.items())


def _rescale(values, weights, protected, target, stage):
    adjustable = {key: valence for key, valence in weights.items() if key != protected}
    remaining = target - values[protected]
    available = _charge(values, adjustable)
    if remaining < 0 or (available == 0 and remaining > 0):
        raise DeliveryError(
            'invalid_value', f'Column {stage} cannot balance {protected} with the requested charge'
        )
    factor = remaining / available if available else 0
    return {key: values[key] * factor for key in adjustable}


def _root_zone_feedback(sample, target_design, require_approval):
    required = {'sample_id', 'sampled_on', 'measured_mmol_l', 'guide_mmol_l'}
    if (
        not isinstance(sample, dict)
        or not required <= sample.keys()
        or sample.keys() - required - {'approval'}
        or not isinstance(sample['sample_id'], str)
        or not sample['sample_id'].strip()
    ):
        raise DeliveryError(
            'invalid_value', 'Supply a root-zone sample ID, date and nutrient profiles'
        )
    try:
        date.fromisoformat(sample['sampled_on'])
    except (ValueError, TypeError) as exc:
        raise DeliveryError('invalid_value', 'sampled_on must be an ISO calendar date') from exc
    measured = _profile(sample['measured_mmol_l'], 'measured_mmol_l')
    guides = _profile(sample['guide_mmol_l'], 'guide_mmol_l')
    paired = measured.keys() & guides.keys()
    if not paired:
        raise DeliveryError(
            'invalid_value', 'Supply at least one matching nutrient measurement and guide'
        )
    evidence = {
        'sample_id': sample['sample_id'],
        'sampled_on': sample['sampled_on'],
        'measured_mmol_l': measured,
        'guide_mmol_l': guides,
        'deviations_mmol_l': {key: measured[key] - guides[key] for key in sorted(paired)},
        'without_guide': sorted(measured.keys() - guides.keys()),
        'without_measurement': sorted(guides.keys() - measured.keys()),
    }
    fingerprint = snapshot_fingerprint({'sample': evidence, 'feed_design': target_design})
    evidence.update(design_sha256=fingerprint, status='awaiting_approval')
    if 'approval' not in sample:
        if require_approval:
            raise DeliveryError('invalid_value', 'Root-zone feedback requires grower approval')
        return evidence
    approval = sample['approval']
    fields = {'approved_by', 'reason', 'design_sha256'}
    if (
        not isinstance(approval, dict)
        or set(approval) != fields
        or any(not isinstance(approval[key], str) or not approval[key].strip() for key in fields)
    ):
        raise DeliveryError(
            'invalid_value', 'Approval must include a grower name, reason and design hash'
        )
    if approval['design_sha256'] != fingerprint:
        raise DeliveryError('invalid_value', 'Approval does not match this sample and feed design')
    return dict(evidence, status='approved', approval=dict(approval))


def design_sonneveld_targets(design, masses, *, require_approval=False):
    """Return A–D in mmol/L and the full-precision finished-feed targets
    in elemental mg/L.

    Corrections are signed increments in mmol/L. Optional minimum_mmol_l
    values are enforced against D. The EC input sets the paper's
    empirical charge budget. Root-zone feedback is optional. Batch
    callers require its preview-bound approval.
    """
    required = {'baseline_mmol_l', 'adjustments_mmol_l', 'irrigation_ec_ds_m'}
    if (
        not isinstance(design, dict)
        or not required <= design.keys()
        or design.keys() - required - {'minimum_mmol_l', 'root_zone_feedback'}
    ):
        raise DeliveryError('invalid_value', 'Supply the Sonneveld baseline, corrections and EC')
    a = _profile(design['baseline_mmol_l'], 'baseline_mmol_l')
    if not MACROS <= a.keys():
        raise DeliveryError(
            'invalid_value', 'The baseline must declare all seven macronutrient ions'
        )
    b = _profile(design['adjustments_mmol_l'], 'adjustments_mmol_l', signed=True, keys=a.keys())
    minimum = _profile(design.get('minimum_mmol_l', {}), 'minimum_mmol_l', keys=a.keys())
    ec = design['irrigation_ec_ds_m']
    if type(ec) not in (int, float) or not math.isfinite(ec) or ec <= 0:
        raise DeliveryError('invalid_value', 'The irrigation EC must be finite and positive')

    a_cations, a_anions = _charge(a, CATIONS), _charge(a, ANIONS)
    if not math.isclose(a_cations, a_anions, rel_tol=0, abs_tol=1e-9):
        raise DeliveryError(
            'invalid_value', 'Column A requires equal positive and negative charge'
        )
    provisional = {key: amount + b.get(key, 0) for key, amount in a.items()}
    if any(value < 0 for value in provisional.values()):
        raise DeliveryError(
            'invalid_value', 'A requested correction gives a negative concentration'
        )

    c = provisional | _rescale(provisional, CATIONS, 'N_NH4', a_cations, 'C')
    c.update(_rescale(provisional, ANIONS, 'P', a_anions, 'C'))
    charge_target = 10 * ec
    d = c | _rescale(c, CATIONS, 'N_NH4', charge_target, 'D')
    d.update(_rescale(c, ANIONS, 'P', charge_target, 'D'))
    misses = sorted(key for key, value in minimum.items() if d[key] < value)
    if misses:
        raise DeliveryError(
            'invalid_value', 'Column D falls below the declared minimum for ' + ', '.join(misses)
        )
    result = {
        'columns_mmol_l': {'A': a, 'B': b, 'C': c, 'D': d},
        'charge_mmol_l': {
            name: {'cations': _charge(values, CATIONS), 'anions': _charge(values, ANIONS)}
            for name, values in (('A', a), ('C', c), ('D', d))
        },
        'minimum_mmol_l': minimum,
        'irrigation_ec_ds_m': ec,
        'targets_mg_l': {
            key: amount * masses['N' if key in ('N_NO3', 'N_NH4') else key]
            for key, amount in d.items()
        },
    }
    if any(not math.isfinite(value) for value in result['targets_mg_l'].values()):
        raise ValueError("Non-finite Sonneveld target")
    if 'root_zone_feedback' in design:
        result['root_zone_feedback'] = _root_zone_feedback(
            design['root_zone_feedback'], result, require_approval
        )
    return result
