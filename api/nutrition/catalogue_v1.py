"""Owner of fertilizer catalogue HTTP routes and catalogue write serialization."""

from __future__ import annotations

import math
import threading
from typing import Any, Dict, List

from fastapi import APIRouter, HTTPException

from api.nutrition.payload_v1 import AcidCatalogueRequest
from api.nutrition.payload_v1 import FertilizerPayload
from horticalc.nutrition.chemistry import COMP_COLS, Fertilizer
from horticalc.nutrition.data_io import convert_catalogue_references, fertilizer_name_key
from horticalc.nutrition.material_quality import (
    audit_material,
    review_material_lot,
    chemical_catalogue_identity,
    fertilizer_catalogue_id,
    is_custom_catalogue_id,
    material_family,
    new_custom_catalogue_id,
    normalize_label_percent,
    validate_assay_mass,
    validate_catalogue_id,
    validate_identity_declaration,
    validate_label_metadata,
)


def create_catalogue_router(
    *, ensure_initialized, materials, molar_masses, persist_materials, replace_materials, solubility_evidence,
    validate_catalogue_namespace
):
    router = APIRouter()

    @router.post("/fertilizers/lot-review")
    def lot_review(record: dict) -> dict:
        ensure_initialized()
        matches = [m for m in materials().values() if fertilizer_catalogue_id(m) == record.get("catalogue_id")]
        if len(matches) != 1:
            raise HTTPException(status_code=422, detail="A unique catalogue ID is required")
        try:
            return review_material_lot(matches[0], molar_masses(), record)
        except (ValueError, OverflowError) as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.get("/fertilizers")
    def fertilizers() -> List[dict]:
        ensure_initialized()
        return [
            {
                "name": fert.name,
                "catalogue_id": fertilizer_catalogue_id(fert),
                "liquid": fert.liquid,
                "weight_factor": fert.weight_factor,
                "comp": fert.comp,
                "solver_max_dose_per_l": fert.solver_max_dose_per_l,
                "chemistry_identity": fert.chemistry_identity,
                "family_id": fert.family_id,
                "material_family": material_family(fert),
                "chemical_catalogue_identity": chemical_catalogue_identity(fert),
                "label_source": fert.label_source,
                "material_quality": audit_material(fert, molar_masses()),
                "solubility_evidence": solubility_evidence(fert, molar_masses()),
            }
            for fert in materials().values()
        ]


    @router.post("/fertilizers/browser-references")
    def browser_fertilizer_references(payload: dict[str, Any]) -> dict:
        """Convert editable browser snapshots without modifying server resources."""
        ensure_initialized()
        try:
            stable = convert_catalogue_references(payload, materials())
            restored = convert_catalogue_references(stable, materials(), restore=True)
        except (ValueError, KeyError, TypeError, AttributeError) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return {"stable": stable, "restored": restored}


    _catalogue_write_lock = threading.RLock()


    @router.post("/fertilizers/acid-products")
    def register_acid_products(payload: AcidCatalogueRequest) -> dict:
        """Explicitly confirmed nominal acid products use the existing user catalogue."""
        ensure_initialized()
        with _catalogue_write_lock:
            updated = dict(materials())
            names = []
            try:
                for declaration in payload.products:
                    name = declaration.matching_product(updated, molar_masses())
                    if name is None:
                        material = declaration.catalogue_material(molar_masses())
                        if any(fertilizer_name_key(key) == fertilizer_name_key(material.name) for key in updated):
                            raise ValueError("Declared acid name conflicts with an existing material; review the catalogue")
                        name = material.name
                        updated[name] = material
                    names.append(name)
                if updated != materials():
                    validate_catalogue_namespace(updated)
                    persist_materials(updated)
                    replace_materials(updated)
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc
            return {"names": names, "count": len(updated)}


    @router.put("/fertilizers")
    def put_fertilizers(payload: List[FertilizerPayload]) -> dict:
        with _catalogue_write_lock:
            return _replace_fertilizers(payload)


    def _replace_fertilizers(payload: List[FertilizerPayload]) -> dict:
        ensure_initialized()
        new_ferts: Dict[str, Fertilizer] = {}
        existing_by_id = {fertilizer_catalogue_id(material): material for material in materials().values()}
        modern_catalogue = not materials() or any(material.catalogue_id for material in materials().values())
        seen_names: set[str] = set()
        seen_ids: set[str] = set()
        for entry in payload:
            name = entry.name.strip()
            if not name:
                raise HTTPException(status_code=400, detail="Fertilizer name must not be empty")
            name_key = fertilizer_name_key(name)
            if name_key in seen_names:
                raise HTTPException(status_code=400, detail="Fertilizer names must be unique")
            seen_names.add(name_key)

            weight = entry.weight_factor if entry.weight_factor is not None else 1.0
            if not math.isfinite(weight) or weight <= 0:
                raise HTTPException(status_code=400, detail="Invalid weight value")

            comp: Dict[str, float] = {}
            if entry.comp:
                for key, value in entry.comp.items():
                    if not math.isfinite(value) or value < 0 or key not in COMP_COLS:
                        raise HTTPException(status_code=400, detail="Invalid nutrient value")
                    if value == 0 and entry.label_source is None:
                        continue
                    comp[key] = value

            existing = materials().get(name)
            identifier = entry.catalogue_id or (fertilizer_catalogue_id(existing) if existing else None)
            aliases = ()
            try:
                validate_catalogue_id(identifier)
                if is_custom_catalogue_id(identifier):
                    prior = existing_by_id.get(identifier)
                    if prior is None:
                        raise ValueError("Unknown custom fertilizer identifier")
                    aliases = tuple(sorted({*prior.catalogue_aliases, prior.name} - {name}))
                elif identifier is None and modern_catalogue:
                    identifier = new_custom_catalogue_id()

                if identifier is not None:
                    if identifier in seen_ids:
                        raise ValueError("Duplicate fertilizer identifier")
                    seen_ids.add(identifier)
                validate_identity_declaration(entry.chemistry_identity)
                validate_label_metadata(entry.family_id, entry.label_source)
                if entry.label_percent is not None:
                    if entry.comp or entry.chemistry_identity is not None:
                        raise ValueError("Label entry must not mix assay fractions or inherit chemical identity")
                    if not entry.family_id or not entry.label_source:
                        raise ValueError("Choose a material family and enter the label source")
                    if name_key in {fertilizer_name_key(existing) for existing in materials()}:
                        raise ValueError("Save the label assay under a new fertilizer name")
                    if entry.liquid and entry.weight_factor is None:
                        raise ValueError("Liquid label entry requires density in g/mL")
                    if not entry.liquid and weight != 1:
                        raise ValueError("Solid label mass percentages require a factor of 1")
                    comp = normalize_label_percent(entry.label_percent, molar_masses())
                validate_assay_mass(comp, molar_masses())
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc
            new_ferts[name] = Fertilizer(
                name=name,
                liquid=entry.liquid,
                weight_factor=weight,
                comp=comp,
                solver_max_dose_per_l=entry.solver_max_dose_per_l,
                chemistry_identity=entry.chemistry_identity,
                family_id=entry.family_id,
                label_source=entry.label_source,
                catalogue_id=identifier,
                catalogue_aliases=aliases,
            )
            family = material_family(new_ferts[name])
            if entry.label_source is not None and family and family["manual_only"]:
                new_ferts[name] = Fertilizer(
                    name,
                    entry.liquid,
                    weight,
                    comp,
                    0,
                    entry.chemistry_identity,
                    entry.family_id,
                    entry.label_source,
                    identifier,
                    aliases,
                )

        try:
            validate_catalogue_namespace(new_ferts)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        persist_materials(new_ferts)
        replace_materials(new_ferts)
        return {"count": len(new_ferts)}

    return router, fertilizers, browser_fertilizer_references, register_acid_products, put_fertilizers, _replace_fertilizers
