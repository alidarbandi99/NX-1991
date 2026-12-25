"""Conditional physical and physiological screening; no actuator commands or invented crop targets."""
from .climate import _svp

FAO = 'https://www.fao.org/4/x0490e/x0490e07.htm'
CO2 = 'https://www.ontario.ca/page/supplemental-carbon-dioxide-greenhouses'

def joint_findings(r, physics, rows, light):
    out = []
    def add(code, priority, interpretation, recommendation, **evidence):
        out.append(dict(code=code, priority=priority, interpretation_fa=interpretation,
                        recommendation_fa=recommendation, **evidence))
    by = {x['metric']: x for x in rows}
    ppfd = (light or {}).get('inside', {}).get('ppfd_umol_m2_s', r.ppfd_umol_m2_s)
    leaf = r.leaf_temp_c
    ceiling = None
    if leaf is not None:
        ceiling = 100 * _svp(leaf) / _svp(r.air_temp_c)
        if ceiling <= 100:
            add('condensation_rh_boundary', 1 if r.rh_percent >= ceiling else 3,
                f'در دمای ثابت هوا و برگ، آستانه نظری میعان {ceiling:.2f} درصد رطوبت نسبی است؛ فاصله فعلی {ceiling-r.rh_percent:.2f} واحد درصد است.',
                'این آستانه هدف تنظیم نیست؛ تغییر دمای برگ و خطای حسگر را لحاظ کنید.', value=round(ceiling,4), unit='%', reference=FAO)
    c, outside = r.co2_ppm, r.outside_co2_ppm
    if c is not None and c > 0 and ppfd is not None and ppfd > 0:
        # 300 ppm is a conservative screening trigger, not a crop target or compensation point.
        depleted = c < 300 or (outside is not None and outside > 0 and c < outside)
        if depleted:
            add('co2_light_limitation_screen', 2,
                'در حضور نور فتوسنتزی، غلظت پایین CO₂ یا کمتر بودن آن از بیرون می‌تواند نشان‌دهنده محدودیت تامین کربن باشد؛ نرخ فتوسنتز از این داده‌ها تعیین نمی‌شود.',
                'صحت حسگر و روند زمانی CO₂ و نور بررسی شود؛ تهویه با توجه به دما، رطوبت و CO₂ بیرون ارزیابی شود. دوز تزریق تعیین نمی‌شود.', reference=CO2, measured_ppm=c, ppfd=ppfd, outside_ppm=outside, screening_only=True)
            root = by.get('rootzone_temp_c')
            vpd = by.get('leaf_vpd_kpa')
            if (root and root['status']=='below') or (vpd and vpd['status']!='within'):
                add('multiple_photosynthesis_constraints', 2,
                    'کمبود احتمالی کربن همزمان با انحراف شرایط ریشه یا VPD برگ مشاهده شده است؛ محدودیت‌ها می‌توانند همزمان عمل کنند.',
                    'پیش از افزایش نور یا غنی‌سازی، وضعیت ریشه، دمای برگ، حسگرها و تبادل هوا بررسی شود؛ عامل غالب بدون داده بیشتر مشخص نیست.', reference=CO2)
    if ppfd is not None and ppfd > 0 and r.period == 'night':
        add('night_light_context', 3, 'در دوره شب نور فتوسنتزی ثبت شده است.', 'برنامه نور مصنوعی، ساعت ثبت و حسگر بررسی شود؛ صرف عنوان شب به معنای تاریکی نیست.')
    if r.outside_temp_c is not None and r.outside_rh_percent is not None:
        delta = _svp(r.air_temp_c)*r.rh_percent/100 - _svp(r.outside_temp_c)*r.outside_rh_percent/100
        if delta < 0 and physics.get('leaf_condensation_possible'):
            add('ventilation_moisture_conflict', 1, 'فشار بخار بیرون بیشتر از داخل است؛ تهویه به تنهایی لزوماً رطوبت را کاهش نمی‌دهد.', 'گرمایش، گردش هوا و رطوبت‌گیری بررسی شود؛ اثر تهویه بر دمای برگ نیز پایش شود.', reference=FAO)
    return out, ceiling
