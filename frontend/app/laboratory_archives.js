import { recordArchive } from "./storage.js";

// Separate stores, no shared sample state. Atlas receives only read functions.
export const waterSamples = recordArchive("horticalc.waterLab.samples.v1");
export const tissueProfiles = recordArchive("horticalc.tissue.profiles.v1");
export const tissueDiagnoses = recordArchive("horticalc.tissue.diagnoses.v1");
export const SOIL_SAMPLE_STORAGE_KEY = "horticalc.soil.samples.v1";
export const soilSamples = recordArchive(SOIL_SAMPLE_STORAGE_KEY);

export const dossierSources = Object.freeze({
  water: waterSamples.read,
  tissue: tissueDiagnoses.read,
});
