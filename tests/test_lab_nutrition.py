"""Independent Nutrition rejects every retired external laboratory input."""

import pytest


@pytest.mark.parametrize("route", ["/solve", "/solve/recommend", "/solve/fertilizer-screen"])
@pytest.mark.parametrize("field,value", [("lab_context", {"soil": {}}), ("lab_context", {"tissue": {}}), ("lab_context", {}), ("tissue_wue", {"composition": {"K": 2}, "wue_g_dry_per_l": 3})])
def test_removed_external_laboratory_fields_rejected(api_client, route, field, value):
    base = {"targets": {"K": 50}, "fertilizers_allowed": ["KNO₃"], "liters": 10}
    assert api_client.post(route, json={**base, field: value}).status_code == 422
