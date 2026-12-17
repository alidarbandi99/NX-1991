// Single climate catalogue entry point; compose responsibility-specific messages.
import dashboard from "./climate_ui_dashboard_messages.js";
import controls from "./climate_ui_controls_messages.js";

export default {
  "en": { ...dashboard.en, ...controls.en },
  "fa": { ...dashboard.fa, ...controls.fa },
  "de": { ...dashboard.de, ...controls.de },
  "es": { ...dashboard.es, ...controls.es },
  "nl": { ...dashboard.nl, ...controls.nl },
  "zh": { ...dashboard.zh, ...controls.zh },
};
