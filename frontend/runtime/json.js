import { request } from "./client.js";
import { getLocale, translate } from "../i18n/runtime.js";

// Backend detail is evidence, not a translated UI caption. Retain it on the
// error for structured conflict handling and diagnostics; never present a
// Persian-only server message as the English UI's explanation.
const persianScript = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/u;
export function localizedErrorMessage(detail, fallback, status, locale = getLocale()) {
  const localized = typeof fallback === "string" && fallback.trim()
    && (locale === "fa" || !persianScript.test(fallback))
    ? fallback : translate(locale, "errors.unknown");
  if (typeof detail === "string" && detail.trim()
      && (locale === "fa" || !persianScript.test(detail))) return detail;
  return Number.isInteger(status) && typeof detail === "string" ? localized + " (HTTP " + status + ")" : localized;
}

async function responseJson(response, errorMessage) {
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const detail = data.detail;
    const error = new Error(localizedErrorMessage(detail, errorMessage, response.status));
    error.status = response.status;
    error.detail = detail;
    throw error;
  }
  return response.json();
}

export async function getJson(url, errorMessage, { signal } = {}) {
  return responseJson(await request(url, signal ? { signal } : undefined), errorMessage);
}

export async function postJson(url, payload, errorMessage, { signal } = {}) {
  const response = await request(url, {
    method: "POST",
    ...(signal ? {signal} : {}),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return responseJson(response, errorMessage);
}

export async function putJson(url, payload, errorMessage, { keepalive = false } = {}) {
  const response = await request(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    keepalive,
  });
  return responseJson(response, errorMessage);
}

export async function deleteJson(url, errorMessage) {
  return responseJson(await request(url, { method: "DELETE" }), errorMessage);
}
