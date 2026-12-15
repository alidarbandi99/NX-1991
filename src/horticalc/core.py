from __future__ import annotations

from dataclasses import dataclass, field
from math import isclose, isfinite
from pathlib import Path
from typing import Dict

from .chemistry import (
    ALLOWED_TARGET_KEYS,
    COMP_COLS,
)
from .data_io import (
    Fertilizer,
    load_fertilizers,
    load_molar_masses,
    load_recipe,
    load_water_profile_data,
)
from .material_quality import validate_assay_mass
from .nutrient_conversion import _form_to_element as _form_to_element
from .nutrient_conversion import _mm as _mm
from .nutrient_conversion import _n_element_to_molecule as _n_element_to_molecule
from .nutrient_conversion import _n_molecule_to_n_element as _n_molecule_to_n_element
from .nutrient_conversion import _oxide_to_element as _oxide_to_element
from .nutrient_conversion import _urea_element_to_molecule as _urea_element_to_molecule
from .nutrient_conversion import _urea_molecule_to_element as _urea_molecule_to_element
from .nutrient_conversion import augment_water_profile_with_elements as augment_water_profile_with_elements
from .nutrient_conversion import oxide_to_element_mg_l as oxide_to_element_mg_l
from .nutrient_diagnostics import water_data_state
from .nutrition_water import _normalize_mg_l as _normalize_mg_l
from .nutrition_water import apply_osmosis_mix as apply_osmosis_mix
from .nutrition_water import mix_water_profiles
from .nutrition_water import normalize_water_profile as normalize_water_profile
from .paths import resolve_water_profile_name, resolve_water_profile_path
from .sluijsmann import compute_sluijsmann
from .solution_inventory import _compute_ion_balance as _compute_ion_balance
from .solution_inventory import _compute_ions as _compute_ions
from .solution_inventory import _compute_nitrogen
from .solution_inventory import _compute_oxides_and_elements
from .solution_inventory import _compute_solution_state
from .validation import non_negative_float, positive_float, unique_strings
from .water_evidence import WaterValue, evidence_status, validate_water_values


@dataclass
class CalcResult:
    liters: float
    forms_mg_l: Dict[str, float]
    water_forms_mg_l: Dict[str, float]
    fertilizer_forms_mg_l: Dict[str, float]
    elements_mg_l: Dict[str, float]
    oxides_mg_l: Dict[str, float]
    ions_mmol_l: Dict[str, float]
    ions_meq_l: Dict[str, float]
    ion_balance: Dict[str, float | str]
    fertilizer_elements_mg_l: Dict[str, float]
    fertilizer_oxides_mg_l: Dict[str, float]
    fertilizer_ions_mmol_l: Dict[str, float]
    fertilizer_ions_meq_l: Dict[str, float]
    fertilizer_ion_balance: Dict[str, float | str]
    ec_fertilizer: Dict[str, object]
    water_elements_mg_l: Dict[str, float]
    water_oxides_mg_l: Dict[str, float]
    water_ions_mmol_l: Dict[str, float]
    water_ions_meq_l: Dict[str, float]
    water_ion_balance: Dict[str, float | str]
    ec_water: Dict[str, object]
    sluijsmann: Dict[str, float | str | Dict[str, float]]
    osmosis_percent: float
    water_input_mg_l: Dict[str, WaterValue] = field(default_factory=dict)
    ro_water_input_mg_l: Dict[str, WaterValue] | None = None
    solution_chemistry: dict | None = None
    used_materials: Dict[str, Fertilizer] = field(default_factory=dict)
    material_forms_mg_l: Dict[str, Dict[str, float]] = field(default_factory=dict)
    contribution_molar_masses: Dict[str, float] = field(default_factory=dict)
    contribution_urea_as_nh4: bool = False
    material_doses: dict[str, float] = field(default_factory=dict)
    inventory_uncertainty: dict | None = None
    ph_adjuster_names: set[str] = field(default_factory=set)

    def fertilizer_contributions(self) -> dict[str, dict[str, float]]:
        """Reconstruct emitted doses from assays independently of accumulated forms."""
        result = {}
        for name, dose in self.material_doses.items():
            material = self.used_materials[name]
            mass_g = dose * float(material.weight_factor or 1.0)
            forms = {
                key: mass_g * float(fraction) * 1000 / self.liters
                for key, fraction in material.comp.items()
                if key in COMP_COLS
            }
            elements, _, _ = _compute_nitrogen(self.contribution_molar_masses, forms, {}, self.contribution_urea_as_nh4)
            _compute_oxides_and_elements(self.contribution_molar_masses, forms, {}, elements)
            result[name] = {element: value for element, value in elements.items() if value}
        return result

    def contribution_balance(self, achieved: dict[str, float] | None = None) -> dict:
        """Account for each source separately, retaining unknown water measurements."""
        mm = self.contribution_molar_masses
        ro_fraction = self.osmosis_percent / 100.0
        well = self.water_input_mg_l
        ro = self.ro_water_input_mg_l
        water_sources = {}
        for name, fraction, analysis, percent in (
            ("well", 1.0 - ro_fraction, well, 0.0),
            ("ro", ro_fraction, ro, 100.0),
        ):
            forms = mix_water_profiles(mm, well, percent, ro)
            elements, _, _ = _compute_nitrogen(mm, {}, forms, self.contribution_urea_as_nh4)
            _compute_oxides_and_elements(mm, {}, forms, elements)
            keys = ALLOWED_TARGET_KEYS | set(elements) | set(self.water_elements_mg_l)
            known = {key: elements.get(key, 0.0) * fraction for key in sorted(keys)}
            states = {
                key: "not_used"
                if fraction == 0
                else "assumed_zero_ro"
                if analysis is None
                else water_data_state(key, analysis, 0.0)
                for key in sorted(keys)
            }
            water_sources[name] = {
                "volume_fraction": fraction,
                "input_evidence": {
                    key: {"value": value, "status": evidence_status(value)} for key, value in (analysis or {}).items()
                },
                "known_contribution_mg": {key: value * self.liters for key, value in known.items()},
                "data_status": states,
                "known_contribution_mg_per_l": known,
                "verified_contribution_mg_per_l": {
                    key: value if states[key] in {"reported", "assumed_zero_ro", "not_used"} else None
                    for key, value in known.items()
                },
            }

        products = self.fertilizer_contributions()
        material_sources = {
            name: {
                "role": "ph_adjuster" if name in self.ph_adjuster_names else "fertilizer",
                "dose": self.material_doses[name],
                "dose_unit": "mL" if self.used_materials[name].liquid else "g",
                "product_mass_g": self.material_doses[name] * float(self.used_materials[name].weight_factor or 1.0),
                "contribution_mg_per_l": amounts,
                "contribution_mg": {key: value * self.liters for key, value in amounts.items()},
            }
            for name, amounts in products.items()
        }
        final = self.elements_mg_l if achieved is None else achieved
        keys = sorted(
            ALLOWED_TARGET_KEYS | set(final) | set(self.water_elements_mg_l) | set(self.fertilizer_elements_mg_l)
        )
        rows = {}
        for key in keys:
            water = sum(source["known_contribution_mg_per_l"].get(key, 0.0) for source in water_sources.values())
            fertilizer = sum(
                product.get(key, 0.0) for name, product in products.items() if name not in self.ph_adjuster_names
            )
            adjuster = sum(
                product.get(key, 0.0) for name, product in products.items() if name in self.ph_adjuster_names
            )
            product_total = fertilizer + adjuster
            expected = final.get(key, 0.0)
            residual = water + product_total - expected
            state = water_data_state(key, well, self.osmosis_percent, ro)
            rows[key] = {
                "water_residual_mg_per_l": water - self.water_elements_mg_l.get(key, 0.0),
                "fertilizer_residual_mg_per_l": product_total - self.fertilizer_elements_mg_l.get(key, 0.0),
                "water_contribution_mg_per_l": water,
                "fertilizer_contribution_mg_per_l": fertilizer,
                "ph_adjuster_contribution_mg_per_l": adjuster,
                "known_sum_mg": (water + product_total) * self.liters,
                "final_residual_mg_per_l": residual,
                "known_sum_mg_per_l": water + product_total,
                "verified_sum_mg_per_l": water + product_total if state in {"reported", "assumed_zero_ro"} else None,
                "balanced": (
                    isclose(water, self.water_elements_mg_l.get(key, 0.0), rel_tol=1e-9, abs_tol=1e-9)
                    and isclose(product_total, self.fertilizer_elements_mg_l.get(key, 0.0), rel_tol=1e-9, abs_tol=1e-9)
                    and isclose(water + product_total, expected, rel_tol=1e-9, abs_tol=1e-9)
                ),
            }
        return {
            "basis": "analytical_inventory_mg_per_l_before_reactions",
            "water_sources": water_sources,
            "material_sources": material_sources,
            "ph_adjustment_status": (
                "declared_dose_inventory_only" if self.ph_adjuster_names else "no_adjuster_designated"
            ),
            "elements": rows,
            "balanced": all(row["balanced"] for row in rows.values()),
        }

    def water_blend_report(self) -> dict:
        def known(key: str) -> bool:
            state = water_data_state(key, self.water_input_mg_l, self.osmosis_percent, self.ro_water_input_mg_l)
            return state in {"reported", "assumed_zero_ro"}

        ions = self.water_ions_meq_l
        hardness = ions.get("Ca+2", 0.0) + ions.get("Mg+2", 0.0) if known("Ca") and known("Mg") else None
        carbonate_alkalinity = None
        active = [] if self.osmosis_percent == 100.0 else [self.water_input_mg_l]
        if self.osmosis_percent > 0.0 and self.ro_water_input_mg_l is not None:
            active.append(self.ro_water_input_mg_l)
        proxy_used = any(any(isinstance(source.get(key), float) for key in ("KH", "CaCO3")) for source in active)
        if all(
            any(isinstance(source.get(key), float) for key in ("KH", "CaCO3"))
            or all(isinstance(source.get(key), float) for key in ("HCO3", "CO3"))
            for source in active
        ):
            carbonate_alkalinity = -ions.get("HCO3-", 0.0) - ions.get("CO3^2-", 0.0)
        return {
            "ro_percent": self.osmosis_percent,
            "well_percent": 100.0 - self.osmosis_percent,
            "ro_basis": "pure_water_assumption" if self.ro_water_input_mg_l is None else "measured_analysis",
            "ro_evidence": self.ro_water_input_mg_l,
            "hardness_meq_per_l": hardness,
            "carbonate_alkalinity_meq_per_l": carbonate_alkalinity,
            "alkalinity_basis": (
                "insufficient_evidence"
                if carbonate_alkalinity is None
                else "titrated_alkalinity_as_bicarbonate_equivalent"
                if proxy_used
                else "measured_carbonate_and_bicarbonate"
            ),
            "sar": ions.get("Na+", 0.0) / (hardness / 2) ** 0.5 if hardness and known("Na") else None,
            "rsc_meq_per_l": (
                carbonate_alkalinity - hardness if carbonate_alkalinity is not None and hardness is not None else None
            ),
        }

    def to_dict(self) -> dict:
        from .ec import compute_ec
        from .metrics import format_npks

        statuses = {
            key: water_data_state(key, self.water_input_mg_l, self.osmosis_percent, self.ro_water_input_mg_l)
            for key in sorted(ALLOWED_TARGET_KEYS)
        }
        return {
            "liters": self.liters,
            "water_evidence": {
                key: {"value": value, "status": evidence_status(value)} for key, value in self.water_input_mg_l.items()
            },
            "water_blend": self.water_blend_report(),
            "solution_chemistry": self.solution_chemistry,
            "water_calculation_provisional": any(
                state not in {"reported", "assumed_zero_ro"} for state in statuses.values()
            ),
            "elements_mg_per_l": self.elements_mg_l,
            "oxides_mg_per_l": self.oxides_mg_l,
            "ions_mmol_per_l": self.ions_mmol_l,
            "ions_meq_per_l": self.ions_meq_l,
            "ion_balance": self.ion_balance,
            "fertilizer_elements_mg_per_l": self.fertilizer_elements_mg_l,
            "fertilizer_contributions_mg_per_l": self.fertilizer_contributions(),
            "contribution_balance": self.contribution_balance(),
            "inventory_uncertainty": self.inventory_uncertainty,
            "fertilizer_oxides_mg_per_l": self.fertilizer_oxides_mg_l,
            "fertilizer_ions_mmol_per_l": self.fertilizer_ions_mmol_l,
            "fertilizer_ions_meq_per_l": self.fertilizer_ions_meq_l,
            "fertilizer_ion_balance": self.fertilizer_ion_balance,
            "ec_fertilizer": self.ec_fertilizer,
            "water_elements_mg_per_l": self.water_elements_mg_l,
            "water_data_status": statuses,
            "water_elements_verified_mg_per_l": {
                key: self.water_elements_mg_l.get(key, 0.0) if state in {"reported", "assumed_zero_ro"} else None
                for key, state in statuses.items()
            },
            "final_elements_verified_mg_per_l": {
                key: self.elements_mg_l.get(key, 0.0) if state in {"reported", "assumed_zero_ro"} else None
                for key, state in statuses.items()
            },
            "water_oxides_mg_per_l": self.water_oxides_mg_l,
            "water_ions_mmol_per_l": self.water_ions_mmol_l,
            "water_ions_meq_per_l": self.water_ions_meq_l,
            "water_ion_balance": self.water_ion_balance,
            "ec": compute_ec(self.ions_mmol_l),
            "ec_water": self.ec_water,
            "npk_metrics": format_npks(self),
            "sluijsmann": self.sluijsmann,
            "osmosis_percent": self.osmosis_percent,
        }


def compute_solution(
    recipe: dict,
    fertilizers: Dict[str, Fertilizer],
    molar_masses: Dict[str, float],
    water_mg_l: Dict[str, WaterValue] | None = None,
    osmosis_percent: float = 0.0,
    *,
    ro_water_mg_l: Dict[str, WaterValue] | None = None,
) -> CalcResult:
    from .ec import compute_ec

    mm = molar_masses
    water_input_mg_l = validate_water_values({} if water_mg_l is None else water_mg_l)
    # Validate the original measurements before dilution, including at 100% RO.
    ro_input = validate_water_values(ro_water_mg_l) if ro_water_mg_l is not None else None
    water_forms = mix_water_profiles(mm, water_input_mg_l, osmosis_percent, ro_input)

    liters_value = recipe.get("liters", 10.0)
    if liters_value is None:
        liters_value = 10.0
    liters = positive_float(liters_value, "liters")
    urea_as_nh4 = bool(recipe.get("urea_as_nh4", False))
    names = recipe.get("ph_adjuster_names", [])
    if not isinstance(names, list) or not all(isinstance(name, str) for name in names):
        raise ValueError("ph_adjuster_names must be a list of product names")
    ph_adjuster_names = set(unique_strings(names, "ph_adjuster_names"))
    if ph_adjuster_names - fertilizers.keys():
        raise ValueError("ph_adjuster_names must identify known products")

    # 1) Contributions from fertilizers -> mg/L in their declared forms
    forms_mg_l: Dict[str, float] = dict.fromkeys(COMP_COLS, 0.0)
    used_materials = {}
    material_forms_mg_l: dict[str, dict[str, float]] = {}
    material_doses: dict[str, float] = {}
    for entry in recipe.get("fertilizers", []):
        name = str(entry.get("name") or "").strip()
        raw_grams = entry.get("grams", 0.0)
        grams = non_negative_float(raw_grams, f"grams for {name or '<unnamed>'}")
        if grams == 0.0:
            continue
        if name not in fertilizers:
            raise KeyError(f"Unknown fertilizer in recipe: '{name}'")

        fert = fertilizers[name]
        validate_assay_mass(fert.comp, mm)
        used_materials[name] = fert
        material_doses[name] = non_negative_float(material_doses.get(name, 0.0) + grams, f"total grams for {name}")
        eff_g = grams * positive_float(fert.weight_factor, f"weight_factor for {name}")
        product_forms = material_forms_mg_l.setdefault(name, {})
        for key, frac in fert.comp.items():
            if key not in forms_mg_l:
                continue
            concentration = eff_g * float(frac) * 1000.0 / liters
            total = forms_mg_l[key] + concentration
            if not isfinite(total):
                raise ValueError(f"concentration for {name} ({key}) must be finite")
            forms_mg_l[key] = total
            product_forms[key] = product_forms.get(key, 0.0) + concentration

    # 2) Add water baseline (water profile is in mg/L of its own forms)
    # Water NH4/NO3 are interpreted as molecules (NH4, NO3), NOT "N as ...".
    water_forms_mg_l = {k: water_forms.get(k, 0.0) for k in COMP_COLS}
    fertilizer_forms_mg_l = dict(forms_mg_l)
    total_forms_mg_l = {k: fertilizer_forms_mg_l.get(k, 0.0) + water_forms_mg_l.get(k, 0.0) for k in COMP_COLS}

    # 3) Compute element totals (mg/L), oxides, and ions
    elements, oxides, ions_mmol, ions_meq, ion_balance = _compute_solution_state(
        mm,
        forms_mg_l,
        water_forms,
        urea_as_nh4,
    )

    # 4) Compute the water-only and fertilizer-only states
    water_elements, water_oxides, water_ions_mmol, water_ions_meq, water_ion_balance = _compute_solution_state(
        mm,
        {},
        water_forms,
        urea_as_nh4,
    )
    ec_water = compute_ec(water_ions_mmol)
    fert_elements, fert_oxides, fert_ions_mmol, fert_ions_meq, fert_ion_balance = _compute_solution_state(
        mm,
        fertilizer_forms_mg_l,
        {},
        urea_as_nh4,
    )
    ec_fertilizer = compute_ec(fert_ions_mmol)

    sluijsmann = compute_sluijsmann(
        liters=liters,
        oxides_mg_l=oxides,
        elements_mg_l=elements,
        molar_masses=mm,
        config=recipe.get("sluijsmann"),
    )

    result = CalcResult(
        liters=liters,
        forms_mg_l=total_forms_mg_l,
        water_forms_mg_l=water_forms_mg_l,
        fertilizer_forms_mg_l=fertilizer_forms_mg_l,
        elements_mg_l=elements,
        oxides_mg_l=oxides,
        ions_mmol_l=ions_mmol,
        ions_meq_l=ions_meq,
        ion_balance=ion_balance,
        fertilizer_elements_mg_l=fert_elements,
        fertilizer_oxides_mg_l=fert_oxides,
        fertilizer_ions_mmol_l=fert_ions_mmol,
        fertilizer_ions_meq_l=fert_ions_meq,
        fertilizer_ion_balance=fert_ion_balance,
        ec_fertilizer=ec_fertilizer,
        water_elements_mg_l=water_elements,
        water_oxides_mg_l=water_oxides,
        water_ions_mmol_l=water_ions_mmol,
        water_ions_meq_l=water_ions_meq,
        water_ion_balance=water_ion_balance,
        ec_water=ec_water,
        sluijsmann=sluijsmann,
        osmosis_percent=float(osmosis_percent),
        water_input_mg_l=water_input_mg_l,
        ro_water_input_mg_l=ro_input,
        used_materials=used_materials,
        material_forms_mg_l=material_forms_mg_l,
        contribution_molar_masses=mm,
        contribution_urea_as_nh4=urea_as_nh4,
        material_doses=material_doses,
        ph_adjuster_names=ph_adjuster_names,
    )

    if recipe.get("inventory_uncertainty") is not None:
        from .inventory_uncertainty import inventory_bounds

        result.inventory_uncertainty = inventory_bounds(result, recipe["inventory_uncertainty"])

    if recipe.get("solution_chemistry") is not None:
        from .solution_chemistry import solution_chemistry_report

        result.solution_chemistry = solution_chemistry_report(result, mm, recipe["solution_chemistry"])
    return result


def saved_recipe_water(recipe: dict) -> dict | None:
    """Return frozen water analysis, if stored, rather than reopening a mutable reference."""
    if recipe.get("water_mg_l") is not None or recipe.get("ro_mg_per_l") is not None:
        return {
            "mg_per_l": recipe.get("water_mg_l") or {},
            "ro_mg_per_l": recipe.get("ro_mg_per_l"),
            "osmosis_percent": recipe.get("osmosis_percent") or 0,
        }
    attachment = recipe.get("stock_solution") or {}
    return attachment.get("source_water")


def resolve_recipe_water(
    recipe: dict,
    water_profile_data: dict | None = None,
    water_profile_path: Path | None = None,
    *,
    allow_recipe_path: bool = False,
) -> tuple[dict, bool]:
    """Resolve the same water precedence for calculation and optimization.

    Only the trusted local recipe runner accepts a file path in a recipe.
    Solver/API named profiles retain the contained resource lookup.
    The second return value indicates a frozen saved analysis.
    """
    if water_profile_data is not None:
        return water_profile_data, False
    if water_profile_path is not None:
        return load_water_profile_data(water_profile_path), False
    frozen = saved_recipe_water(recipe)
    if frozen is not None:
        return frozen, True
    value = recipe.get("water_profile")
    if isinstance(value, dict):
        return value, False
    name = str(value or "default")
    resolver = resolve_water_profile_path if allow_recipe_path else resolve_water_profile_name
    return load_water_profile_data(resolver(name)), False


def run_recipe(recipe_path: Path, water_profile_path: Path | None = None) -> dict:
    recipe = load_recipe(recipe_path)
    ferts = load_fertilizers()
    mm = load_molar_masses()

    water_profile, frozen = resolve_recipe_water(recipe, water_profile_path=water_profile_path, allow_recipe_path=True)
    override = None if frozen else recipe.get("osmosis_percent")
    osmosis_percent = float(water_profile.get("osmosis_percent", 0.0) if override is None else override)
    water = water_profile.get("mg_per_l") or {}

    res = compute_solution(
        recipe, ferts, mm, water, osmosis_percent=osmosis_percent, ro_water_mg_l=water_profile.get("ro_mg_per_l")
    )
    return res.to_dict()


def solve_recipe(
    recipe_path: Path,
    water_profile_path: Path | None = None,
    solver_config_overrides: dict | None = None,
) -> dict:
    from .solver import solve_recipe as run_solver

    result = run_solver(
        recipe_path,
        water_profile_path=water_profile_path,
        solver_config_overrides=solver_config_overrides,
    )
    return result.to_dict()
