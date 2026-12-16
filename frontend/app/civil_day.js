const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
export function validDay(day) {
  return typeof day === "string" && dayPattern.test(day) && Number.isFinite(Date.parse(day))
    && new Date(day).toISOString().slice(0, 10) === day;
}
export function localDateTime(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function localDay(date = new Date()) {
  return localDateTime(date).slice(0, 10);
}

export function dateFormatter(locale, options) {
  return new Intl.DateTimeFormat(locale, options);
}

export function localTimestamp(value, locale) {
  return new Date(value).toLocaleString(locale);
}

export function localTime(value, locale) {
  return value.toLocaleTimeString(locale);
}
