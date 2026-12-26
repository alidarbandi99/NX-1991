// Climate owns the projection from its report to the shell's public contract.
function observation(entry) {
  const reading=entry?.reading;
  if (!reading) return null;
  const physics=entry.physics??{};
  return {...reading,air_vpd_kpa:physics.air_vpd_kpa,leaf_vpd_kpa:physics.leaf_vpd_kpa,
    dewpoint_c:physics.dewpoint_c};
}
export function publishClimateSummary(publicInfo, report, entries=[]) {
  if (!report?.stored || !report.reading || !publicInfo?.climate) return false;
  return publicInfo.climate.publish({schema:1,reading:observation(report),
    target:report.vpd_chart?.target_kpa,trend:entries.map(observation).filter(Boolean)});
}
