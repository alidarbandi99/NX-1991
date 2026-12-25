
"""Independent engineering deviation assessment."""

from math import isfinite

def climate_deviation(value, lower, upper):
    value, lower, upper = map(float, (value, lower, upper))

    if not all(map(isfinite, (value, lower, upper))):
        raise ValueError("Non-finite measurement")

    if upper <= lower:
        raise ValueError("Invalid reference range")

    span = upper - lower

    below = max(0.0, lower-value)
    above = max(0.0, value-upper)

    return {
        "below": below/span,
        "above": above/span,
        "within": float(lower <= value <= upper),
        "absolute_deviation": max(below, above),
        "normalized_deviation": max(below, above)/span,
        "reference_span": span,
        "direction": (
            "below" if below else
            "above" if above else "within"
        ),
        "semantics": "engineering_reference_deviation"
    }
