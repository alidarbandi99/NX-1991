"""Local evidence-based screening. Membership scores are not probabilities.
Physical counterfactuals hold measured temperatures fixed; no actuator control.
"""
from .climate import _svp

FAO = 'https://www.fao.org/4/x0490e/x0490e07.htm'
CO2 = 'https://www.ontario.ca/page/supplemental-carbon-dioxide-greenhouses'

def specialist_analysis(r, physics, rows, light):
    findings=[]
    def add(code, priority, text, advice, evidence, reference=FAO):
        findings.append(dict(code=code, priority=priority, interpretation_fa=text,
            recommendation_fa=advice, evidence=evidence, reference=reference,
            inference_type='conditional_screening'))
    # Dimensionless relative position, not a calibrated physiological risk score.
    memberships=[]
    for row in rows:
        width=row['max']-row['min']
        if width<=0: continue
        x=row['value']; lo=row['min']; hi=row['max']
        memberships.append(dict(metric=row['metric'], below=min(1,max(0,(lo-x)/width)),
            above=min(1,max(0,(x-hi)/width)), reference=row.get('reference'),
            screening_only=row.get('screening_only',False)))
    leaf=r.leaf_temp_c; ea=_svp(r.air_temp_c)*r.rh_percent/100
    ppfd=(light or {}).get('inside',{}).get('ppfd_umol_m2_s',r.ppfd_umol_m2_s)
    if leaf is not None:
        # Counterfactual RH headroom at fixed temperature, not a setpoint.
        boundary=100*_svp(leaf)/_svp(r.air_temp_c)
        if boundary<=100:
            margin=boundary-r.rh_percent
            add('specialist_condensation_counterfactual',1 if margin<=0 else 3,
                f'در دمای ثابت، فاصله تا میعان {margin:.2f} واحد درصد رطوبت است.',
                'دمای سردترین برگ و روند شبانه بررسی شود؛ این فاصله حاشیه ایمنی تضمین‌شده نیست.',
                dict(rh_boundary_percent=boundary,rh_headroom_percent_points=margin,leaf_temp_c=leaf))
    else:
        add('specialist_missing_leaf',2,'بدون دمای برگ، خطر میعان سطح برگ و تعرق قابل تعیین قطعی نیست.',
            'دمای برگ در چند موقعیت اندازه‌گیری شود.',dict(missing=['leaf_temp_c']))
    if r.outside_temp_c is not None and r.outside_rh_percent is not None:
        eo=_svp(r.outside_temp_c)*r.outside_rh_percent/100
        # At equal total pressure, vapor pressure orders humidity ratio.
        if eo<ea and r.outside_temp_c<r.air_temp_c and leaf is not None:
            add('specialist_ventilation_tradeoff',2,'هوای بیرون ظرفیت رطوبت‌گیری دارد ولی سردتر است؛ سرد شدن برگ ممکن است خطر میعان را افزایش دهد.',
                'اثر واقعی تهویه بر دمای برگ و رطوبت پایش شود؛ تنها براساس رطوبت نسبی تصمیم نگیرید.',
                dict(vapor_pressure_delta_kpa=ea-eo,outside_temp_c=r.outside_temp_c,leaf_temp_c=leaf))
    by={x['metric']:x for x in rows}
    root=by.get('rootzone_temp_c'); vpd=by.get('leaf_vpd_kpa'); water=by.get('rootzone_vwc_percent')
    if root and root['status']=='below' and water and water['status']=='above':
        add('specialist_cold_wet_root',2,'ریشه سرد و رطوبت بالاتر از مرجع بستر همزمان ثبت شده‌اند؛ محدودیت جذب و کمبود اکسیژن احتمالی است، نه تشخیص قطعی.',
            'زهکشی، اکسیژن‌رسانی و دمای ریشه بررسی شود؛ افزایش آبیاری بدون بررسی توصیه نمی‌شود.',
            dict(root_temp_c=root['value'],vwc_percent=water['value']),root.get('reference') or FAO)
    if ppfd is not None and ppfd>0 and r.co2_ppm is not None and 0<r.co2_ppm<300:
        if r.outside_co2_ppm is None:
            add('specialist_carbon_evidence_gap',2,'CO₂ پایین همراه نور ثبت شده، اما داده بیرون برای تفکیک تخلیه کربن از خطای حسگر موجود نیست.',
                'CO₂ بیرون و صحت حسگر بررسی شود؛ نرخ فتوسنتز یا دوز تزریق از این داده تعیین نمی‌شود.',dict(co2_ppm=r.co2_ppm,ppfd=ppfd),CO2)
    return findings,dict(relative_range_deviation=memberships, score_semantics='normalized deviation, not probability or calibrated fuzzy risk',
        uncertainty='single snapshot; sensor uncertainty and causal effects not quantified',
        missing_measurements=[k for k in ('leaf_temp_c','rootzone_temp_c','rootzone_vwc_percent','co2_ppm','outside_co2_ppm','outside_temp_c','outside_rh_percent') if getattr(r,k) is None])
