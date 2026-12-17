"""Versioned, explicit fertilizer-key migration; no runtime alias lookup."""

import csv
import json
from copy import deepcopy
from dataclasses import replace
from pathlib import Path
from shutil import copytree
from tempfile import TemporaryDirectory

import yaml

from ..snapshot_identity import material_fingerprint
from .chemistry import Fertilizer
from .data_io import _migrate_fingerprints as _migrate_fingerprints
from .data_io import (
    _migrate_names,
    _rekey,
    _validate_mapping,
    load_fertilizers,
    migrate_recipe_references,
    safe_load_yaml,
    save_fertilizers,
)
from .data_io import convert_catalogue_references as convert_catalogue_references
from .material_quality import assay_fingerprint

MIGRATION_VERSION = 1


def migrate_catalogue(bank, mapping):
    """Return a new catalogue, preserving exact assays and every distinct row."""
    _validate_mapping(mapping)
    result: dict[str, Fertilizer] = {}
    for key, material in bank.items():
        if key != material.name:
            raise ValueError("Catalogue key and material identifier differ")
        new_key = mapping.get(key, key)
        if new_key in result:
            raise ValueError(f"Fertilizer identifier collision: {new_key}")
        result[new_key] = replace(deepcopy(material), name=new_key)
    return result


def migrate_reference_records(references, mapping, before, after):
    """Rekey reference records and transfer only exact, previously matching hashes."""
    _validate_mapping(mapping)
    migrated = _rekey(references, mapping)
    for name, record in references.items():
        if name not in mapping or name not in before:
            continue
        new_name = mapping[name]
        old_material = before[name]
        new_material = after[new_name]
        old_assay = assay_fingerprint(old_material)
        old_full = material_fingerprint(old_material)
        old_hash = record.get("material_fingerprint")
        if old_hash == old_assay:
            migrated[new_name]["material_fingerprint"] = assay_fingerprint(new_material)
        elif old_hash == old_full:
            migrated[new_name]["material_fingerprint"] = material_fingerprint(new_material)
    return migrated


def migrate_identity_records(data, mapping, before, after):
    """Prepare a new evidence catalogue; producer names remain source provenance."""
    _validate_mapping(mapping)
    result = deepcopy(data)
    for key in (
        "material_family_templates",
        "reviewed_catalogue_links",
        "theoretical_assay_references",
        "commercial_assay_reconciliations",
    ):
        result[key] = _rekey(data[key], mapping)
    for name, link in data["reviewed_catalogue_links"].items():
        if name in mapping and name in before and link["assay_fingerprint"] == assay_fingerprint(before[name]):
            result["reviewed_catalogue_links"][mapping[name]]["assay_fingerprint"] = assay_fingerprint(
                after[mapping[name]]
            )
    for family in result["material_families"].values():
        template = family.get("base_template")
        if template in mapping:
            family["base_template"] = mapping[template]
    for document in result["commercial_product_documents"]:
        document["catalogue_id"] = mapping.get(document["product_name"])
    result["chemical_catalogue_ids"] = {identifier: identifier for identifier in mapping.values()}
    return result


def _migrate_factory_csv(source: Path, destination: Path, mapping) -> None:
    """Preserve every raw cell, including non-computational provenance columns."""
    with source.open(encoding="utf-8", newline="") as stream:
        reader = csv.reader(stream)
        header = next(reader)
        name_columns = [index for index, field in enumerate(header) if field in ("Düngername", "Duengername")]
        if len(name_columns) != 1:
            raise ValueError("Factory CSV must contain exactly one fertilizer name column")
        name_column = name_columns[0]
        rows = list(reader)
    if any(len(row) != len(header) for row in rows):
        raise ValueError("Factory CSV contains an inconsistent row width")
    old_names = [row[name_column] for row in rows]
    if len(old_names) != len(mapping) or set(old_names) != set(mapping):
        raise ValueError("Raw factory rows do not match the migration mapping")
    for row in rows:
        row[name_column] = mapping[row[name_column]]
    with destination.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(header)
        writer.writerows(rows)


def prepare_factory_migration(source_root: Path, destination: Path) -> dict:
    """Create a validated file-level migration candidate without modifying the source.

    This is an explicit preparation step, not an installed-data fallback. The
    caller must activate the candidate only with the matching application code.
    """
    source_root = source_root.resolve()
    destination = destination.resolve()
    if destination.exists():
        raise FileExistsError(destination)
    if destination.is_relative_to(source_root):
        raise ValueError("Migration destination must be outside the source tree")
    identity_path = Path("src/horticalc/nutrition/material_identities.json")
    reference_path = Path("src/horticalc/nutrition/stock_solubility_reference.json")

    def read_json(relative):
        return json.loads((source_root / relative).read_text(encoding="utf-8"))

    data = read_json(identity_path)
    mapping = data["chemical_catalogue_ids"]
    before = load_fertilizers(source_root / "data/nutrition/fertilizers.csv")
    if set(mapping) != set(before):
        raise ValueError("Factory mapping must cover every active material exactly once")
    after = migrate_catalogue(before, mapping)
    references = read_json(reference_path)
    if set(references) != set(before):
        raise ValueError("Factory reference coverage differs from the active catalogue")
    identities = migrate_identity_records(data, mapping, before, after)
    solubility = migrate_reference_records(references, mapping, before, after)
    destination.parent.mkdir(parents=True, exist_ok=True)

    def write_json(path, value):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    with TemporaryDirectory(prefix="fertilizer-migration-", dir=destination.parent) as temp:
        staging = Path(temp) / "candidate"
        copytree(source_root / "data", staging / "data")
        copytree(source_root / "recipes", staging / "recipes")
        _migrate_factory_csv(
            source_root / "data/nutrition/fertilizers.csv", staging / "data/nutrition/fertilizers.csv", mapping
        )
        if load_fertilizers(staging / "data/nutrition/fertilizers.csv") != after:
            raise ValueError("Migrated CSV did not round-trip exactly")
        write_json(staging / identity_path, identities)
        write_json(staging / reference_path, solubility)
        manifest_path = staging / "data/nutrition/greenhouse_catalogue_manifest.json"
        # Legacy catalogue snapshots may include this optional manifest. The
        # production bank and reference coverage above are authoritative.
        if manifest_path.is_file():
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            manifest["fertilizers"] = _migrate_names(manifest["fertilizers"], mapping)
            write_json(manifest_path, manifest)
        recipes = sorted((staging / "recipes").glob("*.yml"))
        profiles = sorted((staging / "data/nutrient_solutions").glob("*.yml"))
        changed = []
        for path in [*recipes, *profiles]:
            original = safe_load_yaml(path.read_text(encoding="utf-8"))
            migrated = migrate_recipe_references(original, mapping, before, after)
            if migrated != original:
                path.write_text(yaml.safe_dump(migrated, allow_unicode=True, sort_keys=False), encoding="utf-8")
                if safe_load_yaml(path.read_text(encoding="utf-8")) != migrated:
                    raise ValueError(f"Migrated YAML did not round-trip: {path.name}")
                changed.append(path.relative_to(staging).as_posix())
        report = {
            "migration_version": MIGRATION_VERSION,
            "factory_records": len(after),
            "reference_records": len(solubility),
            "recipes": len(recipes),
            "nutrient_profiles": len(profiles),
            "changed_yaml_files": changed,
            "legacy_to_id": mapping,
            "activated": False,
        }
        write_json(staging / "fertilizer_migration_manifest.json", report)
        if destination.exists():
            raise FileExistsError(destination)
        staging.rename(destination)
    return report


def prepare_user_migration(user_root: Path, destination: Path, factory_before, mapping) -> dict:
    """Prepare a separate user workspace; signed history and originals stay intact.

    Existing edited factory rows retain their assays. Unmapped user records
    retain their identifiers until explicitly assigned a new stable identity.
    """
    _validate_mapping(mapping)
    user_root = user_root.resolve()
    destination = destination.resolve()
    if not user_root.is_dir():
        raise FileNotFoundError(user_root)
    if destination.exists():
        raise FileExistsError(destination)
    if destination.is_relative_to(user_root):
        raise ValueError("Migration destination must be outside the user tree")
    # The existing legacy-file importer needs to reconcile retired factory rows
    # before identifiers change. Do not silently import or discard such rows.
    if (user_root / "fertilizers.csv").exists():
        raise ValueError("Reconcile legacy full fertilizer catalogue before key migration")
    overrides_path = user_root / "fertilizers_overrides.csv"
    overrides = load_fertilizers(overrides_path) if overrides_path.exists() else {}
    before = {**factory_before, **overrides}
    after = migrate_catalogue(before, mapping)
    migrated_overrides = migrate_catalogue(overrides, mapping)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix="user-fertilizer-migration-", dir=destination.parent) as temp:
        staging = Path(temp) / "candidate"
        copytree(user_root, staging)
        if overrides_path.exists():
            target = staging / overrides_path.name
            save_fertilizers(migrated_overrides, target)
            if load_fertilizers(target) != migrated_overrides:
                raise ValueError("User override migration did not round-trip")
        disabled_path = staging / "fertilizers_disabled.txt"
        if disabled_path.exists():
            disabled = disabled_path.read_text(encoding="utf-8").splitlines()
            names = [name.strip() for name in disabled if name.strip() and not name.lstrip().startswith("#")]
            _migrate_names(names, mapping)
            lines = [
                mapping.get(line.strip(), line) if line.strip() and not line.lstrip().startswith("#") else line
                for line in disabled
            ]
            disabled_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
        changed = []
        for folder in ("recipes", "nutrient_solutions"):
            for path in sorted((staging / folder).glob("*.yml")):
                original = safe_load_yaml(path.read_text(encoding="utf-8"))
                migrated = migrate_recipe_references(original, mapping, before, after)
                if migrated != original:
                    path.write_text(yaml.safe_dump(migrated, allow_unicode=True, sort_keys=False), encoding="utf-8")
                    if safe_load_yaml(path.read_text(encoding="utf-8")) != migrated:
                        raise ValueError(f"User YAML migration did not round-trip: {path.name}")
                    changed.append(path.relative_to(staging).as_posix())
        # Never change an accepted calculation's stored version or hash.
        history = user_root / "solver_history.jsonl"
        if history.exists() and history.read_bytes() != (staging / history.name).read_bytes():
            raise ValueError("Signed history changed during migration")
        if destination.exists():
            raise FileExistsError(destination)
        staging.rename(destination)
    return {
        "migration_version": MIGRATION_VERSION,
        "user_overrides": len(migrated_overrides),
        "changed_yaml_files": changed,
        "unmapped_user_records": sorted(set(overrides) - mapping.keys()),
        "activated": False,
    }
