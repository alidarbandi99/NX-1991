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

/** Return the recorded local wall-clock minute, without converting its offset. */
export function recordedLocalMinute(timestamp) {
  if (typeof timestamp !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(timestamp) || !Number.isFinite(Date.parse(timestamp))) return null;
  const [hour, minute] = timestamp.slice(11, 16).split(":").map(Number);
  return hour >= 0 && hour < 24 && minute >= 0 && minute < 60 ? hour * 60 + minute : null;
}
