const labels = {
  "de": {
    "element": "Elementsymbol z. B. K",
    "mass": "Bestätigter Blattersatz (g Element)",
    "confirm": "Proben und Gabe bestätigt. Keine Doppelzählung."
  },
  "en": {
    "element": "Element symbol, e.g. K",
    "mass": "Verified foliar replacement this batch (g element, not leaf concentration)",
    "confirm": "Confirm samples and batch. No double counting."
  },
  "es": {
    "element": "Símbolo, p. ej. K",
    "mass": "Sustitución foliar verificada (g de elemento)",
    "confirm": "Confirmo muestras y riego sin duplicación."
  },
  "fa": {
    "element": "نماد عنصر مثل K",
    "mass": "معادل کودی تأییدشدهٔ جذب برگی این نوبت (گرم عنصر، نه غلظت برگ)",
    "confirm": "نمونه و نوبت را تأیید می‌کنم؛ سهم‌ها تکراری نیستند."
  },
  "nl": {
    "element": "Elementsymbool, bijv. K",
    "mass": "Bevestigde bladopname (g element)",
    "confirm": "Monsters en beurt bevestigd zonder dubbeltelling."
  },
  "zh": {
    "element": "元素符号，如 K",
    "mass": "核实的叶面替代量 (g 元素)",
    "confirm": "确认样本及批次，无重复抵扣。"
  }
};
export const batchLabel = (locale,key) => (labels[locale] || labels.en)[key];
