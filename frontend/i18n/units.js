const faUnits={kg:"کیلوگرم",g:"گرم",mg:"میلی‌گرم","µg":"میکروگرم",mL:"میلی‌لیتر",L:"لیتر","m³":"مترمکعب","mg/L":"میلی‌گرم بر لیتر"};
export const reportUnit = (unit, locale) => locale === "fa" ? (faUnits[unit] || unit) : unit;
