import { parseAssayInput } from "../formatting.js";

export function createTissueRequest({ q, t, inputs, mode, diagnosisSelect, getReferences }) {
  function readNumber(id, optional = false) {
    const value = parseAssayInput(q(id).value);
    if ((value === null && !optional) || Number.isNaN(value)) throw new Error(t("invalid"));
    return value;
  }
  function assays() {
    return Object.fromEntries([...inputs].map(([key, input]) => {
      const value = parseAssayInput(input.value);
      if (Number.isNaN(value)) throw new Error(t("invalid"));
      return [key, value];
    }));
  }
  function requestData() {
    if (mode.value === "diagnosis") {
      const ref = getReferences().find((item) => item.id === diagnosisSelect.value);
      if (!ref) throw new Error(t("invalid"));
      return { composition: assays(), reference_id: ref.id, cultivar: q("tissueCultivar").value.trim() || null,
        crop: ref.crop, stage: ref.stage, organ: ref.organ, sample_basis: ref.sample_basis,
        sample_matches_reference: q("tissueSampleMatch").checked, possible_spray_contamination: q("tissueSprayed").checked };
    }
    if (mode.value === "tissue") {
      return { composition: assays(), wue_g_dry_per_l: readNumber("tissueWue") };
    }
    return {
      assay_percent: assays(),
      dose: readNumber("tissueDose"),
      volume_l: readNumber("tissueVolume") * Number(q("tissueVolumeUnit").value),
      dose_unit: q("tissueDoseUnit").value,
      assay_basis: q("tissueBasis").value,
      density_g_ml: readNumber("tissueDensity", true),
    };
  }
  return { requestData };
}
