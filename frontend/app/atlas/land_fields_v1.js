import { listReports } from "./land_store.js";

// Soil receives field identity only, excluding notes and remote raster data.
export async function listAtlasFieldsV1() {
  return (await listReports()).map(({id, field: {name, field_id, box, polygon}}) =>
    ({id, field: {name, field_id, box, polygon}}));
}
