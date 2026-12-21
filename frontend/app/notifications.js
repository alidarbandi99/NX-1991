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

// Only the owner can read or format its report. Discard feedback after an edit.
export function bindCopyButton(anchor, i18n, read, revision, status) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = anchor.className;
  button.dataset.i18n = "common.copyClipboard";
  button.textContent = i18n.t(button.dataset.i18n);
  button.disabled = anchor.disabled;
  anchor.after(button);
  button.onclick = async () => {
    if (anchor.disabled) return;
    const token = revision();
    const text = read();
    if (!text) return;
    let message = "status.copied";
    try { await copyText(text); }
    catch { message = "errors.copyFailed"; }
    if (!anchor.disabled && token === revision()) status.textContent = i18n.t(message);
  };
  return button;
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

  // Shared modal presentation. The caller owns scientific validation and
  // supplies the localized fallback; server detail remains available on error.
  let errorDialog, errorText, errorTitle, closeError, previousFocus;
  const messages = [];
  function showNextError() {
    if (!messages.length || errorDialog?.open) return;
    if (!errorDialog) {
      errorDialog = document.createElement("dialog");
      errorDialog.id = "appErrorDialog";
      errorDialog.setAttribute("role", "alertdialog");
      errorDialog.setAttribute("aria-labelledby", "appErrorTitle");
      errorDialog.setAttribute("aria-describedby", "appErrorMessage");
      errorTitle = document.createElement("h2"); errorTitle.id = "appErrorTitle";
      errorText = document.createElement("p"); errorText.id = "appErrorMessage";
      closeError = document.createElement("button"); closeError.type = "button";
      closeError.className = "btn btn--primary"; closeError.autofocus = true;
      closeError.addEventListener("click", () => errorDialog.close());
      errorDialog.append(errorTitle, errorText, closeError);
      (document.querySelector(".app-body") || document.body).append(errorDialog);
      errorDialog.addEventListener("close", () => {
        if (previousFocus?.isConnected) previousFocus.focus({preventScroll:true});
        showNextError();
      });
      i18n.onLocaleChange(() => {
        errorTitle.textContent = i18n.t("status.dataIncomplete");
        closeError.textContent = i18n.t("common.close");
      });
    }
    const message = messages.shift();
    previousFocus = document.activeElement;
    errorTitle.textContent = i18n.t("status.dataIncomplete");
    closeError.textContent = i18n.t("common.close");
    errorText.dir = "auto";
    errorText.textContent = message;
    errorDialog.showModal();
  }
  function reportError(error, fallback = i18n.t("errors.unknown")) {
    const locale = i18n.getLocale();
    // HTTP evidence is retained in the exception. For non-English locales
    // show the owner's translated explanation, including transport status.
    const message = locale !== "en" && Number.isInteger(error?.status)
      ? fallback + " (HTTP " + error.status + ")"
      : localizedErrorMessage(error?.message, fallback, error?.status, locale);
    if (errorDialog?.open && errorText?.textContent === message || messages.includes(message)) return;
    messages.push(message);
    showNextError();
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
