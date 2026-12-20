import { readNumericDocument } from "../../runtime/data_contract.js";
import { numberFormatter } from "../formatting.js";

export function createNumericHandoffView({ api, t, getLocale }) {
  const schema = "agrinest.injection.numeric.v1";
  const panel = document.createElement("section");
  const caption = (tag, key) => {
    const element = document.createElement(tag);
    element.dataset.i18n = "industrial.handoff." + key;
    element.textContent = t(element.dataset.i18n);
    return element;
  };
  const label = document.createElement("label");
  label.append(caption("span","file"));
  const file = document.createElement("input");
  file.type = "file";
  file.id = "industrialNumericHandoffFile";
  file.accept = ".json,application/json";
  label.append(file);
  const review = caption("button","review");
  review.type = "button";
  review.className = "btn btn--outline";
  const output = document.createElement("div");
  output.setAttribute("role","status");
  let revision = 0;
  const invalidate = () => {
    revision++;
    output.replaceChildren();
    review.disabled = !file.files.length;
  };
  file.addEventListener("change",invalidate);
  review.addEventListener("click",async () => {
    const selected = file.files[0];
    if (!selected) return;
    invalidate();
    const current = revision;
    review.disabled = true;
    try {
      if (selected.size > 16384) throw Error("Oversized handoff");
      const documentData = JSON.parse(await selected.text());
      const values = readNumericDocument(documentData,schema,"values");
      if (current !== revision) return;
      const response = await api.reviewNumericHandoff(documentData);
      if (current !== revision) return;
      const reviewed = readNumericDocument(response.document,schema,"values");
      if (Object.keys(values).length !== Object.keys(reviewed).length
          || Object.keys(values).some(key => values[key] !== reviewed[key])
          || response.requires_operator_review !== true || response.execution_authorized !== false
          || response.hardware_command !== false || response.persisted !== false
          || typeof response.fingerprint !== "string" || !response.fingerprint)
        throw Error("Invalid numeric review receipt");
      output.append(caption("p","preview"));
      const table = document.createElement("table");
      for (const [key,value] of Object.entries(reviewed)) {
        const row = table.insertRow();
        if (key === "carrier_liters") row.insertCell().append(caption("span","carrier"));
        else if (key === "dose_direct_liters") row.insertCell().append(caption("span","direct"));
        else row.insertCell().textContent = key.split("_")[1];
        row.insertCell().textContent = numberFormatter(getLocale()).format(value) + " L";
      }
      output.append(table);
    } catch {
      if (current === revision) output.append(caption("p","invalid"));
    } finally { if (current === revision) review.disabled = false; }
  });
  review.disabled = true;
  panel.append(caption("h3","title"),caption("p","notice"),label,review,output);
  return {panel,close(){ file.value = ""; invalidate(); }};
}
