import { recordArchive } from "../storage.js";

export const SOIL_SAMPLE_STORAGE_KEY = "horticalc.soil.samples.v1";
export const soilSamples = recordArchive(SOIL_SAMPLE_STORAGE_KEY);
