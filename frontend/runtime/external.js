// External data providers never receive application credentials or a referrer.
// The caller owns endpoint selection, cancellation, retry and response validation.
export function fetchExternal(url, options = {}) {
  return fetch(url, {
    ...options,
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
  });
}
