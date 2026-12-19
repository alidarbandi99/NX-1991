"""Scientific preparation has a single owner and no Industrial import path."""

import importlib.util
from pathlib import Path

from horticalc.nutrition import stock_acid, stock_models, stock_solutions


def test_stock_models_have_one_owner():
    for name in (
        "StockSettings",
        "StockWater",
        "StockTank",
        "PreparationECMeasurements",
        "migrate_stock_settings",
    ):
        assert getattr(stock_solutions, name) is getattr(stock_models, name)
        assert getattr(stock_models, name).__module__ == stock_models.__name__


def test_stock_acid_has_one_owner():
    for name in ("AcidProduct", "WaterAcidAdvice", "IrrigationAcidAdvice", "SupplementalAcidProduct"):
        assert getattr(stock_solutions, name) is getattr(stock_acid, name)
        assert getattr(stock_acid, name).__module__ == stock_acid.__name__


def test_legacy_industrial_scientific_modules_removed():
    owner = Path(stock_models.__file__).parent.parent / "industrial"
    for name in ("stock_acid", "stock_models", "stock_solutions", "stock_injection", "stock_delivery_balance"):
        assert not (owner / f"{name}.py").exists()
    if importlib.util.find_spec("horticalc.industrial") is not None:
        assert importlib.util.find_spec("horticalc.industrial.stock_solutions") is None
