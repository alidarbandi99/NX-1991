def water_evidence(a, conflicts, use):
    groups=a.get('major_ion_groups') or {}
    balance=groups.get('charge_balance') or {}
    issues=[]
    if conflicts: issues.append('reported_measurement_conflict')
    if balance.get('status')=='review': issues.append('charge_balance_review')
    if a.get('missing_major_ions'): issues.append('incomplete_ion_panel')
    return {'quality_flags':issues,'sar_available':a.get('sar') is not None,
            'charge_balance':balance,'use':use,'causal_limit_fa':'شاخص شیمیایی به تنهایی خسارت واقعی گیاه یا خاک را اثبات نمی‌کند.',
            'recommendation_fa':'پیش از تصمیم مدیریتی، ناسازگاری و کمبود داده آزمایشگاه بررسی شود.' if issues else None}
