"""200 independent farmer journeys using existing documented inputs, never field approvals."""

from collections import Counter
from pathlib import Path

from horticalc.data_io import load_molar_masses, load_water_profile_data

from tests.test_agrinest_yara_soil import WATER
from tests.test_water_royan import CASES, KEYS

ROOT = Path(__file__).resolve().parents[1]
PROFILES = (
    ("AGR001_Yara2026_p53_Base", "soil", "soil", "pepper", "base"),
    ("AGR001_UF_HS1113_PEPPER_01", "hydro", "pineBark", "pepper", "beforeFlower"),
    ("AGR001_UF_HS787_CUCUMBER_01", "hydro", "water", "cucumber", "beforeFruit"),
    ("AGR001_UF_HS796_TOMATO_01", "hydro", "perlite", "tomato", "cluster1"),
    ("AGR001_CORNELL_CEA2013_LETTUCE_DWC_01", "water", "dwc", "lettuce", "production"),
)
DIFFICULTIES = ("medium", "medium-hard", "hard", "very-hard")
CHARGES = {"HCO3": 1, "Cl": 1, "SO4": 2, "Ca": 2, "Mg": 2, "Na": 1}


def farmer_journeys():
    mm = load_molar_masses()
    well = load_water_profile_data(ROOT / "data/water_profiles/agrinest_test_well.yml")["mg_per_l"]
    waters = [("owner-well", well, 7.9), ("lab-21666-treated", WATER, 6.0)]
    for name, case in zip(("royan-7292", "royan-7291", "royan-7293"), CASES, strict=True):
        _, ph, values, *_ = case
        mg = {key: value * mm[key] / CHARGES[key] for key, value in zip(KEYS, values, strict=True)}
        waters.append((name, mg, ph))

    cases = []
    for profile, cultivation, substrate, crop, stage in PROFILES:
        for water_name, water, ph in waters:
            for variant in range(8):
                index = len(cases)
                layout = (index // 8 + variant * 3) % 12
                count = 0 if layout == 0 else layout + 1
                mode = "direct" if count == 0 else "ab" if count == 2 else "multi"
                volume = (100, 500, 1000, 2000, 5000)[(index // 3) % 5]
                factor = (50, 100, 200)[(index // 5) % 3]
                independent = variant >= 6 and count > 0
                tanks = {
                    tank: {
                        "liters": volume * (2 if independent and offset % 2 else 1),
                        "factor": factor * (2 if independent and offset % 3 == 2 else 1),
                    }
                    for offset, tank in enumerate("ABCDEFGHIJKL"[:count])
                }
                liters = min((tank["liters"] * tank["factor"] for tank in tanks.values()), default=volume)
                source_water = {
                    **water,
                    **({"Mn": "<0.01"} if water_name == "lab-21666-treated" and variant == 7 else {}),
                }
                # The underlying water remains a real laboratory sample. An explicit
                # hypothetical blend uses a second analysis, not a claimed RO measurement.
                ro = {key: value for key, value in WATER.items()} if variant in (3, 5, 7) else None
                cases.append(
                    {
                        "id": f"NJ-{index + 1:03d}",
                        "difficulty": DIFFICULTIES[variant // 2],
                        "variant": variant,
                        "profile": profile + ".yml",
                        "cultivation": cultivation,
                        "substrate": substrate,
                        "crop": crop,
                        "stage": stage,
                        "water_name": water_name,
                        "water": source_water,
                        "ph": ph,
                        "ro_percent": (0, 0, 25, 30, 50, 75, 100, 50)[variant],
                        "ro": ro,
                        "ro_evidence": "test-only hypothetical pairing" if ro is not None else "unmeasured",
                        "temperature": (18, 25, 21, 24, 25, 30, 15, 35)[variant],
                        "mode": mode,
                        "count": count,
                        "volume": volume,
                        "factor": factor,
                        "independent": independent,
                        "tanks": tanks,
                        "liters": liters,
                        "automatic": variant in (1, 3),
                        "economics": variant >= 4,
                        "fixed": variant in (5, 7),
                        "irrigation_acid": variant in (4, 5),
                        "preparation_acid": variant in (6, 7),
                    }
                )
    return cases


def test_farmer_journey_matrix_has_200_unique_balanced_cases():
    cases = farmer_journeys()
    assert len(cases) == len({case["id"] for case in cases}) == 200
    assert Counter(case["difficulty"] for case in cases) == dict.fromkeys(DIFFICULTIES, 50)
    assert {case["count"] for case in cases} == {0, *range(2, 13)}
    assert len({case["water_name"] for case in cases}) == 5
    assert len({case["profile"] for case in cases}) == 5
    for difficulty in DIFFICULTIES:
        assert {case["count"] for case in cases if case["difficulty"] == difficulty} == {0, *range(2, 13)}
    for case in cases:
        assert (ROOT / "data/nutrient_solutions" / case["profile"]).is_file()
        assert case["liters"] > 0
        assert sum(1 / tank["factor"] for tank in case["tanks"].values()) < 1
