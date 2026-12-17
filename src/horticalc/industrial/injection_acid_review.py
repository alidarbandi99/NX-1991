"""Independent acid sensor and meter evidence; no dosing calculation."""


def acid_sensor_evidence(profile, sensors, meters, now, max_age, source, max_skew=None):
    """Common C16.3 evidence review for the existing wired, gateway and preview paths."""
    module = profile.chemistry_module
    channel = profile.ph_reagent_channels.get("acid")
    names = ("ph_inlet", "ph", "temperature_inlet", "temperature")
    reasons = []
    times = []
    rows = {}
    limit = module.acid_sensor_max_skew_s if module is not None else None
    if limit is None:
        reasons.append("acid_sensor_policy_not_declared")
    elif max_skew is not None:
        limit = min(limit, max_skew)
    for name in names:
        declaration = module.sensors.get(name) if module is not None else None
        observation = sensors.get(name, {})
        value = observation.get("value")
        stamp = observation.get("sampled_at_s")
        unit = "°C" if name.startswith("temperature") else "pH"
        valid = (
            observation.get("status") == "valid"
            and observation.get("quality") == "good"
            and observation.get("unit") == unit
            and value is not None
            and stamp is not None
            and 0 <= now - stamp <= max_age
        )
        if source == "local_plc_read" and observation.get("sample_time_source") != "plc":
            valid = False
            reasons.append(f"{name}:plc_timestamp_required")
        if declaration is None:
            valid = False
            reasons.append(f"{name}:sensor_identity_or_calibration_missing")
        elif observation.get("status") == "outside_declared_calibration" or (
            valid and not declaration.minimum <= value <= declaration.maximum
        ):
            valid = False
            reasons.append(f"{name}:outside_declared_calibration")
        if not valid:
            reasons.append(f"{name}:acid_sensor_evidence_invalid")
        else:
            times.append(stamp)
        rows[name] = {
            "declaration": declaration.model_dump(mode="json") if declaration is not None else None,
            "observation": observation if valid else {**observation, "value": None, "status": "invalid_or_unverified"},
            "accepted": valid and declaration is not None,
        }
    meter_rows = {}
    for key in ("main", channel):
        calibration = profile.flowmeters.get(key)
        meter = meters.get(key, {})
        counter = meter.get("counter") or {}
        stamp = meter.get("sampled_at_s")
        counter_time = counter.get("sampled_at_s")
        if (
            calibration is None
            or calibration.meter_id is None
            or calibration.pulses_per_liter is None
            or meter.get("status") != "valid"
            or meter.get("counter_status") != "calculated_from_counter"
            or stamp is None
            or not 0 <= now - stamp <= max_age
        ):
            reasons.append(f"{key}:acid_meter_or_counter_invalid")
        else:
            times.append(stamp)
        if source == "local_plc_read" and meter.get("sample_time_source") != "plc":
            reasons.append(f"{key}:plc_timestamp_required")
        if source in ("local_plc_read", "signed_gateway_read", "supplied_gateway_frame"):
            if (
                counter_time is None
                or counter.get("quality") != "good"
                or counter.get("event") != "normal"
                or counter.get("sequence") is None
                or not 0 <= now - counter_time <= max_age
            ):
                reasons.append(f"{key}:timestamped_counter_evidence_required")
            else:
                times.append(counter_time)
        meter_rows[key or "acid"] = meter
    skew = max(times) - min(times) if times else None
    if limit is not None and skew is not None and skew > limit:
        reasons.append("acid_sensor_and_meter_skew_exceeded")
    return {
        "schema_version": 1,
        "status": "blocked" if reasons else "evidence_complete",
        "source": source,
        "profile_fingerprint": profile.descriptor()["fingerprint"],
        "module_id": module.module_id if module is not None else None,
        "sensors": rows,
        "meters": meter_rows,
        "sample_skew_s": skew,
        "maximum_skew_s": limit,
        "reasons": list(dict.fromkeys(reasons)),
        "hardware_command": False,
        "execution_authorized": False,
    }
