def tissue_evidence(rows):
    low=[r['element'] for r in rows if r['status'] in ('below','deficient')]
    high=[r['element'] for r in rows if r['status'] in ('above','excess','toxicity')]
    excluded=[r['element'] for r in rows if r['status'] in ('contamination','methodReview','unknownValue','noReference')]
    return {'low':low,'high':high,'excluded':excluded,'multiple_deviations':len(low)+len(high)>1,
            'causal_limit_fa':'غلظت برگ به تنهایی علت کمبود یا میزان جذب را تعیین نمی‌کند؛ اثر رشد و نمونه‌برداری باید بررسی شود.'}
