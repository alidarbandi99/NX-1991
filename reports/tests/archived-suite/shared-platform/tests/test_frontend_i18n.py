from __future__ import annotations

import json
import re
from pathlib import Path

from tests.frontend_assets import frontend_path

LOCALES = ("de", "en", "nl", "es", "zh")


def _catalog(locale: str) -> dict[str, str]:
    if locale == "industrial_ui":
        registry = frontend_path("i18n/industrial/industrial_ui.js").read_text(encoding="utf-8")
        languages = (*LOCALES, "fa")
        for lang in languages:
            assert registry.count(f'import {lang} from "./industrial_ui_{lang}.js"') == 1
        exported = re.search(r"export default\s*\{([^}]+)\}", registry)
        assert exported and sorted(item.strip() for item in exported[1].split(",")) == sorted(languages)
        return {lang: _catalog(f"industrial_ui_{lang}") for lang in languages}
    if locale in (*LOCALES, "fa"):
        # The old auditor expects a named-binding module. The current public
        # and private bases each export a JSON-compatible object directly.
        catalogs = [_catalog(name) for name in (f"{locale}_public", f"nutrition/base_{locale}", f"industrial/base_{locale}")]
        assert sum(map(len, catalogs)) == len(set().union(*(c.keys() for c in catalogs)))
        return {key: value for catalog in catalogs for key, value in catalog.items()}
    folder = "i18n"
    if locale.startswith(("industrial_form_", "industrial_ui_")):
        folder += "/industrial"
    elif locale in {
        "fa_formula_names",
        "farmer_nutrition_messages",
        "fertilizer_labels",
        "nutrition_workspace_messages",
        "preparation_labels",
        "solver_alternatives",
        "solver_reports",
    }:
        folder += "/nutrition"
    if locale.endswith("_public"):
        locale = locale.removesuffix("_public")
    content = frontend_path(f"{folder}/{locale}.js").read_text(encoding="utf-8")
    match = re.search(r"export default\s*(\{.*\});", content, re.S)
    assert match, f"catalog export missing for {locale}"
    # Module literals permit a trailing comma before the closing brace.
    return json.loads(re.sub(r'("(?:\\.|[^"\\])*")|,(?=\s*[}\]])', lambda token: token.group(1) or "", match.group(1)))


def test_i18n_catalogs_have_matching_nonempty_keys() -> None:
    catalogs = {locale: _catalog(locale) for locale in LOCALES}
    base_keys = set(catalogs["en"])

    assert base_keys
    for scope in ("public", "nutrition", "industrial"):
        def scoped(lang):
            return _catalog(lang + "_public" if scope == "public" else f"{scope}/base_{lang}")
        assert all(set(scoped(lang)) == set(scoped("en")) for lang in (*LOCALES, "fa"))
    assert all(set(catalog) == base_keys for catalog in catalogs.values())
    assert all(all(value.strip() for value in catalog.values()) for catalog in catalogs.values())


def test_i18n_catalogs_cover_the_supported_themes_and_solver_labels() -> None:
    required_keys = {
        "theme.horticalcDark",
        "theme.horticalcLight",
        "theme.highContrast",
        "theme.soil",
        "theme.gchClassic",
        "theme.vtGreen",
        "theme.blueMatrix",
        "theme.tokyoNight",
        "theme.solarizedLight",
        "theme.dracula",
        "theme.gruvboxDark",
        "theme.catppuccinMocha",
        "theme.monokaiClassic",
        "theme.windows95",
        "theme.amberCrt",
        "solver.config.relativeWeighting",
        "solver.config.overshootPenalty",
        "solver.config.scaleEpsilon",
        "solver.config.underfillMaxIter",
        "solver.config.nTotalGovernor",
        "solver.modelLabel",
        "solver.model.massNnls",
        "solver.model.hierarchical",
        "solver.model.nnlsTuning",
        "solver.modelMassHint",
        "solver.modelHierarchicalHint",
        "solver.modelNnlsTuningHint",
        "solver.priority.legend",
        "solver.priority.under",
        "solver.priority.over",
        "solver.priority.level1",
        "solver.priority.level4",
        "solver.priority.reportOnly",
        "solver.priority.underAria",
        "solver.priority.overAria",
        "solver.priority.underHint",
        "solver.priority.overHint",
        "solver.priority.resultSummary",
        "solver.reportOnlyHint",
        "editor.solverMaxDoseHint",
        "profile.addFavorite",
        "profile.removeFavorite",
        "history.pin",
        "history.unpin",
        "errors.pinSolverHistory",
    }

    for locale in LOCALES:
        assert required_keys <= set(_catalog(locale)), locale


def test_theme_names_are_stable_across_locales() -> None:
    catalogs = {locale: _catalog(locale) for locale in LOCALES}
    theme_keys = [key for key in catalogs["en"] if key.startswith("theme.")]

    for locale in LOCALES:
        assert [catalogs[locale][key] for key in theme_keys] == [catalogs["en"][key] for key in theme_keys], locale


def test_hydroponic_calculator_title_is_a_stable_product_name() -> None:
    catalogs = {locale: _catalog(locale) for locale in LOCALES}

    for locale, catalog in catalogs.items():
        assert catalog["calculator.title"] == "Hydroponic Solution Calculator", locale


def test_nonstandard_solver_models_are_marked_experimental_in_every_locale() -> None:
    markers = {
        "de": "experimentell",
        "en": "experimental",
        "nl": "experimenteel",
        "es": "experimental",
        "zh": "实验性",
    }

    for locale, marker in markers.items():
        catalog = _catalog(locale)
        assert marker in catalog["solver.model.massNnls"].casefold(), locale
        assert marker in catalog["solver.model.hierarchical"].casefold(), locale
        assert marker in catalog["solver.modelMassHint"].casefold(), locale
        assert marker in catalog["solver.modelHierarchicalHint"].casefold(), locale
        assert marker not in catalog["solver.model.nnlsTuning"].casefold(), locale
        assert marker not in catalog["solver.modelNnlsTuningHint"].casefold(), locale


def test_persian_catalog_matches_base_keys_and_tokens() -> None:
    base = _catalog("en")
    persian = _catalog("fa")
    assert set(persian) == set(base)
    assert all(value.strip() for value in persian.values())
    for key, value in base.items():
        assert sorted(re.findall(r"\{\w+\}", persian[key])) == sorted(re.findall(r"\{\w+\}", value)), key
    assert "آزمایشی" in persian["solver.modelMassHint"]
    assert "آزمایشی" in persian["solver.modelHierarchicalHint"]
    assert persian["industrial.review"] != base["industrial.review"]
    base_form = _catalog("industrial_form_en")
    persian_form = _catalog("industrial_form_fa")
    assert set(base_form) == set(persian_form)
    assert all(value.strip() and value != base_form[key] for key, value in persian_form.items())


def test_all_built_in_nutrient_formulas_have_persian_labels() -> None:
    labels = _catalog("fa_formula_names")
    formulas = Path(__file__).resolve().parents[1] / "data" / "nutrient_solutions"
    assert set(labels) == {path.name for path in formulas.glob("*.yml")}
    assert labels["AGR001_Yara2026_p53_Base.yml"] == "فلفل دلمه‌ای | کشت خاکی | فرمول پایه | یارا ۲۰۲۶"


def test_solver_report_translations_have_matching_keys_and_placeholders() -> None:
    reports = _catalog("solver_reports")
    assert set(reports) == {*LOCALES, "fa"}
    base = reports["en"]
    assert set(base) == {
        "solver.strictReport",
        "solver.diagnosticCopy",
        "solver.diagnostic.targetDeviation",
        "solver.manualCopy",
        "solver.diagnostic.manualLimitDetails",
        "solver.diagnostic.manualAdvisory",
        "solver.reportStatus.title",
        "solver.reportStatus.executable",
        "solver.reportStatus.draft",
        "solver.reportStatus.used",
        "solver.reportStatus.reviewedOnly",
        "solver.reportStatus.notLinked",
        "solver.reportStatus.waterUnquantified",
        "solver.reportStatus.deliveryUnverified",
        "solver.reportStatus.applicationUnverified",
        "solver.reportStatus.recalculationUnavailable",
    }
    for locale, catalog in reports.items():
        assert set(catalog) == set(base), locale
        assert not set(catalog) & set(_catalog(locale)), locale
        for key, value in catalog.items():
            assert value.strip()
            assert sorted(re.findall(r"\{\w+\}", value)) == sorted(re.findall(r"\{\w+\}", base[key]))


def test_industrial_ui_persian_keys_and_parameters_are_preserved() -> None:
    catalogs = _catalog("industrial_ui")
    assert set(catalogs) == {*LOCALES, "fa"}
    assert len(catalogs["en"]) >= 150
    for locale, catalog in catalogs.items():
        assert set(catalog) == set(catalogs["en"]), locale
        for key, value in catalogs["en"].items():
            translated = catalog[key]
            assert translated.strip(), (locale, key)
            assert sorted(re.findall(r"\{\w+\}", value)) == sorted(re.findall(r"\{\w+\}", translated))
    assert catalogs["fa"]["industrial.ui.Invalid gateway frame"] == "فریم درگاه نامعتبر است"


def test_industrial_sensor_payload_quality_is_not_translated() -> None:
    import subprocess

    # Exercise the actual browser decoder with a read-only in-memory GATT peer.
    source = """
    import assert from 'node:assert/strict';
    import { readGatewayEvidence } from './frontend/app/industrial/ble_gateway.js';
    import { setLocale, getLocale } from './frontend/i18n/runtime.js';
    const binding = {service_uuid:'sensor', characteristic_uuid:'sample'};
    for (const locale of ['en','fa','es','de','nl','zh']) {
      await setLocale(locale, {persist:false}); assert.equal(getLocale(), locale);
      const expected = {samples:{main:{quality:'good'}, A:{quality:'unknown'}, B:{quality:'fault'}},
                        process:{ph:{quality:'good'}, temperature:{quality:'unknown'}, ec:{quality:'fault'}}};
      const peer = {connected:false, async connect(){this.connected=true;return this;},
        disconnect(){this.connected=false;},
        async getPrimaryService(name){assert.equal(name,'sensor');return this;},
        async getCharacteristic(id){assert.equal(id,'sample');return {
          properties:{read:true}, readValue:async()=>new TextEncoder().encode(JSON.stringify(expected))
        };}};
      const evidence = await readGatewayEvidence(binding,{requestDevice:async()=>({gatt:peer})});
      assert.deepEqual(evidence.frame, expected, locale);
      assert.equal(peer.connected,false);
    }
    """
    subprocess.run(["node", "--input-type=module", "-e", source], cwd=frontend_path(".").parent, check=True)
    acid = frontend_path("app/industrial/manual_acid_simulation.js").read_text(encoding="utf-8")
    assert "communication_ok:comm.checked" in acid
    assert "hardware_command:false" in acid


def test_extended_messages_cover_all_locales_without_overriding_existing_catalogues() -> None:
    messages = _catalog("extended_messages")
    for domain in ("industrial", "nutrition"):
        extra = _catalog(f"{domain}/extended")
        assert set(extra) == set(messages)
        for language, entries in extra.items():
            assert not messages[language].keys() & entries.keys()
            messages[language].update(entries)
    expected = {
        "solver.ratio.nitrogen_potassium",
        "solver.ratio.potassium_magnesium",
        "solver.ratio.nitrogen_sulfur",
        "solver.ratio.nitrogen_phosphorus",
        "stock.wired.scan_timeout_s",
        "stock.wired.scan_timeout_invalid",
        "stock.virtualWired",
        "stock.virtualWiredHint",
        "stock.massBalance",
        "stock.massBalanced",
        "stock.massIncomplete",
        "stock.massVolumeResidual",
        "stock.massElementHeader",
        "stock.massUnknown",
        "stock.massCarrier",
        "stock.massSeparate",
        "pointForm.hint",
        "pointForm.stream",
        "pointForm.solvent",
        "pointForm.addStream",
        "pointForm.removeStream",
        "pointForm.addPoint",
        "pointForm.removePoint",
        "cropFilter.title",
        "cropFilter.cultivation",
        "cropFilter.substrates",
        "cropFilter.crop",
        "cropFilter.stage",
        "cropFilter.all",
        "cropFilter.clear",
        "cropFilter.hint",
        "cropFilter.value.cucumber",
        "cropFilter.value.eggplant",
        "cropFilter.value.melon",
        "cropFilter.value.pepper",
        "cropFilter.value.tomato",
        "cropFilter.value.blueberry",
        "cropFilter.value.strawberry",
        "cropFilter.value.herbs",
        "cropFilter.value.lettuce",
        "cropFilter.value.microgreens",
        "cropFilter.value.alstroemeria",
        "cropFilter.value.anthurium",
        "cropFilter.value.carnation",
        "cropFilter.value.gerbera",
        "cropFilter.value.rose",
        "cropFilter.value.calla",
        "cropFilter.value.bedding",
        "cropFilter.value.poinsettia",
        "cropFilter.value.floweringPlants",
        "cropFilter.value.foliage",
        "cropFilter.value.phalaenopsis",
        "cropFilter.value.orchid",
        "cropFilter.value.general",
        "cropFilter.value.soil",
        "cropFilter.value.hydro",
        "cropFilter.value.coir",
        "cropFilter.value.perlite",
        "cropFilter.value.rockwool",
        "cropFilter.value.nft",
        "cropFilter.value.dwc",
        "cropFilter.value.water",
        "cropFilter.value.bark",
        "cropFilter.value.pineBark",
        "cropFilter.value.organic",
        "cropFilter.value.inert",
        "cropFilter.value.organicDrainage",
        "cropFilter.value.organicEbb",
        "cropFilter.value.base",
        "cropFilter.value.baseAmmonium",
        "cropFilter.value.production",
        "cropFilter.value.beforeFlower",
        "cropFilter.value.afterFlower",
        "cropFilter.value.beforeFruit",
        "cropFilter.value.afterFruit",
        "cropFilter.value.leafy",
        "cropFilter.value.cluster1",
        "cropFilter.value.cluster2",
        "cropFilter.value.cluster3",
        "cropFilter.value.cluster4",
        "cropFilter.value.cluster5",
        "cropFilter.value.flowering",
        "cropFilter.value.vegetative",
        "cropFilter.value.heavy",
        "cropFilter.value.slow",
        "cropFilter.value.standard",
        "cropFilter.value.groups12",
        "cropFilter.value.groups36",
        "contextTools.title",
        "contextTools.tissue",
        "contextTools.soil",
        "contextTools.climate",
        "contextTools.climateMeasurements",
        "contextTools.availability",
    }
    # Every old key remains required, but some now have a private base
    # or the public interface-caption owner. The industrial prefix migrated.
    expected = {("industrial." + key if key.startswith(("stock.wired.", "stock.virtualWired")) else key)
                for key in expected}
    columns_source = frontend_path("i18n/locale_columns.js").read_text()
    columns = json.loads(re.search(r"Object.freeze\((\[.*?\])\)", columns_source)[1])
    captions_source = frontend_path("i18n/interface_labels.js").read_text()
    caption_rows = {json.loads(key): json.loads(values)
                    for key, values in re.findall(r'^\s*("(?:\\.|[^"\\])*"):\s*(\[.*\]),?$', captions_source, re.M)}
    assert all(len(values) == len(columns) for values in caption_rows.values())
    assert set(messages) == {*LOCALES, "fa"}
    reports = _catalog("solver_reports")
    industrial = _catalog("industrial_ui")
    base_keys = set(messages["en"])
    resolved = {}
    for locale, catalog in messages.items():
        assert set(catalog) == base_keys
        base = _catalog(locale)
        captions = {key: values[columns.index(locale)] for key, values in caption_rows.items()}
        assert not set(catalog) & (set(base) | set(reports[locale]) | set(industrial[locale]) | set(captions))
        resolved[locale] = {**base, **captions, **catalog}
        assert expected <= set(resolved[locale]), locale
        assert all(value.strip() for value in catalog.values())
        for key, value in catalog.items():
            assert sorted(re.findall(r"\{\w+\}", value)) == sorted(re.findall(r"\{\w+\}", messages["en"][key]))
    for locale in messages:
        for key in expected:
            assert resolved[locale][key].strip()
            assert sorted(re.findall(r"\{\w+\}", resolved[locale][key])) == sorted(re.findall(r"\{\w+\}", resolved["en"][key]))


def test_industrial_form_all_six_locales_preserve_parameters() -> None:
    base = _catalog("industrial_form_en")
    for locale in (*LOCALES, "fa"):
        catalog = _catalog(f"industrial_form_{locale}")
        assert set(catalog) == set(base), locale
        for key, value in catalog.items():
            assert value.strip(), (locale, key)
            assert sorted(re.findall(r"\{\w+\}", value)) == sorted(re.findall(r"\{\w+\}", base[key]))
