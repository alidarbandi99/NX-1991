import { qs } from "./dom.js";
import { localizedErrorMessage } from "../runtime/json.js";

// Keep clipboard behavior identical across scientific and nutrition panels.
export async function copyText(text, failureMessage = "Copy failed") {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  const previous = document.activeElement;
  const textArea = document.createElement("textarea");
  textArea.value = text;
  textArea.setAttribute("readonly", "");
  textArea.style.position = "fixed";
  textArea.style.opacity = "0";
  // A modal dialog makes elements outside it inert.
  const container = previous?.closest("dialog[open]") || document.querySelector("dialog[open]") || document.body;
  container.appendChild(textArea);
  try {
    textArea.focus({ preventScroll: true });
    textArea.select();
    textArea.setSelectionRange(0, textArea.value.length);
    if (!document.execCommand("copy")) throw new Error(failureMessage);
  } finally {
    textArea.remove();
    previous?.focus({ preventScroll: true });
  }
}

export function createNotifications(i18n) {
  const apiStatus = qs("#apiStatus");
  let apiState = "ready";
  function setApiStatus(message, state = "ready") {
    apiState = state;
    if (!apiStatus) return;
    apiStatus.textContent = message;
    apiStatus.dataset.state = state;
  }

  function refreshApiStatus() {
    const key = apiState === "loading"
      ? "status.loadingData"
      : apiState === "error"
        ? "status.dataIncomplete"
        : "status.apiReady";
    setApiStatus(i18n.t(key), apiState);
  }

  function reportError(error, fallback = i18n.t("errors.unknown")) {
    window.alert(localizedErrorMessage(error?.message, fallback, error?.status, i18n.getLocale()));
  }

  function finishStartup(errors) {
    setApiStatus(
      i18n.t(errors.length ? "status.dataIncomplete" : "status.apiReady"),
      errors.length ? "error" : "ready",
    );
  }

  return {
    copyText: text => copyText(text, i18n.t("errors.copyFailed")),
    finishStartup,
    refreshApiStatus,
    reportError,
    setApiStatus,
  };
}
