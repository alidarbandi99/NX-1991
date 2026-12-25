def soil_evidence(metrics, physical, fertility):
    esp=metrics.get('ESP_used_percent')
    return {'esp_available':esp is not None,'physical_restriction':physical.get('compaction'),
            'fertility_hazard':fertility.get('hazard'),
            'causal_limit_fa':'محدودیت فیزیکی و شیمیایی ممکن است همزمان باشند؛ علت قطعی کمبود گیاه از آزمایش خاک به تنهایی تعیین نمی‌شود.',
            'recommendation_fa':'در صورت محدودیت فیزیکی، وضعیت ریشه و رطوبت هنگام اندازه‌گیری بررسی شود.' if physical.get('compaction')=='high_restriction_risk' else None}
