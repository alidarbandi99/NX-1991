"""Ownership regression: legacy stock imports resolve to the canonical models."""

from horticalc.industrial import stock_acid, stock_models, stock_solutions


def test_stock_models_have_one_owner():
    for name in (
        "StockSettings",
        "StockWater",
        "StockTank",
        "InjectionSettings",
        "PumpOperatingPoint",
        "PreparationECMeasurements",
        "migrate_stock_settings",
    ):
        assert getattr(stock_solutions, name) is getattr(stock_models, name)


def test_stock_acid_has_one_owner():
    for name in ("AcidProduct", "WaterAcidAdvice", "IrrigationAcidAdvice", "SupplementalAcidProduct"):
        assert getattr(stock_solutions, name) is getattr(stock_acid, name)
