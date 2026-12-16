"""Shared analytical species identifiers, independent of formulation."""

OXIDE_FERTILIZER_COLS = ("P2O5", "K2O", "CaO", "MgO", "Na2O")


TRACE_ELEMENT_KEYS = ("Fe", "Mn", "Cu", "Zn", "B", "Mo")


ALLOWED_WATER_KEYS = {
    "NH4",
    "NO3",
    "PO4",
    "P",
    "SO4",
    "S",
    "K",
    "Ca",
    "Mg",
    "Na",
    "Cl",
    "HCO3",
    "CO3",
    "CaCO3",
    "KH",
    *TRACE_ELEMENT_KEYS,
    *OXIDE_FERTILIZER_COLS,
    "SiO2",
}
