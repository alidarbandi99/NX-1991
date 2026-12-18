const labels = {
  "de": {
    "area": "Fläche (ha)",
    "fraction": "Anrechenbarer Vorrat dieser Gabe (%)",
    "confirm": "Proben und Gabe bestätigt. Keine Doppelzählung."
  },
  "en": {
    "area": "Treated area (ha)",
    "fraction": "Calibrated stock replacement for this batch (%)",
    "confirm": "Confirm samples and batch. No double counting."
  },
  "es": {
    "area": "Superficie (ha)",
    "fraction": "Reserva utilizable en este riego (%)",
    "confirm": "Confirmo muestras y riego sin duplicación."
  },
  "fa": {
    "area": "مساحت تیمار (هکتار)",
    "fraction": "سهم قابل جایگزینی ذخیره معدنی برای همین نوبت (%)",
    "confirm": "نمونه و نوبت را تأیید می‌کنم؛ سهم‌ها تکراری نیستند."
  },
  "nl": {
    "area": "Oppervlakte (ha)",
    "fraction": "Bruikbare voorraad deze beurt (%)",
    "confirm": "Monsters en beurt bevestigd zonder dubbeltelling."
  },
  "zh": {
    "area": "面积 (ha)",
    "fraction": "本次可替代比例 (%)",
    "confirm": "确认样本及批次，无重复抵扣。"
  }
};
export const batchLabel = (locale,key) => (labels[locale] || labels.en)[key];
